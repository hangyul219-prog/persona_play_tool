#!/usr/bin/env python3
"""Give the files in assets/ readable names, and move the remaining inline pictures out of index.html.

1. Inline data: pictures (webp/avif/png/jpg/gif, >= MIN_B64 base64 chars) in <style> blocks and asset <script> blocks
   are written to assets/ (same rules as tools/extract_assets.py: the core app script with pImg/DB is left alone,
   because its pictures can be copied into characters / Firebase and must stay self-contained; the bundled Pixi
   library is left alone too).
2. Every assets/<sha256-12>.<ext> file referenced from index.html, tools/seriesui/seriesui.css or assets/*.json
   is renamed after where it is used (CSS variable, JS key path, CSS selector, ...), e.g.
       --ta0  ->  assets/arcana-00-magician-art.avif
       VT_ASSETS.scenes.p3t.plate  ->  assets/title-p3t-plate.webp
   and every reference is rewritten.  CSS variable names and JS keys are NOT changed.
3. assets/ASSETS.md lists every file with where it is used.

Files nobody references (and the readable ones such as stage-*.webp, detail-*.json, *.gz) keep their names.
Lossless: bytes are copied / renamed as-is.  Safe to run again (already-named files are skipped).
Usage:  python -I -X utf8 tools/organize_assets.py [index.html]
"""
import base64, hashlib, json, os, re, sys

