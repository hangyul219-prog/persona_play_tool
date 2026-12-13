# inserts the GM planning whiteboard (wb.css + wb.js) before </body>; re-runnable (replaces its own block).
# usage: python -I -X utf8 tools/gmwhiteboard/wb_apply.py index.html
import sys,pathlib,time
p=pathlib.Path(sys.argv[1]);D=pathlib.Path(__file__).parent;b=p.read_bytes()
rd=lambda n:(D/n).read_bytes().replace(b'\r\n',b'\n')
S=b'<style id="vwb-css">';E=b'<!--/vwb-->'
blk=S+rd('wb.css')+b'</style><script id="vwb-js">'+rd('wb.js')+b'</script>'+E
if S in b:i=b.index(S);j=b.index(E,i)+len(E);b=b[:i]+blk+b[j:]
else:k=b.rindex(b'</body>');b=b[:k]+blk+b[k:]
for n in range(20):
    try:p.write_bytes(b);break
    except OSError:time.sleep(.5)
else:raise SystemExit('write failed')
print('ok',len(blk))
