"""
EcoTech Kazakhstan — AI иллюстрацияларының генераторы.
Claude (Anthropic) AI моделі жазған процедуралық SVG-генератор: әр сурет
параметрлер мен кездейсоқ тұқым (seed) бойынша қабаттардан құрастырылады.
Іске қосу:  python3 tools/art.py   →  assets/img/ai/*.svg
"""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets" / "img" / "ai"
W, H = 1600, 1000


class Svg:
    def __init__(self, seed=1):
        self.defs = []
        self.body = []
        self.rng = random.Random(seed)
        self.gid = 0

    def uid(self, p="g"):
        self.gid += 1
        return f"{p}{self.gid}"

    def lin(self, stops, x1=0, y1=0, x2=0, y2=1):
        i = self.uid("lg")
        s = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
        self.defs.append(f'<linearGradient id="{i}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>')
        return f"url(#{i})"

    def rad(self, stops, cx=.5, cy=.5, r=.5):
        i = self.uid("rg")
        s = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
        self.defs.append(f'<radialGradient id="{i}" cx="{cx}" cy="{cy}" r="{r}">{s}</radialGradient>')
        return f"url(#{i})"

    def blur(self, sd):
        i = self.uid("bl")
        self.defs.append(f'<filter id="{i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{sd}"/></filter>')
        return f"url(#{i})"

    def add(self, s):
        self.body.append(s)

    def save(self, name, title):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img">'
               f'<title>{title}</title><desc>AI иллюстрация: Claude (Anthropic) процедуралық SVG-генераторы, EcoTech Kazakhstan жобасы.</desc>'
               f'<defs>{"".join(self.defs)}</defs>{"".join(self.body)}</svg>')
        (OUT / f"{name}.svg").write_text(svg, encoding="utf-8")
        print("✓", name, len(svg) // 1024, "KB")


# ---------------- примитивтер ----------------
def sky(s, top, bottom, mid=None):
    stops = [(0, top, 1)] + ([(.55, mid, 1)] if mid else []) + [(1, bottom, 1)]
    s.add(f'<rect width="{W}" height="{H}" fill="{s.lin(stops)}"/>')


def sun(s, x, y, r, core="#fff7d6", glow="#ffd27a", glow_r=3.2):
    s.add(f'<circle cx="{x}" cy="{y}" r="{r * glow_r}" fill="{s.rad([(0, glow, .55), (1, glow, 0)])}"/>')
    s.add(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{core}"/>')


def cloud(s, x, y, sc=1, color="#ffffff", op=.85):
    parts = [(0, 0, 60), (55, -25, 50), (105, 0, 55), (50, 15, 55), (-45, 12, 40), (150, 15, 38)]
    blobs = "".join(f'<circle cx="{x + dx * sc}" cy="{y + dy * sc}" r="{r * sc}"/>' for dx, dy, r in parts)
    s.add(f'<g fill="{color}" opacity="{op}">{blobs}</g>')


def ridge(s, base, amp, n, fill, seed_off=0, snow=None, jag=0.0):
    rng = random.Random(seed_off)
    pts = []
    xs = [i * W / n for i in range(n + 1)]
    for x in xs:
        y = base - amp * (0.45 + 0.55 * rng.random())
        pts.append((x, y))
    d = f"M0 {H} L0 {pts[0][1]:.0f} "
    for i in range(1, len(pts)):
        px, py = pts[i - 1]
        x, y = pts[i]
        mx = (px + x) / 2
        peak = min(py, y) - amp * jag * rng.random()
        d += f"L{mx:.0f} {peak:.0f} L{x:.0f} {y:.0f} "
    d += f"L{W} {H} Z"
    s.add(f'<path d="{d}" fill="{fill}"/>')
    if snow:
        for i in range(1, len(pts)):
            px, py = pts[i - 1]
            x, y = pts[i]


def hills(s, base, amp, waves, fill, phase=0):
    d = f"M0 {H} "
    for i in range(0, W + 21, 20):
        y = base - amp * math.sin(i / W * math.pi * waves + phase) * 0.6 - amp * 0.4 * math.sin(i / W * math.pi * waves * 2.3 + phase * 2)
        d += f"L{i} {y:.1f} "
    d += f"L{W} {H} Z"
    s.add(f'<path d="{d}" fill="{fill}"/>')


def turbine(s, x, base, h, ang=0, color="#f4f7f5", shade="#c9d6cf", blade=1.0):
    top = base - h
    s.add(f'<path d="M{x - h * .03} {base} L{x - h * .012} {top} L{x + h * .012} {top} L{x + h * .03} {base} Z" fill="{color}"/>')
    s.add(f'<path d="M{x} {base} L{x + h * .012} {top} L{x + h * .03} {base} Z" fill="{shade}" opacity=".6"/>')
    L = h * .48 * blade
    blades = ""
    for k in range(3):
        a = ang + k * 120
        blades += (f'<path transform="rotate({a} {x} {top})" d="M{x} {top} C{x + L * .06} {top - L * .25} {x + L * .05} {top - L * .7} {x} {top - L} '
                   f'C{x - L * .02} {top - L * .7} {x - L * .04} {top - L * .25} {x} {top} Z" fill="{color}"/>')
    s.add(blades)
    s.add(f'<ellipse cx="{x}" cy="{top}" rx="{h * .035}" ry="{h * .02}" fill="{shade}"/><circle cx="{x}" cy="{top}" r="{h * .014}" fill="{color}"/>')


def solar_row(s, x, y, w, h, n, tilt=0.35, frame="#0d2a3a", cell="#1f5f8b", glint="#8fd3ff"):
    pw = w / n
    for i in range(n):
        px = x + i * pw
        top = y - h
        d = f"M{px + pw * tilt * .3} {top} L{px + pw * (1 + tilt * .3) - 6} {top} L{px + pw - 6} {y} L{px} {y} Z"
        g = s.lin([(0, glint, .9), (.35, cell, 1), (1, "#0f3550", 1)], 0, 0, 1, 1)
        s.add(f'<path d="{d}" fill="{g}" stroke="{frame}" stroke-width="2"/>')
        for k in range(1, 4):
            yy = top + h * k / 4
            off = pw * tilt * .3 * (1 - k / 4)
            s.add(f'<line x1="{px + off}" y1="{yy}" x2="{px + pw - 6 + off}" y2="{yy}" stroke="{frame}" stroke-width="1" opacity=".55"/>')
        for k in range(1, 3):
            xx = px + (pw - 6) * k / 3
            s.add(f'<line x1="{xx + pw * tilt * .3}" y1="{top}" x2="{xx}" y2="{y}" stroke="{frame}" stroke-width="1" opacity=".55"/>')
        s.add(f'<rect x="{px + pw * .45}" y="{y}" width="4" height="{h * .35}" fill="#5b6b73"/>')


def tree(s, x, y, r, c1="#1f7a4d", c2="#2fa36b", trunk="#5b4333"):
    s.add(f'<rect x="{x - r * .09}" y="{y - r * .2}" width="{r * .18}" height="{r * .9}" fill="{trunk}"/>')
    s.add(f'<circle cx="{x}" cy="{y - r * .55}" r="{r * .75}" fill="{c1}"/>')
    s.add(f'<circle cx="{x - r * .25}" cy="{y - r * .8}" r="{r * .45}" fill="{c2}" opacity=".9"/>')


def poplar(s, x, y, h, c="#256f45"):
    s.add(f'<ellipse cx="{x}" cy="{y - h * .55}" rx="{h * .14}" ry="{h * .5}" fill="{c}"/><rect x="{x - 3}" y="{y - h * .1}" width="6" height="{h * .12}" fill="#5b4333"/>')


def building(s, x, base, w, h, body, win="#fff3c4", lit=.35, roof_green=False, rng=None, glass=False):
    rng = rng or random.Random(int(x))
    s.add(f'<rect x="{x}" y="{base - h}" width="{w}" height="{h}" fill="{body}"/>')
    s.add(f'<rect x="{x + w * .72}" y="{base - h}" width="{w * .28}" height="{h}" fill="#000" opacity=".12"/>')
    if glass:
        g = s.lin([(0, "#bfe9ff", .55), (1, "#bfe9ff", .05)], 0, 0, 1, 1)
        s.add(f'<rect x="{x}" y="{base - h}" width="{w}" height="{h}" fill="{g}"/>')
    cols = max(2, int(w // 18))
    rows = max(2, int(h // 26))
    cw = w / cols
    rh = h / rows
    wins = ""
    for r in range(1, rows):
        for c in range(cols):
            if rng.random() < .85:
                on = rng.random() < lit
                wins += f'<rect x="{x + c * cw + cw * .22:.1f}" y="{base - h + r * rh - rh * .2:.1f}" width="{cw * .56:.1f}" height="{rh * .42:.1f}" fill="{win if on else "#ffffff"}" opacity="{.95 if on else .16}"/>'
    s.add(wins)
    if roof_green:
        for k in range(int(w // 22) + 1):
            s.add(f'<circle cx="{x + 8 + k * 22}" cy="{base - h - 4}" r="{11 + rng.random() * 6:.1f}" fill="#2fa36b"/>')


def sensor(s, x, base, h, color="#0b3b2e", led="#34d399", arcs=3):
    s.add(f'<rect x="{x - 3}" y="{base - h}" width="6" height="{h}" fill="#5c6f69"/>')
    s.add(f'<rect x="{x - 18}" y="{base - h - 26}" width="36" height="30" rx="7" fill="{color}"/>')
    s.add(f'<circle cx="{x}" cy="{base - h - 11}" r="5" fill="{led}"/>')
    for k in range(1, arcs + 1):
        r = 18 + k * 16
        s.add(f'<path d="M{x - r * .7} {base - h - 30 - r * .55} A{r} {r} 0 0 1 {x + r * .7} {base - h - 30 - r * .55}" fill="none" stroke="{led}" stroke-width="4" stroke-linecap="round" opacity="{1 - k * .25}"/>')


def card(s, x, y, w, h, title=None, fill="#ffffff", op=.92):
    s.add(f'<g filter="{s.blur(0) if False else ""}"></g>')
    s.add(f'<rect x="{x + 6}" y="{y + 10}" width="{w}" height="{h}" rx="22" fill="#000" opacity=".14"/>')
    s.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22" fill="{fill}" opacity="{op}"/>')


def network(s, nodes, edges, color="#6ee7b7", r=7, op=.9):
    for a, b in edges:
        x1, y1 = nodes[a]
        x2, y2 = nodes[b]
        s.add(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2" opacity="{op * .5}"/>')
    for x, y in nodes:
        s.add(f'<circle cx="{x}" cy="{y}" r="{r * 2.2}" fill="{color}" opacity=".15"/><circle cx="{x}" cy="{y}" r="{r}" fill="{color}" opacity="{op}"/>')


def yurt(s, x, base, w):
    h = w * .55
    s.add(f'<path d="M{x - w / 2} {base} L{x - w / 2} {base - h * .45} Q{x} {base - h * 1.25} {x + w / 2} {base - h * .45} L{x + w / 2} {base} Z" fill="#f3ead8"/>')
    s.add(f'<path d="M{x - w / 2} {base - h * .45} Q{x} {base - h * 1.25} {x + w / 2} {base - h * .45} Q{x} {base - h * .75} {x - w / 2} {base - h * .45} Z" fill="#c8a97e" opacity=".55"/>')
    s.add(f'<rect x="{x - w * .1}" y="{base - h * .38}" width="{w * .2}" height="{h * .38}" fill="#b4472f"/>')
    s.add(f'<path d="M{x - w / 2} {base - h * .3} L{x + w / 2} {base - h * .3}" stroke="#b4472f" stroke-width="5"/>')


def leaf_path(cx, cy, L, wd, ang):
    return (f'<path transform="rotate({ang} {cx} {cy})" d="M{cx} {cy} C{cx + wd} {cy - L * .25} {cx + wd} {cy - L * .75} {cx} {cy - L} '
            f'C{cx - wd} {cy - L * .75} {cx - wd} {cy - L * .25} {cx} {cy} Z"')


def birds(s, x, y, n, color="#0b3b2e", rng=None):
    rng = rng or random.Random(3)
    for i in range(n):
        bx, by, sc = x + rng.random() * 180, y + rng.random() * 70, .6 + rng.random() * .6
        s.add(f'<path d="M{bx} {by} q{10 * sc} {-9 * sc} {20 * sc} 0 q{10 * sc} {-9 * sc} {20 * sc} 0" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>')


# ---------------- сахналар ----------------
def hero():
    s = Svg(11)
    sky(s, "#0a3a2d", "#bfe8c9", "#3f9b77")
    sun(s, 1200, 260, 90, glow="#ffe39a")
    cloud(s, 260, 220, 1.0, op=.35)
    cloud(s, 900, 160, .7, op=.3)
    ridge(s, 560, 260, 9, "#2c6b5a", 4, jag=.35)
    ridge(s, 600, 150, 12, "#1d5847", 7, jag=.2)
    hills(s, 720, 70, 2.2, "#4fae7a")
    for i, (x, h, a) in enumerate([(980, 330, 15), (1130, 380, 60), (1290, 300, 100), (1440, 350, 30)]):
        turbine(s, x, 735 - i * 4, h, a)
    hills(s, 820, 60, 1.5, "#2f8f5f", 1.2)
    solar_row(s, 120, 870, 640, 70, 8)
    solar_row(s, 180, 960, 720, 80, 8)
    for x in range(860, 1600, 70):
        tree(s, x, 940 + (x % 3) * 8, 46)
    sensor(s, 900, 880, 150)
    # цифрлық қабат
    nodes = [(1040, 520), (1180, 470), (1320, 540), (1240, 620), (1100, 640)]
    network(s, nodes, [(0, 1), (1, 2), (2, 3), (3, 4), (4, 0), (1, 3)], "#a7f3d0", 6, .8)
    yurt(s, 640, 760, 120)
    birds(s, 420, 300, 5, "#e6fff4")
    s.save("hero-nature-tech", "Табиғат пен технологиялар үйлесімі")


def eco_city():
    s = Svg(21)
    sky(s, "#7cc8e8", "#e9fbf2", "#bfe9f3")
    sun(s, 1350, 170, 70)
    cloud(s, 200, 160, .9)
    cloud(s, 760, 110, .7, op=.7)
    ridge(s, 520, 160, 10, "#9cc7b8", 5)
    for i, x in enumerate(range(1000, 1600, 150)):
        turbine(s, x, 560, 230, 20 + i * 37, color="#ffffff", shade="#b9cec5")
    rng = random.Random(5)
    x = 0
    while x < W:
        w = rng.randint(70, 140)
        h = rng.randint(250, 520)
        building(s, x, 820, w, h, rng.choice(["#0f4d3b", "#145c47", "#1c6b54", "#0b3b2e"]), lit=.25, roof_green=rng.random() < .6, rng=rng, glass=rng.random() < .4)
        # вертикал бақтар
        if rng.random() < .5:
            for k in range(6):
                s.add(f'<circle cx="{x + rng.random() * w:.0f}" cy="{820 - h + rng.random() * h:.0f}" r="{8 + rng.random() * 10:.0f}" fill="#34d399" opacity=".85"/>')
        x += w + rng.randint(8, 26)
    # монорельс / трамвай
    s.add(f'<rect x="0" y="760" width="{W}" height="16" fill="#e6efe9"/>')
    s.add('<rect x="420" y="712" width="380" height="52" rx="22" fill="#ffffff"/><rect x="420" y="738" width="380" height="8" fill="#10b981"/>')
    for k in range(7):
        s.add(f'<rect x="{445 + k * 50}" y="722" width="36" height="14" rx="4" fill="#9ad8f0"/>')
    hills(s, 880, 40, 1.4, "#3fa36c")
    for x in range(30, W, 85):
        tree(s, x, 930, 44, "#1f7a4d", "#3dbb7c")
    s.add(f'<rect x="0" y="940" width="{W}" height="60" fill="#2a8f5c"/>')
    s.add('<path d="M0 975 C400 955 1200 995 1600 970" stroke="#e8f7ee" stroke-width="10" fill="none" stroke-dasharray="40 30"/>')
    birds(s, 700, 220, 6)
    s.save("eco-city-future", "Болашақтың экологиялық таза қаласы")


def solar_wind_kz():
    s = Svg(31)
    sky(s, "#1b2a6b", "#ffb36b", "#f27a6b")
    sun(s, 800, 600, 120, core="#fff1c7", glow="#ffcf6b", glow_r=3.6)
    cloud(s, 200, 260, 1.1, "#ffd6c2", .35)
    cloud(s, 1200, 200, .9, "#ffd6c2", .3)
    ridge(s, 620, 230, 9, "#6b3d6e", 13, jag=.45)
    ridge(s, 650, 120, 14, "#4a2f5c", 17, jag=.25)
    hills(s, 690, 30, 1.0, "#c77a4f")
    for i, x in enumerate([150, 330, 520, 1080, 1270, 1460]):
        turbine(s, x, 700, 300 + (i % 3) * 40, i * 41, color="#2a1f3d", shade="#2a1f3d")
    s.add(f'<rect x="0" y="690" width="{W}" height="{H - 690}" fill="{s.lin([(0, "#d99055", 1), (1, "#8c4f2f", 1)])}"/>')
    for r in range(4):
        solar_row(s, -40 + r * 20, 780 + r * 62, W + 80, 46 + r * 8, 16 + r, glint="#ffd6a3", cell="#283e73", frame="#1a1f3d")
    yurt(s, 1380, 760, 150)
    s.add('<path d="M1300 765 L1460 765" stroke="#8c4f2f" stroke-width="4"/>')
    birds(s, 560, 330, 5, "#2a1f3d")
    s.save("kz-solar-wind", "Қазақстандағы күн және жел энергетикасы")


def smart_recycling():
    s = Svg(41)
    sky(s, "#e9f5ef", "#cfe6dc")
    s.add(f'<rect x="0" y="0" width="{W}" height="120" fill="#0b3b2e"/>')
    for x in range(40, W, 160):
        s.add(f'<rect x="{x}" y="120" width="12" height="120" fill="#0f4d3b"/><rect x="{x - 30}" y="230" width="72" height="14" rx="7" fill="#fff7d6" opacity=".9"/>')
    # үлкен қайта өңдеу белгісі
    cx, cy, R = 1240, 380, 190
    for k in range(3):
        a = k * 120
        s.add(f'<g transform="rotate({a} {cx} {cy})"><path d="M{cx - 40} {cy - R + 10} L{cx + 70} {cy - R + 10} L{cx + 115} {cy - R + 85} L{cx + 145} {cy - R + 65} L{cx + 125} {cy - R + 165} L{cx + 30} {cy - R + 140} L{cx + 62} {cy - R + 118} L{cx + 40} {cy - R + 80} L{cx - 5} {cy - R + 80} Z" fill="#10b981" opacity=".9"/></g>')
    # конвейер
    s.add('<rect x="80" y="640" width="1000" height="40" rx="20" fill="#36474f"/><rect x="100" y="650" width="960" height="20" rx="10" fill="#4f6670"/>')
    for k in range(12):
        s.add(f'<circle cx="{110 + k * 84}" cy="660" r="14" fill="#263238"/>')
    items = [("#3b82f6", "bottle"), ("#f59e0b", "box"), ("#22c55e", "glass"), ("#94a3b8", "can"), ("#3b82f6", "bottle"), ("#f59e0b", "box")]
    for k, (c, t) in enumerate(items):
        x = 150 + k * 150
        if t == "bottle":
            s.add(f'<rect x="{x}" y="570" width="34" height="70" rx="10" fill="{c}" opacity=".85"/><rect x="{x + 10}" y="555" width="14" height="18" fill="{c}"/>')
        elif t == "box":
            s.add(f'<rect x="{x - 10}" y="585" width="70" height="55" fill="{c}"/><path d="M{x - 10} 600 L{x + 60} 600" stroke="#92580a" stroke-width="3"/>')
        elif t == "glass":
            s.add(f'<path d="M{x} 640 L{x + 4} 580 L{x + 28} 580 L{x + 32} 640 Z" fill="{c}" opacity=".7"/>')
        else:
            s.add(f'<rect x="{x}" y="590" width="36" height="50" rx="6" fill="{c}"/><rect x="{x}" y="598" width="36" height="8" fill="#e2e8f0"/>')
    # AI камера және сканер сәулесі
    s.add('<rect x="560" y="300" width="120" height="70" rx="16" fill="#0b3b2e"/><circle cx="620" cy="335" r="22" fill="#34d399"/><circle cx="620" cy="335" r="10" fill="#0b3b2e"/>')
    s.add(f'<path d="M590 370 L460 640 L790 640 L650 370 Z" fill="{s.lin([(0, "#34d399", .55), (1, "#34d399", .05)])}"/>')
    s.add('<rect x="470" y="545" width="110" height="110" rx="8" fill="none" stroke="#10b981" stroke-width="4" stroke-dasharray="14 8"/>')
    # робот қол
    s.add('<rect x="880" y="430" width="60" height="210" rx="18" fill="#cbd5e1"/><path d="M910 450 L1010 380 L1050 410 L960 480 Z" fill="#94a3b8"/><circle cx="910" cy="450" r="26" fill="#64748b"/><path d="M1030 395 l40 30 M1030 395 l45 -5" stroke="#475569" stroke-width="12" stroke-linecap="round"/>')
    # түрлі түсті контейнерлер
    for k, (c, lab) in enumerate([("#3b82f6", "PET"), ("#f59e0b", "ҚАҒАЗ"), ("#22c55e", "ШЫНЫ"), ("#64748b", "МЕТАЛЛ")]):
        x = 140 + k * 260
        s.add(f'<path d="M{x} 760 L{x + 190} 760 L{x + 175} 960 L{x + 15} 960 Z" fill="{c}"/><rect x="{x - 10}" y="740" width="210" height="28" rx="8" fill="{c}"/>')
        s.add(f'<rect x="{x + 45}" y="830" width="100" height="40" rx="10" fill="#fff" opacity=".9"/><text x="{x + 95}" y="858" font-family="Inter, Arial" font-size="20" font-weight="800" text-anchor="middle" fill="{c}">{lab}</text>')
    s.add(f'<rect x="0" y="960" width="{W}" height="40" fill="#9fb8ad"/>')
    # дисплей
    card(s, 1150, 640, 380, 260)
    s.add('<text x="1180" y="690" font-family="Inter, Arial" font-size="26" font-weight="800" fill="#0b3b2e">Сұрыптау · AI</text>')
    for k, (lab, v, c) in enumerate([("PET", .82, "#3b82f6"), ("Қағаз", .64, "#f59e0b"), ("Шыны", .47, "#22c55e"), ("Металл", .35, "#64748b")]):
        y = 730 + k * 40
        s.add(f'<text x="1180" y="{y + 16}" font-family="Inter, Arial" font-size="18" fill="#44564f">{lab}</text><rect x="1290" y="{y}" width="210" height="18" rx="9" fill="#e5eee9"/><rect x="1290" y="{y}" width="{210 * v}" height="18" rx="9" fill="{c}"/>')
    s.save("smart-recycling", "Ақылды қалдықтарды қайта өңдеу жүйесі")


def air_monitoring():
    s = Svg(51)
    sky(s, "#9db3b8", "#e3d9c3", "#c7c6b6")
    sun(s, 300, 200, 60, core="#fff4d9", glow="#f6e2b0")
    rng = random.Random(9)
    x = 0
    while x < W:
        w = rng.randint(80, 150)
        h = rng.randint(220, 480)
        building(s, x, 860, w, h, rng.choice(["#5d6f73", "#6c7c80", "#53656a"]), lit=.15, rng=rng)
        x += w + rng.randint(6, 20)
    # смог қабаты
    s.add(f'<rect x="0" y="300" width="{W}" height="460" fill="{s.lin([(0, "#b9a98f", 0), (.5, "#b9a98f", .55), (1, "#a8977c", .2)])}"/>')
    for k in range(70):
        s.add(f'<circle cx="{rng.random() * W:.0f}" cy="{330 + rng.random() * 400:.0f}" r="{2 + rng.random() * 5:.1f}" fill="#6b5e4a" opacity="{.25 + rng.random() * .35:.2f}"/>')
    s.add(f'<rect x="0" y="860" width="{W}" height="140" fill="#3f5156"/>')
    for k, x in enumerate([180, 620, 1060, 1450]):
        sensor(s, x, 900, 170 + (k % 2) * 40)
    # дрон
    s.add('<g transform="translate(820 230)"><rect x="-60" y="-12" width="120" height="24" rx="12" fill="#0b3b2e"/><path d="M-80 -18 L-40 -18 M40 -18 L80 -18" stroke="#0b3b2e" stroke-width="6"/><ellipse cx="-60" cy="-24" rx="40" ry="6" fill="#0b3b2e" opacity=".5"/><ellipse cx="60" cy="-24" rx="40" ry="6" fill="#0b3b2e" opacity=".5"/><circle cx="0" cy="18" r="10" fill="#34d399"/></g>')
    s.add('<path d="M820 260 L700 560 L940 560 Z" fill="#34d399" opacity=".12"/>')
    # AQI панелі
    card(s, 1060, 120, 460, 300)
    cx, cy = 1180, 290
    for k, c in enumerate(["#00e400", "#ffd500", "#ff7e00", "#ff0000", "#8f3f97", "#7e0023"]):
        a0 = math.pi + k * math.pi / 6
        a1 = a0 + math.pi / 6
        x0, y0 = cx + 90 * math.cos(a0), cy + 90 * math.sin(a0)
        x1, y1 = cx + 90 * math.cos(a1), cy + 90 * math.sin(a1)
        s.add(f'<path d="M{x0:.1f} {y0:.1f} A90 90 0 0 1 {x1:.1f} {y1:.1f}" stroke="{c}" stroke-width="22" fill="none"/>')
    a = math.pi + 2.35 * math.pi / 6
    s.add(f'<line x1="{cx}" y1="{cy}" x2="{cx + 70 * math.cos(a):.1f}" y2="{cy + 70 * math.sin(a):.1f}" stroke="#0b3b2e" stroke-width="6" stroke-linecap="round"/><circle cx="{cx}" cy="{cy}" r="10" fill="#0b3b2e"/>')
    s.add('<text x="1090" y="170" font-family="Inter, Arial" font-size="26" font-weight="800" fill="#0b3b2e">AQI мониторинг</text>')
    pts = " ".join(f"{1310 + i * 20},{340 - 60 * (0.5 + 0.5 * math.sin(i / 2)) - i * 3:.0f}" for i in range(10))
    s.add(f'<polyline points="{pts}" fill="none" stroke="#ff7e00" stroke-width="5" stroke-linejoin="round"/>')
    s.add('<text x="1310" y="390" font-family="Inter, Arial" font-size="18" fill="#44564f">PM2.5 · 24 сағ</text>')
    s.save("air-monitoring", "Ауа сапасын бақылайтын цифрлық технологиялар")


def nature_ai():
    s = Svg(61)
    sky(s, "#03261c", "#0d4d3a", "#073426")
    s.add(f'<circle cx="800" cy="500" r="520" fill="{s.rad([(0, "#34d399", .28), (1, "#34d399", 0)])}"/>')
    # орман силуэті
    rng = random.Random(4)
    for k in range(40):
        poplar(s, rng.random() * W, 1000, 180 + rng.random() * 220, "#062a1f")
    # үлкен жапырақ + микросхема тамырлары
    s.add(leaf_path(800, 900, 760, 330, 0) + f' fill="{s.lin([(0, "#6ee7b7", 1), (1, "#047857", 1)], 0, 0, 1, 1)}"/>')
    s.add('<path d="M800 900 L800 160" stroke="#d1fae5" stroke-width="8" stroke-linecap="round"/>')
    nodes = []
    for k in range(7):
        y = 820 - k * 95
        for side in (-1, 1):
            L = 210 - abs(k - 3) * 38
            x1 = 800 + side * L * .55
            y1 = y - 50
            x2 = 800 + side * L
            s.add(f'<path d="M800 {y} L{x1:.0f} {y1:.0f} L{x2:.0f} {y1:.0f}" stroke="#d1fae5" stroke-width="5" fill="none" stroke-linejoin="round"/>')
            s.add(f'<circle cx="{x2:.0f}" cy="{y1:.0f}" r="11" fill="#d1fae5"/><circle cx="{x2:.0f}" cy="{y1:.0f}" r="5" fill="#047857"/>')
            nodes.append((x2, y1))
    # айналадағы нейрожелі
    outer = [(200, 250), (320, 520), (180, 760), (1400, 250), (1290, 520), (1420, 760), (520, 140), (1080, 140)]
    for (x, y) in outer:
        near = min(nodes, key=lambda n: (n[0] - x) ** 2 + (n[1] - y) ** 2)
        s.add(f'<line x1="{x}" y1="{y}" x2="{near[0]:.0f}" y2="{near[1]:.0f}" stroke="#6ee7b7" stroke-width="2" opacity=".35" stroke-dasharray="6 8"/>')
    network(s, outer, [(0, 1), (1, 2), (3, 4), (4, 5), (0, 6), (3, 7), (6, 7)], "#a7f3d0", 9, .9)
    for k in range(60):
        s.add(f'<circle cx="{rng.random() * W:.0f}" cy="{rng.random() * 800:.0f}" r="{1 + rng.random() * 2.5:.1f}" fill="#d1fae5" opacity="{.2 + rng.random() * .6:.2f}"/>')
    s.save("nature-ai-harmony", "Табиғат пен жасанды интеллекттің үйлесімі")


def green_future():
    s = Svg(71)
    sky(s, "#5ec2f2", "#e6fbff", "#a9e4f7")
    sun(s, 260, 180, 75)
    cloud(s, 1100, 170, 1.0)
    cloud(s, 600, 120, .6, op=.7)
    # бәйтерек тәрізді мұнара (жалпы стильдегі)
    cx = 800
    s.add(f'<path d="M{cx - 18} 820 L{cx - 8} 330 L{cx + 8} 330 L{cx + 18} 820 Z" fill="#e8f1ef"/>')
    for k in range(9):
        a = -60 + k * 15
        s.add(f'<path transform="rotate({a} {cx} 330)" d="M{cx} 330 Q{cx + 6} 260 {cx} 210" stroke="#e8f1ef" stroke-width="10" fill="none" stroke-linecap="round"/>')
    s.add(f'<circle cx="{cx}" cy="250" r="58" fill="{s.rad([(0, "#fff4c2", 1), (.6, "#f6c453", 1), (1, "#d99a1e", 1)], .4, .35, .7)}"/>')
    rng = random.Random(12)
    for side in (-1, 1):
        x = cx + side * 90
        for k in range(8):
            w = rng.randint(70, 120)
            h = rng.randint(180, 380)
            bx = x if side > 0 else x - w
            building(s, bx, 840, w, h, rng.choice(["#0f766e", "#0e7490", "#115e59", "#0b3b2e"]), lit=.2, roof_green=True, rng=rng, glass=True)
            x += side * (w + rng.randint(10, 26))
    for x in range(140, 1500, 180):
        turbine(s, x, 520 + (x % 5) * 6, 150, x % 90, color="#ffffff", shade="#b7d3cc")
    s.add(f'<rect x="0" y="830" width="{W}" height="170" fill="{s.lin([(0, "#45b97c", 1), (1, "#1f7a4d", 1)])}"/>')
    s.add('<path d="M0 900 C300 860 600 940 800 900 S1300 860 1600 910 L1600 940 C1300 890 1000 960 800 930 S300 890 0 935 Z" fill="#7dd3fc" opacity=".8"/>')
    for x in range(40, W, 70):
        tree(s, x, 990 - (x % 4) * 6, 38, "#166534", "#22c55e")
    birds(s, 1180, 320, 7, "#0b3b2e")
    s.save("green-future-kz", "Қазақстанның жасыл болашағы")


def problem_smog():
    s = Svg(81)
    sky(s, "#5b5a55", "#c9b99a", "#8f8572")
    sun(s, 1250, 220, 55, core="#f2dfb2", glow="#d8c08f", glow_r=2.5)
    ridge(s, 560, 200, 9, "#6f6a5f", 21, jag=.4)
    s.add(f'<rect x="0" y="640" width="{W}" height="360" fill="#4a4740"/>')
    for k, x in enumerate([180, 420, 980, 1280]):
        h = 330 + (k % 2) * 80
        s.add(f'<path d="M{x} 760 L{x + 18} {760 - h} L{x + 58} {760 - h} L{x + 76} 760 Z" fill="#7a6f62"/>')
        s.add(f'<rect x="{x + 18}" y="{760 - h + 40}" width="40" height="14" fill="#c2410c"/><rect x="{x + 18}" y="{760 - h + 90}" width="40" height="14" fill="#c2410c"/>')
        for j in range(7):
            s.add(f'<circle cx="{x + 38 + j * 40}" cy="{760 - h - 40 - j * 38}" r="{40 + j * 20}" fill="#3d3a35" opacity="{.42 - j * .05:.2f}"/>')
    s.add('<rect x="560" y="560" width="360" height="200" fill="#5f574c"/><path d="M560 560 L640 500 L720 560 L800 500 L880 560 L920 530 L920 560" fill="#5f574c"/>')
    s.add(f'<rect x="0" y="760" width="{W}" height="240" fill="#3b3833"/>')
    for k in range(9):
        x = 60 + k * 175
        s.add(f'<rect x="{x}" y="800" width="120" height="44" rx="14" fill="#5a5f63"/><circle cx="{x + 25}" cy="846" r="13" fill="#1f2326"/><circle cx="{x + 95}" cy="846" r="13" fill="#1f2326"/>')
        s.add(f'<circle cx="{x - 12}" cy="830" r="{14 + k % 3 * 4}" fill="#6b6559" opacity=".5"/>')
    s.add(f'<rect width="{W}" height="{H}" fill="{s.lin([(0, "#a38f6e", .35), (1, "#a38f6e", .05)])}"/>')
    s.save("problem-smog", "Ауаның ластануы: өнеркәсіп пен көлік түтіні")


def climate_glacier():
    s = Svg(91)
    sky(s, "#ffcf9e", "#fff5e6", "#ffe3c2")
    sun(s, 1300, 200, 90, core="#fff1d0", glow="#ffb36b")
    ridge(s, 600, 320, 7, "#7f93a8", 23, jag=.5)
    ridge(s, 700, 170, 11, "#5e7185", 29, jag=.3)
    s.add(f'<rect x="0" y="700" width="{W}" height="300" fill="{s.lin([(0, "#c9a36b", 1), (1, "#a07a46", 1)])}"/>')
    for k in range(14):
        x = 80 + k * 110
        s.add(f'<path d="M{x} {760 + (k % 3) * 60} l40 25 l-25 30 l50 20" stroke="#7a5a2e" stroke-width="3" fill="none"/>')
    # термометр
    s.add('<rect x="1340" y="420" width="70" height="420" rx="35" fill="#ffffff"/><circle cx="1375" cy="840" r="60" fill="#ffffff"/><circle cx="1375" cy="840" r="44" fill="#dc2626"/><rect x="1357" y="520" width="36" height="320" rx="18" fill="#dc2626"/>')
    for k in range(8):
        s.add(f'<rect x="1415" y="{450 + k * 45}" width="28" height="5" fill="#94a3b8"/>')
    # температура графигі
    card(s, 120, 120, 520, 280)
    s.add('<text x="150" y="170" font-family="Inter, Arial" font-size="24" font-weight="800" fill="#0b3b2e">Орташа температура ауытқуы</text>')
    pts = []
    for i in range(30):
        x = 160 + i * 15
        y = 360 - (i ** 1.7) * .55 - (8 if i % 4 == 0 else 0)
        pts.append(f"{x},{y:.0f}")
    s.add(f'<polyline points="{" ".join(pts)}" fill="none" stroke="#dc2626" stroke-width="5" stroke-linejoin="round"/>')
    s.add('<line x1="160" y1="360" x2="610" y2="360" stroke="#94a3b8" stroke-width="2"/>')
    s.add('<text x="150" y="388" font-family="Inter, Arial" font-size="16" fill="#64748b">схемалық</text>')
    s.save("climate-change", "Климаттың өзгеруі: мұздықтардың қысқаруы")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for fn in (hero, eco_city, solar_wind_kz, smart_recycling, air_monitoring, nature_ai, green_future, problem_smog, climate_glacier):
        fn()