MIN_B64 = 100
EXT = {'image/webp': 'webp', 'image/avif': 'avif', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif'}
CORE_MARKERS = ('function pImg(', 'const DB={')
SKIP_IDS = ('vp-pixi',)
HASHED = re.compile(r'assets/([0-9a-f]{12})\.(webp|avif|png|jpg|gif|woff2|woff|ttf|svg)\b')

# DB.arcana order (a.ti = index): 0 Magician ... 19 Judgement, 20 Fool, 21 World
ARCANA = ['magician', 'priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'justice', 'hermit',
          'fortune', 'strength', 'hanged-man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun',
          'judgement', 'fool', 'world']
ARCANA_ROLE = {'ag': 'glyph', 'tn': 'number', 'tk': 'name', 'ta': 'art'}
# top-level JS objects -> short prefix
KO = {'충격': 'shock'}
# generic first-use names -> clearer ones
RENAME = {'art': 'drawn-damage-art', 'el-icon': 'element-icon-shock', 'src': 'dial-deco'}
OBJ_PREFIX = {'EL_ICON': 'element-icon', 'VT_ASSETS': 'title', 'VPD_ART': 'dial', 'GX_GUIDE_IMG': 'guide', 'VGX_TUTOR_IMG': 'tutor',
              'GX_AOA_IMG': 'aoa', 'IMG': 'phase-banner', 'DO': 'dial-deco'}


def slug(t):
    t = re.sub(r'([a-z0-9])([A-Z])', r'\1-\2', t)
    t = re.sub(r'[^A-Za-z0-9]+', '-', t).strip('-').lower()
    return re.sub(r'-{2,}', '-', t)


def blocks_of(s):
    out = []
    for m in re.finditer(r'<(style|script)\b([^>]*)>', s):
        end = s.find('</' + m.group(1), m.end())
        body = s[m.end():end]
        attrs = m.group(2)
        bid = (re.search(r'\bid="([^"]+)"', attrs) or [None, ''])[1]
        skip = (m.group(1) == 'script' and any(k in body for k in CORE_MARKERS)) or 'text/plain' in attrs \
            or bid in SKIP_IDS
        out.append((m.end(), end, skip, bid, m.group(1)))
    return out


def block_at(blocks, pos):
    for b in blocks:
        if b[0] <= pos < b[1]:
            return b
    return None


# ---------------------------------------------------------------- naming
def js_key_path(s, pos, lo):
    """Keys of the JS/JSON objects around s[pos] (innermost last); the first entry is '@<outer object name>'."""
    keys, dc, ds, i = [], 0, 0, pos - 1
    m = re.search(r'["\']?([\w$-]+)["\']?\s*:\s*["\']?$', s[max(lo, pos - 80):pos])
    if m:
        keys.append(m.group(1))
    while i > lo:
        c = s[i]
        if c == '}':
            dc += 1
        elif c == ']':
            ds += 1
        elif c == '[':
            if ds:
                ds -= 1
            elif not dc:
                k = re.search(r'["\']?([\w$-]+)["\']?\s*:\s*$', s[max(lo, i - 120):i])
                if k:
                    keys.append(k.group(1))
        elif c == '{':
            if dc:
                dc -= 1
            elif not ds:
                head = s[max(lo, i - 120):i]
                k = re.search(r'["\']?([\w$-]+)["\']?\s*:\s*$', head)
                o = re.search(r'window\.([\w$]+)\|\|\(window\.[\w$]+=\{\}\)\s*,\s*$', head)
                if o:
                    keys.append('@' + o.group(1)); break
                if k:
                    keys.append(k.group(1))
                elif re.search(r'[\[,]\s*$', head):
                    pass  # an element of an array: keep going up
                else:
                    o = re.search(r'([\w$]+)\s*=\s*$', head)
                    keys.append('@' + (o.group(1) if o else '')); break
        i -= 1
    return list(reversed(keys))


def css_selector(s, pos, lo):
    i = pos
    depth = 0
    while i > lo:
        c = s[i]
        if c == ')':
            depth += 1
        elif c == '(':
            depth = max(0, depth - 1)
        elif c == '{' and not depth:
            j = max(s.rfind('}', lo, i), s.rfind('*/', lo, i) + 1, s.rfind('>', lo, i), lo)
            return s[j + 1:i].strip()
        elif c in ';' and not depth:
            pass
        i -= 1
    return ''


def name_for(s, pos, blk):
    lo = blk[0] if blk else max(0, pos - 4000)
    before = s[max(lo, pos - 300):pos]
    # CSS custom property
    m = re.search(r'--([\w-]+)\s*:\s*url\(\s*["\']?$', before)
    if m:
        v = m.group(1)
        sel = css_selector(s, pos, lo)
        th = re.findall(r'data-theme\s*=\s*["\']?(p\d)', sel) or re.findall(r'\.ph-(p\d)\b', sel)
        if th and not re.search(r'p\d', v):
            v += '-' + th[0]
        a = re.fullmatch(r'(ag|tn|tk|ta)(\d+)', v)
        if a and int(a.group(2)) < len(ARCANA):
            n = int(a.group(2))
            return 'arcana-%02d-%s-%s' % (n, ARCANA[n], ARCANA_ROLE[a.group(1)])
        return slug(v)
    # @font-face
    if re.search(r'@font-face\s*\{[^}]*src\s*:\s*url\(\s*["\']?$', s[max(lo, pos - 400):pos]):
        ff = re.findall(r'font-family\s*:\s*["\']([^"\']+)', s[max(lo, pos - 400):pos])[-1]
        fw = re.findall(r'font-weight\s*:\s*(\d+)', s[max(lo, pos - 400):pos])
        return 'font-' + slug(ff) + ('-' + fw[-1] if fw else '')
    # X['key']='assets/..'
    m = re.search(r'([\w$]+)\[\s*["\']([\w-]+)["\']\s*\]\s*=\s*["\']$', before)
    if m:
        return slug(OBJ_PREFIX.get(m.group(1), m.group(1)) + '-' + KO.get(m.group(2), m.group(2)))
    # const x='assets/..'
    m = re.search(r'(?:const|let|var)\s+([\w$]+)\s*=\s*["\']$', before)
    if m:
        return slug(m.group(1))
    # CSS url() inside a rule
    if re.search(r'url\(\s*["\']?$', before) and (blk is None or blk[4] == 'style' or 'url(' in before[-12:]):
        sel = css_selector(s, pos, lo)
        if sel and not re.search(r'[=;]\s*$', sel):
            sel = sel.split(',')[0]
            theme = re.findall(r'data-theme\s*=\s*["\']?(p\d)', sel) or re.findall(r'\.ph-(p\d)\b', sel)
            sel = re.sub(r'html|:root|\[[^\]]*\]|\.ph-p\d|::?[\w-]+(\([^)]*\))?', ' ', sel)
            base = slug(sel.replace('>', ' '))
            prop = re.findall(r'([\w-]+)\s*:[^;{}]*$', before)
            n = base + ('-' + theme[0] if theme else '')
            if prop and prop[-1].startswith('--'):
                n += '-' + slug(prop[-1])
            return n
    # JS / JSON object key path
    keys = js_key_path(s, pos, lo)
    if keys:
        root = keys[0][1:] if keys[0].startswith('@') else None
        rest = [k for k in (keys[1:] if root is not None else keys) if k]
        pre = OBJ_PREFIX.get(root, root or '')
        parts = [pre] + rest
        if parts and parts[-1] in ('src', 'tex', 'img', 'url'):
            parts = parts[:-1] if len(parts) > 2 else parts
        n = slug('-'.join(p for p in parts if p))
        if n:
            return n
    return slug(blk[3]) if blk and blk[3] else 'misc'


# ---------------------------------------------------------------- main
def main(path='index.html'):
    root = os.path.dirname(os.path.abspath(path))
    adir = os.path.join(root, 'assets')
    extra_css = [os.path.join(root, 'tools', 'seriesui', 'seriesui.css')]
    texts = {path: open(path, encoding='utf-8', newline='').read()}
    for f in extra_css:
        if os.path.exists(f):
            texts[f] = open(f, encoding='utf-8', newline='').read()
    for f in sorted(os.listdir(adir)):
        if f.endswith('.json'):
            texts[os.path.join(adir, f)] = open(os.path.join(adir, f), encoding='utf-8', newline='').read()
    before = len(texts[path].encode())

    # 1. inline pictures -> assets/<hash>.<ext>
    s = texts[path]
    blocks = blocks_of(s)
    moved = written = 0

    def repl(m):
        nonlocal moved, written
        mime, b64 = m.group(1), m.group(3)
        b = block_at(blocks, m.start())
        if mime not in EXT or b is None or b[2]:
            return m.group(0)
        try:
            data = base64.b64decode(b64, validate=True)
        except Exception:
            return m.group(0)
        name = hashlib.sha256(data).hexdigest()[:12] + '.' + EXT[mime]
        f = os.path.join(adir, name)
        if not os.path.exists(f):
            open(f, 'wb').write(data); written += 1
        moved += 1
        return 'assets/' + name
    s = re.sub(r'data:([a-z]+/[a-z0-9.+-]+)(;[a-z0-9=-]*)?;base64,([A-Za-z0-9+/=]{%d,})' % MIN_B64, repl, s)
    texts[path] = s

    # 2. name every hashed asset after its first use
    mapping, where, taken = {}, {}, {f.rsplit('.', 1)[0] for f in os.listdir(adir)}
    order = [path] + [f for f in texts if f != path]
    for f in order:
        t = texts[f]
        bl = blocks_of(t) if f == path else []
        for m in HASHED.finditer(t):
            old = m.group(1) + '.' + m.group(2)
            if old in mapping or not os.path.exists(os.path.join(adir, old)):
                continue
            if f == path:
                base = name_for(t, m.start(), block_at(bl, m.start()))
            elif f.endswith('.json'):
                keys = js_key_path(t, m.start(), 0)
                ks = [k for k in keys if k and not k.startswith('@') and k not in ('g', 'tex')]
                base = slug(os.path.basename(f)[:-5].replace('_', '-') + '-' + '-'.join(ks))
            else:
                base = name_for(t, m.start(), None)
            base = RENAME.get(base, base)[:80].strip('-') or 'misc'
            cand, n = base, 2
            while cand in taken:
                cand = '%s-%d' % (base, n); n += 1
            taken.add(cand)
            cand += '.' + m.group(2)
            mapping[old] = cand
            where[cand] = (os.path.relpath(f, root).replace(os.sep, '/'), base)

    for old, new in mapping.items():
        os.rename(os.path.join(adir, old), os.path.join(adir, new))
    for f, t in texts.items():
        t2 = HASHED.sub(lambda m: 'assets/' + mapping.get(m.group(1) + '.' + m.group(2), m.group(1) + '.' + m.group(2)), t)
        if t2 != t or f == path:
            open(f, 'w', encoding='utf-8', newline='').write(t2)

    # 3. index
    lines = ['# assets/', '', 'Generated by `tools/organize_assets.py`. Names follow where each file is used:',
             '`arcana-NN-<arcana>-<glyph|number|name|art>` are the tarot pictures behind the CSS variables',
             '`--agN / --tnN / --tkN / --taN` (N = DB.arcana index: 0 magician … 19 judgement, 20 fool, 21 world).',
             'Other names come from the CSS variable, JS key path or CSS selector that uses the file.', '',
             '| file | used in |', '|---|---|']
    allnames = sorted(os.listdir(adir))
    for f in allnames:
        if f in where:
            lines.append('| %s | %s |' % (f, where[f][0]))
    open(os.path.join(adir, 'ASSETS.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    after = len(texts[path].encode()) if False else os.path.getsize(path)
    left = [f for f in allnames if HASHED.fullmatch('assets/' + f)]
    print(f'{moved} inline pictures -> assets/ ({written} new files); {len(mapping)} files renamed; '
          f'{len(left)} hashed files left (not referenced); index.html {before/1e6:.2f} MB -> {after/1e6:.2f} MB')


if __name__ == '__main__':
    main(*sys.argv[1:])
