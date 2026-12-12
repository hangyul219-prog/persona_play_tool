# inserts the Offline Combat Test Harness (ot.js) before </body> of the Persona play tool; re-runnable
# usage: python -I -X utf8 tools/offlinetest/ot_apply.py index.html
import sys, pathlib, time

p = pathlib.Path(sys.argv[1])
D = pathlib.Path(__file__).parent
b = p.read_bytes()
rd = lambda n: (D / n).read_bytes().replace(b'\r\n', b'\n')
blk = b'<script id="vp-ot-js">' + rd('ot.js') + b'</script><!--/vp-ot-->'
S = b'<script id="vp-ot-js">'
E = b'<!--/vp-ot-->'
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
