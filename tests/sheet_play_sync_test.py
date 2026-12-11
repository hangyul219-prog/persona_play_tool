# Sheet <-> play drift check: the sheet (repo "persona", cloned beside this one as ../persona_sheet) and the play tool
# carry their own copies of the shared media code (hashing, packing, ref keys, imgRef). The copies are written in
# different styles, so this compares what they DO: same inputs in both pages, same outputs, and each side can unpack
# what the other packed. KNOWN lists deliberate differences. Offline; never touches Firebase.
# usage: python -I -X utf8 tests/sheet_play_sync_test.py [play.html sheet.html]
import functools,http.server,json,pathlib,sys,threading
from playwright.sync_api import sync_playwright
HERE=pathlib.Path(__file__).resolve().parent.parent
PLAY,SHEET=[pathlib.Path(a).resolve() for a in sys.argv[1:3]] or [HERE/'index.html',HERE.parent/'persona_sheet'/'index.html']
# audit 2026-12-11 #1: the sheet's imgRef still deletes velvet/img/<h> when its own refs run out; the play tool never
# deletes there (the 저장공간 관리 scan does). Left as is by the user's choice; remove this entry once the sheet matches.
KNOWN={'imgRef ops'}
def _quiet(h):
    try:http.server.SimpleHTTPRequestHandler.handle(h)
    except ConnectionError:pass
root=PLAY.parent.parent;assert SHEET.parent.parent==root,'play and sheet must sit in the same parent folder'
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(type('Q',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None,'handle':_quiet}),directory=str(root)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
url=lambda f:f'http://127.0.0.1:{srv.server_address[1]}/{f.parent.name}/{f.name}'
PROBE=r"""async(z)=>{
 const px=n=>'data:image/png;base64,iVBORw0KGgo'+n;
 const c={id:'c1',owner:'u1',info:{name:'T',portrait:px('A')},personas:[{image:px('B')}],line:{img:px('D')},
  play:{cutin:px('E'),finish:px('F'),tokenImg:px('G'),stands:[{img:px('H')}]},tl:{av:px('I')}};
 const out={};
 out['imgHash']=await Promise.all(['', 'abc', px('A'), '한글'].map(imgHash));
 out['IMG_FIELDS slots']=IMG_FIELDS(JSON.parse(JSON.stringify(c))).map(([o,k])=>k);
 out['audRefKey/fbKey']=[audRefKey('a.b/c#d'),fbKey('x.y#z[1]/$')];
 const {pk}=await packChar(c);out['packChar stored form']=JSON.parse(await gunz(pk.z));
 // unpacking may hand back vimg:<h> (play) or the restored picture (sheet); either is fine, losing it is not
 const pic=x=>x==='vimg:'+out['imgHash'][2].slice(0,24)||x===px('A');
 out['unpack own']=pic((await unpackChar(pk))?.info?.portrait);
 out['unpack other side']=z?pic((await unpackChar({z}))?.info?.portrait):null;
 const ops=[],ref=p=>({child:k=>ref(p+'/'+k),set:async()=>{ops.push('set '+p)},remove:async()=>{ops.push('remove '+p)},once:async()=>({val:()=>null})});
 const db0=FB.db;FB.db={ref};try{await imgRef('vimg:h1','map',false)}finally{FB.db=db0}
 out['imgRef ops']=ops;
 return {out,z:pk.z}}"""
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',headless=True);res={};errs=[]
    for name,f in (('play',PLAY),('sheet',SHEET)):
        pg=b.new_page();pg.on('pageerror',lambda e,n=name:errs.append(n+': '+str(e)[:160]))
        pg.goto(url(f));pg.wait_for_function("()=>typeof packChar==='function'&&typeof imgRef==='function'&&typeof FB==='object'",timeout=90000)
        res[name]=pg
    a=res['play'].evaluate(PROBE,None);s=res['sheet'].evaluate(PROBE,a['z']);a=res['play'].evaluate(PROBE,s['z'])
    b.close()
srv.shutdown()
bad=0
for k in a['out']:
    same=json.dumps(a['out'][k],sort_keys=True)==json.dumps(s['out'][k],sort_keys=True)
    if k.startswith('unpack'):same=a['out'][k] is True and s['out'][k] is True
    tag='OK  ' if same else ('KNOWN' if k in KNOWN else 'FAIL');bad+=tag=='FAIL'
    print(tag,k,'' if same else f"play={json.dumps(a['out'][k],ensure_ascii=False)[:160]} sheet={json.dumps(s['out'][k],ensure_ascii=False)[:160]}")
for k in KNOWN:
    if json.dumps(a['out'].get(k))==json.dumps(s['out'].get(k)):print('NOTE',k,'now matches: drop it from KNOWN')
if errs:print('page errors (not counted):',errs[:3])
sys.exit(1 if bad else 0)
