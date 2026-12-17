# Moves inline base64 images and fonts (persona art, tutor/guide pictures, stickers, CSS backgrounds and fonts)
# out of public/index.html and public/play/index.html into public/assets/<sha256-12>.<ext>, served from the
# same site, so both tools share one copy. Lossless: the bytes are written as-is. Safe to run again.
# Based on persona_play_tool/tools/extract_assets.py, but the core script is included too: on the Cloudflare
# site a copied picture is a same-origin /assets/ URL, which works everywhere the tools show it.
import base64, hashlib, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent / "public"
MIN_B64 = 6000
EXT = {"image/webp": "webp", "image/avif": "avif", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif",
       "font/woff2": "woff2", "font/woff": "woff", "font/ttf": "ttf", "image/svg+xml": "svg"}
DATA_SCRIPTS = ["vt-theater3d_assets", "vt-travel_assets", "vp-bhud", "vgx-tut", "vp11-fx-art", "vp-pixi"]
OUT = ROOT / "assets"
OUT.mkdir(exist_ok=True)

def extract(path):
    s = path.read_text(encoding="utf-8")
    before = len(s.encode())
    blocks = []  # (start, end, skip) of <style>/<script> bodies; text/plain scripts hold gzip data, not URIs
    for m in re.finditer(r"<(style|script)\b([^>]*)>", s):
        end = s.find("</" + m.group(1), m.end())
        blocks.append((m.end(), end, "text/plain" in m.group(2)))
    def allowed(pos):
        return any(a <= pos < b and not skip for a, b, skip in blocks)
    moved = 0
    def repl(m):
        nonlocal moved
        mime, b64 = m.group(1), m.group(3)
        if mime not in EXT or not allowed(m.start()): return m.group(0)
        try: data = base64.b64decode(b64, validate=True)
        except Exception: return m.group(0)
        name = hashlib.sha256(data).hexdigest()[:12] + "." + EXT[mime]
        f = OUT / name
        if not f.exists(): f.write_bytes(data)
        moved += 1
        return "/assets/" + name
    s = re.sub(r"data:([a-z]+/[a-z0-9.+-]+)(;[a-z0-9=-]*)?;base64,([A-Za-z0-9+/=]{%d,})" % MIN_B64, repl, s)
    # rulebook data (gzip, base64 in <script type="text/plain">): the play tool already ships the same files
    # as play/assets/<id>.gz; point the sheet at them and teach its loader data-src, as the play tool's does
    def gz(m):
        nonlocal moved
        data = base64.b64decode(m.group(2).strip())
        f = ROOT / "play" / "assets" / (m.group(1) + ".gz")
        if not f.exists() or f.read_bytes() != data: return m.group(0)
        moved += 1
        return '<script type="text/plain" id="%s" data-src="/play/assets/%s.gz"></script>' % (m.group(1), m.group(1))
    s = re.sub(r'<script type="text/plain" id="(vbookgz|yomigz)">([A-Za-z0-9+/=\s]+)</script>', gz, s)
    s = s.replace(
        "const b64 = document.getElementById(d.gz).textContent.trim(), bin = atob(b64), u8 = new Uint8Array(bin.length);\n"
        "    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);",
        "const el = document.getElementById(d.gz); let u8;\n"
        "    if (el.dataset.src) { const r = await fetch(el.dataset.src); if (!r.ok) throw new Error('자료를 불러오지 못했습니다 (' + r.status + ')'); u8 = new Uint8Array(await r.arrayBuffer()) }\n"
        "    else { const bin = atob(el.textContent.trim()); u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i) }")
    assert "data-src" not in s or "el.dataset.src" in s or path.parent.name == "play", "sheet loader not patched"
    # big data-only inline scripts (baked Blender 3D theatre, travel/HUD art tables, tutor art, PixiJS) become
    # external classic scripts in the same place: still run in order, synchronously, and the browser caches them
    def ext(m):
        nonlocal moved
        body = m.group(3)
        name = "%s-%s.js" % (m.group(2), hashlib.sha256(body.encode()).hexdigest()[:8])
        (OUT / name).write_text(body, encoding="utf-8")
        moved += 1
        return '<script%s src="/assets/%s"></script>' % (m.group(1), name)
    s = re.sub(r'<script( id="(%s)")>(.*?)</script>' % "|".join(DATA_SCRIPTS), ext, s, flags=re.S)
    path.write_text(s, encoding="utf-8")
    print(f"{path.relative_to(ROOT)}: {moved} moved, {before/1e6:.1f} MB -> {len(s.encode())/1e6:.1f} MB")

extract(ROOT / "index.html")
extract(ROOT / "play" / "index.html")
# both pages share assets/ (each has its own vgx-tut): drop scripts from earlier runs that neither page loads
pages = (ROOT / "index.html").read_text(encoding="utf-8") + (ROOT / "play" / "index.html").read_text(encoding="utf-8")
for f in OUT.glob("*.js"):
    if "/assets/" + f.name not in pages: f.unlink()
print(f"assets/: {len(list(OUT.iterdir()))} files, {sum(f.stat().st_size for f in OUT.iterdir())/1e6:.1f} MB")
