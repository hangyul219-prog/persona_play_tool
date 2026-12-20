# Inject the dice cinematic into index.html (re-runnable). Art goes to assets/dice-<series>-<name>.webp (readable names,
# as tools/organize_assets.py names everything in assets/; run that afterwards to refresh assets/ASSETS.md).
# usage: python -I -X utf8 tools/dicecine/dc_apply.py [index.html]
import json,pathlib,re,shutil,sys
base=pathlib.Path(__file__).resolve().parent
target=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else base.parent.parent/'index.html'
assets=target.parent/'assets';assets.mkdir(exist_ok=True)
art={}
for f in sorted((base/'art').glob('*.webp')):
    th,name=f.stem.split('_',1);out=f'dice-{name}.webp' if th=='all' else f'dice-{th}-{name}.webp'
    shutil.copyfile(f,assets/out);art[('' if th=='all' else th+'/')+name]=f'assets/{out}'
css=(base/'dc.css').read_text('utf-8').strip();js=(base/'dc.js').read_text('utf-8').strip()
block=f'<style id="vp-dc-css">\n{css}\n</style><script id="vp-dc-js">\nwindow.__DC_ART={json.dumps(art,separators=(",",":"))};\n{js}\n</script><!--/vp-dc-->'
html=target.read_text('utf-8');pat=re.compile(r'<style id="vp-dc-css">[\s\S]*?<!--/vp-dc-->')
if pat.search(html):html=pat.sub(lambda _:block,html,count=1)
else:
    i=html.rfind('</body>')
    if i<0:raise SystemExit('no </body> found')
    html=html[:i]+block+'\n'+html[i:]
target.write_text(html,'utf-8');print('ok',len(block),'bytes,',len(art),'pictures')
