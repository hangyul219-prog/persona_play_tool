"""Battle wheel art as vector SVG (P3 / P4 / P5): the card shape (--vd-card, used as a CSS mask) and the ring behind
the wheel (--vd-back). Replaces the old 90px / 600px tall webp bitmaps that aliased when scaled.
Run:  python tools/wheelsvg/wheelsvg.py --css   → prints the six CSS custom-property rules to paste into index.html (vp-dial-css)."""
import math, random, json, sys, urllib.parse
random.seed(5)
f = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')

def svg(w, h, body, defs=''):
    return f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' preserveAspectRatio='none'>" + (f"<defs>{defs}</defs>" if defs else '') + body + "</svg>"

# ---------------- card masks (only the shape matters: alpha) ----------------
CARD = {}
# P3: chamfered glass plate — long left diagonal, pointed right chamfer
CARD['p3'] = svg(530, 90, "<path d='M0 90 L38 0 L506 0 L530 40 L512 90 Z'/>")
# P4: rounded TV-caption bar with a little plug tab on the left
CARD['p4'] = svg(586, 90, "<rect x='18' y='6' width='568' height='84' rx='24'/><rect x='0' y='38' width='24' height='18' rx='3'/>")
# P5: torn ransom-note strip — zigzag left end, uneven top/bottom, sharp slanted right end
# notches are kept away from the text: the kind label (top left), the number (left), the cost (right) — the first cut clipped them
CARD['p5'] = svg(480, 90, "<path d='M10 6 L222 2 L240 9 L384 3 L398 7 L479 2 L468 86 L392 89 L372 83 L214 89 L6 90 L16 78 L3 68 L14 56 L2 44 L13 32 L1 20 Z'/>")

# ---------------- the ring behind the wheel (a half ring, centre on the left edge) ----------------
W, H, CX, CY = 300, 600, 0, 300
def arcpts(r, a0, a1, n, jit=0):
    out = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        rr = r + (random.uniform(-jit, jit) if jit else 0)
        out.append((CX + rr * math.cos(a), CY + rr * math.sin(a)))
    return out
def ringpath(ro, ri, jo=0, ji=0, n=90):
    A0, A1 = -math.pi / 2 - .02, math.pi / 2 + .02
    o = arcpts(ro, A0, A1, n, jo); i = arcpts(ri, A1, A0, n, ji)
    return 'M' + ' L'.join(f(x) + ' ' + f(y) for x, y in o + i) + ' Z'
def smooth_ring(ro, ri):  # true arcs: crisp at any size
    return (f"M0 {f(CY-ro)} A{ro} {ro} 0 0 1 0 {f(CY+ro)} L0 {f(CY+ri)} A{ri} {ri} 0 0 0 0 {f(CY-ri)} Z")

BACK = {}
# P3: deep-blue → cyan glass ring with a moonlight inner edge, a thin outer line and clock ticks
ticks = ''.join(
    f"<line x1='{f(268*math.cos(a))}' y1='{f(CY+268*math.sin(a))}' x2='{f((276 if k%5 else 286)*math.cos(a))}' y2='{f(CY+(276 if k%5 else 286)*math.sin(a))}'/>"
    for k, a in ((k, -math.pi/2 + math.pi*k/60) for k in range(1, 60)))
BACK['p3'] = svg(W, H,
    f"<path d='{smooth_ring(262, 214)}' fill='url(#g)'/>"
    f"<path d='{smooth_ring(262, 214)}' fill='url(#s)' opacity='.55'/>"
    f"<path d='M0 {CY-214} A214 214 0 0 1 0 {CY+214}' fill='none' stroke='#e6f3ff' stroke-width='2.2' opacity='.85'/>"
    f"<path d='M0 {CY-262} A262 262 0 0 1 0 {CY+262}' fill='none' stroke='#4fc3ff' stroke-width='1.2'/>"
    f"<path d='M0 {CY-292} A292 292 0 0 1 0 {CY+292}' fill='none' stroke='#38b6ff' stroke-width='.8' opacity='.55'/>"
    f"<g stroke='#bfe6ff' stroke-width='1.1' opacity='.6'>{ticks}</g>",
    "<radialGradient id='g' cx='0' cy='300' r='262' gradientUnits='userSpaceOnUse'><stop offset='.8' stop-color='#0b2a63'/><stop offset='.93' stop-color='#1478ff'/><stop offset='1' stop-color='#38b6ff'/></radialGradient>"
    "<linearGradient id='s' x1='0' y1='0' x2='0' y2='600' gradientUnits='userSpaceOnUse'><stop offset='.2' stop-color='#4fc3ff' stop-opacity='0'/><stop offset='.5' stop-color='#8fe0ff'/><stop offset='.8' stop-color='#4fc3ff' stop-opacity='0'/></linearGradient>")

