# Video + stills of the dice roller and the roll cut-in, per series and outcome. Screenshots of this page are too slow to
# time, so each series is recorded as a video and the stills are cut out of it at fixed moments after each roll.
# Offline (no Firebase): a local test character, packets built the way plDiceBroadcast builds them.
# usage: python -I -X utf8 tests/dice_cine_shots.py <out dir> [index.html] [p5,p4,p3]
import functools,http.server,pathlib,subprocess,sys,threading,time
from playwright.sync_api import sync_playwright
import imageio_ffmpeg
FF=imageio_ffmpeg.get_ffmpeg_exe()
OUT=pathlib.Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
PAGE=pathlib.Path(sys.argv[2]).resolve() if len(sys.argv)>2 else pathlib.Path(__file__).resolve().parent.parent/'index.html'
SERIES=(sys.argv[3] if len(sys.argv)>3 else 'p5,p4,p3').split(',')
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(type('Q',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=str(PAGE.parent)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/{PAGE.name}'
PACKETS={
 'win':   {'dice':[7,3,7,10,5,2],'matches':[{'w':2,'h':7,'value':7,'ok':True,'color':'#ff5a6e','rawWidth':2}],'verdict':'성공'},
 'crit':  {'dice':[7,3,7,10,7,2],'matches':[{'w':3,'h':7,'value':7,'ok':True,'color':'#ff5a6e','rawWidth':3}],'verdict':'성공'},
 'fail':  {'dice':[2,9,2,6,4,8],'matches':[{'w':2,'h':2,'value':2,'ok':False,'color':'#ff5a6e','rawWidth':2}],'verdict':'난이도 미달'},
 'fumble':{'dice':[1,3,5,6,8,10],'matches':[],'verdict':'일치 세트 없음'},
}
MOMENTS=[('a-throw',.45),('b-land',1.45),('c-verdict',2.3),('d-hold',3.4)]# seconds after the packet plays
GAP=5.2# seconds each roll gets on video
def cut(video,at,png):subprocess.run([FF,'-y','-loglevel','error','-ss',f'{at:.2f}','-i',str(video),'-frames:v','1',str(png)],check=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',args=['--enable-unsafe-swiftshader'])
    for th in SERIES:
        ctx=b.new_context(viewport={'width':1280,'height':800},record_video_dir=str(OUT/'_raw'),record_video_size={'width':1280,'height':800})
        ctx.add_init_script("sessionStorage.setItem('vt.in','1')")
        pg=ctx.new_page();t0=time.monotonic()
        pg.goto(URL,wait_until='domcontentloaded');pg.wait_for_timeout(4000)
        pg.evaluate("()=>{document.getElementById('vt')?.remove();const c=blankChar();c.info.name='아마미야 렌';S.chars.t1=c;S.cur='t1';S.settings.playSound=false}")
        pg.evaluate(f"()=>{{S.theme='{th}';document.documentElement.dataset.theme='{th}';window.__VP_diceCine?.load()}}");pg.wait_for_timeout(1500)
        pg.evaluate("()=>openRoll({label:'근력 + 격투',n:6})");pg.wait_for_timeout(700)
        marks=[('0-roller',time.monotonic()-t0)]
        pg.wait_for_timeout(300);pg.click('#dock [data-a="rClose"]');pg.wait_for_timeout(300)# the cut-in alone, as after your own ROLL
        for tier,pk in PACKETS.items():
            pg.evaluate("()=>PL.diceCancel?.()")
            at=time.monotonic()-t0
            pg.evaluate("pk=>plPlayDice({type:'dice',id:'shot-'+Math.random(),t:Date.now(),who:'아마미야 렌',label:'근력 + 격투',kind:'human',...pk})",pk)
            marks+=[(f'{tier}-{n}',at+s) for n,s in MOMENTS];pg.wait_for_timeout(GAP*1000)
        video=pathlib.Path(pg.video.path());ctx.close()
        mp4=OUT/f'{th}.mp4';subprocess.run([FF,'-y','-loglevel','error','-i',str(video),'-c:v','libx264','-pix_fmt','yuv420p','-crf','20',str(mp4)],check=True)
        for name,at in marks:cut(mp4,at,OUT/f'{th}-{name}.png')
    b.close()
print('saved to',OUT)
