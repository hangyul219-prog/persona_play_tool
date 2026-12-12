# inserts the Declare UX layer (dux.css + dux.js) before </body> of the Persona play tool; re-runnable (replaces its own block)
# usage: python -I -X utf8 tools/declareux/dux_apply.py index.html
import sys, pathlib, time

p = pathlib.Path(sys.argv[1])
D = pathlib.Path(__file__).parent
b = p.read_bytes()
rd = lambda n: (D / n).read_bytes().replace(b'\r\n', b'\n')
blk = b'<style id="vp-dux-css">' + rd('dux.css') + b'</style><script id="vp-dux-js">' + rd('dux.js') + b'</script><!--/vp-dux-->'
S = b'<style id="vp-dux-css">'
E = b'<!--/vp-dux-->'
if S in b:
    i = b.index(S)
    j = b.index(E, i) + len(E)
    b = b[:i] + blk + b[j:]
else:
    k = b.rindex(b'</body>')
    b = b[:k] + blk + b[k:]
for _ in range(20):
    try:
        p.write_bytes(b)
        break
    except OSError:
        time.sleep(0.5)
else:
    raise SystemExit('write failed')
print('ok', len(blk))
