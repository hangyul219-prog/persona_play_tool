# Switches the sheet (public/index.html) and play tool (public/play/index.html) from Firebase to the
# Cloudflare backend: loads /fbshim.js, takes a group code instead of a firebaseConfig, renames "Firebase" in UI text.
# Safe to run again after pulling a new index.html from the old repos.
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / "public"
SHIM = '<script src="/fbshim.js"></script>'

SETTINGS = '''<div class="col"><b>그룹 코드</b>
      <textarea id="fbCfg" rows="2" spellcheck="false" placeholder="GM이 정한 그룹 코드 (6자 이상)" style="font-family:monospace;font-size:13px">${esc(S.settings.fb ? S.settings.fb.apiKey || "" : "")}</textarea>
      <div class="row"><button class="btn pri" data-a="fbSave">저장</button><button class="btn" data-a="fbTest">연결 테스트</button><button class="btn danger" data-a="fbClear">설정 지우기</button></div>
      <p class="tiny muted">같은 그룹 코드를 넣은 사람끼리 캐릭터·방·그림·BGM을 함께 써요. 코드를 아는 사람은 누구나 읽고 쓸 수 있으니 길고 남이 맞히기 어려운 코드로 정해 줘.</p></div>
    <div class="col small"><b>처음이라면</b><ol class="vlist">
      <li>GM이 그룹 코드를 하나 정해요.</li>
      <li>플레이어에게 코드를 알려 줘요.</li>
      <li>각자 이 칸에 넣고 저장하면 같은 방에 들어갈 수 있어요.</li></ol>
      </div>
    '''

def patch(path, gate):
    s = path.read_text(encoding="utf-8")
    n0 = len(s)
    if SHIM not in s:
        s = s.replace("<head>", "<head>" + SHIM, 1)
    s, n = re.subn(r"function parseCfg\s*\(txt\)\s*\{.*?return cfg;?\s*\}",
                   "function parseCfg(txt){return VELVET_GROUP_CFG(txt)}", s, count=1, flags=re.S)
    assert n or "VELVET_GROUP_CFG(txt)" in s, "parseCfg not found"
    s, n = re.subn(r'<div class="col"><b>Firebase 웹 앱 구성 \(firebaseConfig\)</b>.*?(?=<div class="col full"><b>내 아이디</b>)',
                   lambda m: SETTINGS.replace("\n", "\\n") if "\\n" in m.group(0) else SETTINGS, s, count=1, flags=re.S)
    assert n or "<b>그룹 코드</b>" in s, "settings modal not found"
    if gate:
        s = s.replace('<label for="vtFb">Firebase 설정</label>', '<label for="vtFb">그룹 코드</label>')
        s = re.sub(r'(<textarea id="vtFb") rows="8"( spellcheck="false") placeholder="[^"]*"',
                   r'\1 rows="2"\2 placeholder="GM이 정한 그룹 코드"', s)
        s = s.replace("같은 Firebase를 넣은 사람끼리만 같은 방에 들어가요.", "같은 그룹 코드를 넣은 사람끼리만 같은 방에 들어가요.")
        s = s.replace("GM이 준 설정을 붙여 넣어 줘.", "GM이 정한 그룹 코드를 넣어 줘.")
    else:
        # sheet login asks for the group code once; it is kept in localStorage (shared with the play tool) after that
        old_in = '<input type="text" id="loginId" placeholder="아이디 (예: tako)" value=""'
        if old_in in s:
            s = s.replace(old_in, '${S.settings.fb ? \'\' : \'<input type="text" id="loginCode" placeholder="그룹 코드 (처음 한 번만)" autocomplete="off" style="font-size:16px;padding:10px;text-align:center;margin-bottom:8px">\'}'
                          '<input type="text" id="loginId" placeholder="아이디 (예: tako)" value="${esc(sessionStorage.getItem(\'velvet.loginId\') || \'\')}"', 1)
        old_go = "return toast('아이디에 . # $ [ ] / 는 쓸 수 없습니다', 1); gateEnter("
        if old_go in s:
            s = s.replace(old_go, "return toast('아이디에 . # $ [ ] / 는 쓸 수 없습니다', 1); "
                "if ($('#loginCode')) { let c; try { c = parseCfg($('#loginCode').value) } catch (x) { return toast(x.message, 1) } "
                "if (!c) return toast('그룹 코드를 입력하세요', 1); fbRemember(c); "
                "if ('velvetSheet.v1' + fbNs() !== LS) { sessionStorage.setItem('velvet.loginId', id); return location.reload() } S.settings.fb = c } "
                "gateEnter(", 1)
        assert 'id="loginCode"' in s and "$('#loginCode')" in s, "sheet login not found"
    # user-facing wording; the tools' code never spells "Firebase" right before Korean text
    s = re.sub(r"Firebase(?= ?[가-힣])", "서버", s)
    s = s.replace("서버 서버", "서버").replace("설정 · Firebase", "설정 · 서버")
    path.write_text(s, encoding="utf-8")
    print(path.relative_to(ROOT.parent), n0, "->", len(s))

patch(ROOT / "index.html", gate=False)
patch(ROOT / "play" / "index.html", gate=True)
