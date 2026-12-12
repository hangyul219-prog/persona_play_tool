import pathlib, re, sys

base = pathlib.Path(__file__).resolve().parent
css = (base / "rsx.css").read_text("utf-8").strip()
js = (base / "rsx.js").read_text("utf-8").strip()
target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else base.parent.parent / "index.html"
html = target.read_text("utf-8")

block = f'<style id="vp-rsx-css">\n{css}\n</style><script id="vp-rsx-js">\n{js}\n</script><!--/vp-rsx-->'
pat = re.compile(r'<style id="vp-rsx-css">[\s\S]*?<!--/vp-rsx-->')
if pat.search(html):
    html = pat.sub(lambda _: block, html, count=1)
else:
    idx = html.rfind("</body>")
    if idx < 0:
        raise SystemExit("no </body> found")
    html = html[:idx] + "\n" + block + "\n" + html[idx:]

target.write_text(html, "utf-8")
print("ok", len(block))
