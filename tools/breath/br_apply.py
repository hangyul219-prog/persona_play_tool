# inserts the breathing layer (breath.css + breath.js) before </body>; re-runnable (replaces its own block). Same files for Fabula and Persona.
# usage: python -I -X utf8 tools/breath/br_apply.py index.html
import sys,pathlib,time
p=pathlib.Path(sys.argv[1]);D=pathlib.Path(__file__).parent;b=p.read_bytes()
rd=lambda n:(D/n).read_bytes().replace(b'\r\n',b'\n')
S=b'<style id="br-css">';E=b'<!--/br-->'
blk=S+rd('breath.css')+b'</style><script id="br-js">'+rd('breath.js')+b'</script>'+E
if S in b:i=b.index(S);j=b.index(E,i)+len(E);b=b[:i]+blk+b[j:]
else:k=b.rindex(b'</body>');b=b[:k]+blk+b[k:]
for n in range(20):# the file can be briefly locked while a preview server reads it (Errno 22)
    try:p.write_bytes(b);break
    except OSError:time.sleep(.5)
else:raise SystemExit('write failed')
print('ok',len(blk))
