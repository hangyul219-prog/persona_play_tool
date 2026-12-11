# 저장공간 관리 safety: the cleanup deletes every server file mediaWalk does not find, so mediaWalk must find the
# pictures of a packed (gzip z) character in every IMG_FIELDS slot, room pictures, inline data: pictures and room audio.
# Offline; never touches Firebase.   usage: python -I -X utf8 tests/media_scan_test.py [index.html]   (pip install playwright, Edge)
import functools,http.server,pathlib,sys,threading
from playwright.sync_api import sync_playwright
F=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else pathlib.Path(__file__).resolve().parent.parent/'index.html').resolve()
def _quiet(h):
    try:http.server.SimpleHTTPRequestHandler.handle(h)
    except ConnectionError:pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(type('Q',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None,'handle':_quiet}),directory=str(F.parent)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
JS=r"""async()=>{
 const px=n=>'data:image/png;base64,iVBORw0KGgo'+n;// distinct strings -> distinct hashes
 const c={id:'c1',owner:'u1',info:{name:'T',portrait:px('A')},personas:[{image:px('B')},{image:px('C')}],line:{img:px('D')},
  play:{cutin:px('E'),finish:px('F'),tokenImg:px('G'),stands:[{img:px('H')}]},tl:{av:px('I')}};
 const slots=IMG_FIELDS(JSON.parse(JSON.stringify(c))).map(([o,k])=>o[k]);
 const want=new Set(await Promise.all(slots.map(imgHash)));
 const {pk}=await packChar(c);
 const room={play:{map:{bg:'vimg:r1',screenBg:'vimg:r2'},scenes:{s:{bg:'vimg:r3'}},npc:{n:{stands:[{img:'vimg:r4'}]}},
  tok:{t:{img:'vimg:r5'}},town:{maps:{m:{bg:'vimg:r6'}}},bgm:{list:{b:{src:'aud:a1'}}}},inline:px('J')};// rooms are stored as plain objects
 for(const h of ['r1','r2','r3','r4','r5','r6',await imgHash(px('J'))])want.add(h);
 const used={img:new Set,aud:new Set};
 await mediaWalk({users:{u1:{chars:{c1:pk}}},rooms:{R:room}},used);
 return [['every IMG_FIELDS slot filled',slots.length===9,slots.length],['character is packed',typeof pk.z==='string',''],
  ['all pictures found',[...want].every(h=>used.img.has(h)),[...want].filter(h=>!used.img.has(h)).join(',')],['room audio found',used.aud.has('a1'),'']]}"""
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',headless=True);pg=b.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/{F.name}');pg.wait_for_function("()=>typeof packChar==='function'&&typeof mediaWalk==='function'",timeout=60000)
    res=pg.evaluate(JS);b.close()
srv.shutdown()
res.append(['no page errors',not errs,errs])
for name,ok,info in res:print('OK  ' if ok else 'FAIL',name,'' if ok else info)
sys.exit(0 if all(r[1] for r in res) else 1)