# P4: signal-yellow ring, halftone dots, thick black outlines, hard offset shadow, speed lines
dots = []
for y in range(8, 600, 10):
    for x in range(4, 280, 10):
        xx = x + (5 if (y // 10) % 2 else 0); r = math.hypot(xx, y - CY)
        if 214 < r < 256:
            t = (r - 214) / 42; dots.append(f"<circle cx='{xx}' cy='{y}' r='{f(.6 + 2.6 * t)}'/>")
BACK['p4'] = svg(W, H,
    f"<path d='{smooth_ring(262, 208)}' fill='#000' transform='translate(7 7)'/>"
    f"<path d='{smooth_ring(262, 208)}' fill='#ffe100' stroke='#111' stroke-width='5' stroke-linejoin='round'/>"
    f"<g fill='#121212' opacity='.85' clip-path='url(#c)'>{''.join(dots)}</g>"
    f"<path d='{smooth_ring(262, 208)}' fill='none' stroke='#111' stroke-width='5'/>"
    "<g stroke='#111' stroke-width='3.5' stroke-linecap='round'><line x1='272' y1='290' x2='296' y2='290'/><line x1='274' y1='300' x2='298' y2='300'/><line x1='272' y1='310' x2='292' y2='310'/></g>",
    f"<clipPath id='c'><path d='{smooth_ring(259, 211)}'/></clipPath>")

# P5: torn white paper ring, heavy black outline, red slashes and stars
def star(cx, cy, r, rot=0):
    p = []
    for i in range(10):
        a = rot - math.pi / 2 + i * math.pi / 5; rr = r if i % 2 == 0 else r * .42
        p.append(f(cx + rr * math.cos(a)) + ' ' + f(cy + rr * math.sin(a)))
    return "<path d='M" + ' L'.join(p) + " Z'/>"
def slash(cx, cy, ang, ln, wd):
    dx, dy = math.cos(ang), math.sin(ang); nx, ny = -dy, dx
    pts = [(cx - dx * ln, cy - dy * ln), (cx + nx * wd, cy + ny * wd), (cx + dx * ln, cy + dy * ln), (cx - nx * wd * .4, cy - ny * wd * .4)]
    return "<path d='M" + ' L'.join(f(x) + ' ' + f(y) for x, y in pts) + " Z'/>"
rp = ringpath(268, 206, 7, 5, 120)
reds = []
for a_deg, kind in [(-78, 'x'), (-62, 's'), (-38, 'star'), (-14, 's'), (2, 'x'), (16, 's'), (36, 'star'), (60, 's'), (76, 'x')]:
    a = math.radians(a_deg); r = 237; cx, cy = r * math.cos(a), CY + r * math.sin(a); tang = a + math.pi / 2
    if kind == 'star': reds.append(star(cx, cy, 17, .3))
    elif kind == 's': reds.append(slash(cx, cy, tang + .35, 30, 4.5)); reds.append(slash(cx + 8, cy + 6, tang + .45, 20, 3))
    else: reds.append(slash(cx, cy, tang + .5, 34, 5)); reds.append(slash(cx, cy, tang - .55, 30, 4.5))
BACK['p5'] = svg(W, H,
    f"<path d='{rp}' fill='#0b0b0b' transform='translate(5 6)'/>"
    f"<path d='{rp}' fill='#fff' stroke='#0b0b0b' stroke-width='5' stroke-linejoin='miter'/>"
    f"<g fill='#e60012' clip-path='url(#c)'>{''.join(reds)}</g>",
    f"<clipPath id='c'><path d='{rp}'/></clipPath>")

def uri(s):
    return 'url("data:image/svg+xml,' + urllib.parse.quote(s, safe=" =:/,.-'()") + '")'

if __name__ == '__main__':
    for k in CARD:
        print(f'html[data-theme="{k}"]{{--vd-card:{uri(CARD[k])}}}')
        print(f'html[data-theme="{k}"]{{--vd-back:{uri(BACK[k])}}}')
