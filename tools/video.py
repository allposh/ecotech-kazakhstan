"""
EcoTech Kazakhstan — «Экология және цифрлық технологиялар: Қазақстанның жасыл болашағы»
қазақ тіліндегі анимациялық бейнероликтің генераторы (≈ 1,5 минут, 1280×720, 25 кадр/с).
Сценарийді, кадрлар анимациясын (Ken Burns, мәтін, диаграммалар, бөлшектер) және
дыбыс жолын Claude (Anthropic) AI моделі Python (Pillow + NumPy) және FFmpeg арқылы құрастырды.
Іске қосу:  python3 tools/video.py
"""
import math
import subprocess
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
AI = ROOT / "assets" / "img" / "ai"
OUTV = ROOT / "assets" / "video" / "ecotech-film.mp4"
POSTER = ROOT / "assets" / "video" / "ecotech-film-poster.jpg"
VTT = ROOT / "assets" / "video" / "ecotech-film.kk.vtt"
MUSIC = ROOT / "assets" / "audio" / "eco-ambient.mp3"
W, H, FPS = 1280, 720, 25
FD = "/usr/share/fonts/opentype/inter/"
F = {
    "h1": ImageFont.truetype(FD + "InterDisplay-Bold.otf", 64),
    "h2": ImageFont.truetype(FD + "InterDisplay-Bold.otf", 46),
    "b": ImageFont.truetype(FD + "Inter-SemiBold.otf", 28),
    "s": ImageFont.truetype(FD + "Inter-SemiBold.otf", 22),
    "xs": ImageFont.truetype(FD + "Inter-SemiBold.otf", 18),
    "big": ImageFont.truetype(FD + "InterDisplay-Bold.otf", 120),
}
GREEN = (16, 185, 129)
MINT = (167, 243, 208)

SCENES = [
    dict(key="intro", dur=8, bg=None, kicker="EcoTech Kazakhstan", title="Экология және цифрлық технологиялар",
         lines=["Қазақстанның жасыл болашағы"], sub="Таза болашақ — ақылды технологиялардан басталады."),
    dict(key="problems", dur=12, bg="problem-smog", kicker="1 · Экологиялық мәселелер", title="Табиғатқа түсетін салмақ",
         lines=["Электрдің 62%-ы көмірден өндіріледі (Ember, 2025)", "Тұрмыстық қалдықтардың тек 25,8%-ы өңделеді (2024)", "Арал теңізі мен Балқаш — су тапшылығының белгісі"],
         sub="Қазақстан экологиясының негізгі мәселелері: көмірге тәуелді энергетика, қалдықтар және су тапшылығы."),
    dict(key="air", dur=13, bg="air-monitoring", kicker="2 · Ауаның ластануы", title="PM2.5 — көзге көрінбейтін қауіп",
         lines=["Ұсақ бөлшектер өкпеге еніп, қанға өтеді", "ДДҰ тәуліктік нұсқаулығы: 15 мкг/м³", "Қыста Алматы, Астана, Қарағандыда смог жиі"],
         sub="Қыс мезгілінде жылыту маусымы мен ауа тоқырауы ұсақ бөлшектердің концентрациясын арттырады."),
    dict(key="climate", dur=12, bg="climate-change", kicker="3 · Климаттың өзгеруі", title="Жер қызып барады",
         lines=["Тау мұздықтары қысқаруда", "Құрғақшылық пен аптап ыстық жиілеуде", "Мақсат: 2060 жылға қарай көміртек бейтараптығы"],
         sub="Парниктік газдар жылуды ұстап қалады. Қазақстан 2060 жылға қарай көміртек бейтараптығына жетуді көздейді."),
    dict(key="energy", dur=14, bg="kz-solar-wind", kicker="4 · Жасыл энергетика", title="Күн мен жел — даланың байлығы",
         lines=[], sub="Жаңартылатын энергияның үлесі он жылда 0,6%-дан 7%-ға өсті. 2030 жылғы мақсат — 15%."),
    dict(key="digital", dur=13, bg="eco-city-future", kicker="5 · Цифрлық шешімдер", title="Деректер табиғатты қорғайды",
         lines=["IoT датчиктері ауаны үздіксіз өлшейді", "Ашық API деректі әр азаматқа жеткізеді", "Smart City энергия мен отынды үнемдейді", "Қалдықтарды сұрыптауда компьютерлік көру"],
         sub="Датчиктер, ашық API және ақылды қала жүйелері экологиялық шешімдерді жылдам әрі дәл етеді."),
    dict(key="ai", dur=13, bg="nature-ai-harmony", kicker="6 · Жасанды интеллект", title="AI — табиғаттың цифрлық көмекшісі",
         lines=["Ластануды алдын ала болжау", "Ғарыштық мониторинг: 2025 ж. 3828 заңсыз қоқыс орны анықталды", "EcoTech Kazakhstan-дағы AI-агент пен EcoBot"],
         sub="Жасанды интеллект деректерді талдап, болжам жасайды және бұзушылықтарды ерте анықтайды."),
    dict(key="outro", dur=12, bg="green-future-kz", kicker="Қорытынды", title="Таза болашақ — ақылды технологиялардан басталады",
         lines=["Авторлар: Югай Алан, Дартай Мирас", "«Нархоз университеті» · АКТ · 2026"],
         sub="Әр адамның кішкентай қадамы мен цифрлық технологиялар бірге Қазақстанның жасыл болашағын жасайды."),
]
XF = 0.8  # көшу ұзақтығы, с


def load_bg(name):
    if name is None:
        return None
    png = Path(f"/tmp/video-{name}.png")
    if not png.exists():
        subprocess.run(["rsvg-convert", "-w", "1920", str(AI / f"{name}.svg"), "-o", str(png)], check=True)
    return Image.open(png).convert("RGB")


BGS = {s["key"]: load_bg(s["bg"]) for s in SCENES}


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def ken_burns(img, p, k):
    iw, ih = img.size
    z0, z1 = (1.0, 1.12) if k % 2 == 0 else (1.12, 1.0)
    z = z0 + (z1 - z0) * p
    cw, ch = iw / z, iw / z * H / W
    ch = min(ch, ih / z * 1.0) if ch > ih else ch
    x = (iw - cw) * (0.3 + 0.4 * p if k % 2 == 0 else 0.7 - 0.4 * p)
    y = (ih - ch) * 0.5
    return img.crop((int(x), int(y), int(x + cw), int(y + ch))).resize((W, H), Image.BILINEAR)


def gradient_overlay():
    ov = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(ov)
    for x in range(W):
        a = int(215 * max(0, 1 - x / (W * 0.72)) ** 1.2)
        d.line([(x, 0), (x, H)], fill=(4, 30, 22, a))
    for y in range(H - 150, H):
        a = int(170 * (y - (H - 150)) / 150)
        d.line([(0, y), (W, y)], fill=(2, 18, 13, a))
    return ov


OVER = gradient_overlay()


def intro_bg():
    base = Image.new("RGBA", (W, H), (6, 40, 30, 255))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([W * .74 - 260, H * .45 - 260, W * .74 + 260, H * .45 + 260], fill=(16, 185, 129, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    base.alpha_composite(glow)
    return base


INTRO_BG = intro_bg()


def text_alpha(d, xy, txt, font, color, alpha):
    d.text(xy, txt, font=font, fill=color + (int(255 * alpha),))


def wrap(txt, font, width):
    words, lines, cur = txt.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if font.getlength(t) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


RNG = random.Random(7)
PARTS = [(RNG.random() * W, RNG.random() * H, 2 + RNG.random() * 5, 10 + RNG.random() * 30) for _ in range(140)]


def scene_frame(si, t):
    s = SCENES[si]
    p = t / s["dur"]
    if s["bg"]:
        frame = ken_burns(BGS[s["key"]], p, si).convert("RGBA")
        frame.alpha_composite(OVER)
    else:
        frame = INTRO_BG.copy()
        g = ImageDraw.Draw(frame, "RGBA")
        for k in range(5):
            r = 120 + k * 70 + 25 * math.sin(t * 1.2 + k)
            g.ellipse([W * .74 - r, H * .45 - r, W * .74 + r, H * .45 + r], outline=(110, 231, 183, 70 - k * 10), width=2)
    d = ImageDraw.Draw(frame, "RGBA")

    # сахнаға тән анимациялар
    if s["key"] == "air":
        for (x, y, r, sp) in PARTS:
            yy = (y - sp * t * 3) % H
            xx = (x + 20 * math.sin(t + y)) % W
            d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=(90, 75, 55, 110))
        aqi = int(165 * ease((t - 2) / 7))
        col = (0, 228, 0) if aqi <= 50 else (255, 213, 0) if aqi <= 100 else (255, 126, 0) if aqi <= 150 else (255, 0, 0)
        d.rounded_rectangle([W - 330, 400, W - 60, 580], 24, fill=(255, 255, 255, 235))
        d.text((W - 305, 418), "AQI", font=F["s"], fill=(68, 86, 79))
        d.text((W - 305, 442), str(aqi), font=F["big"], fill=col + (255,))
        d.rounded_rectangle([W - 305, 558, W - 85, 568], 5, fill=(220, 230, 225))
        d.rounded_rectangle([W - 305, 558, W - 305 + 220 * min(1, aqi / 300), 568], 5, fill=col)
    if s["key"] == "energy":
        data = [("2015", 0.6), ("2022", 4.5), ("2023", 5.9), ("2024", 6.2), ("2025", 7.0)]
        x0, y0, bw, gap, hmax = 70, 600, 90, 40, 300
        d.rounded_rectangle([40, 230, 760, 660], 26, fill=(4, 30, 22, 170))
        d.text((70, 250), "ЖЭК үлесі, % (ірі ГЭС-сіз)", font=F["s"], fill=MINT + (255,))
        ty = y0 - hmax * 15 / 15
        d.line([(60, y0 - hmax * 15 / 16), (740, y0 - hmax * 15 / 16)], fill=(245, 158, 11, 230), width=3)
        d.text((560, y0 - hmax * 15 / 16 - 30), "2030 мақсаты: 15%", font=F["xs"], fill=(252, 211, 77, 255))
        for i, (lab, v) in enumerate(data):
            g = ease((t - 1 - i * 0.6) / 1.6)
            h = hmax * v / 16 * g
            x = x0 + i * (bw + gap)
            d.rounded_rectangle([x, y0 - h, x + bw, y0], 10, fill=GREEN + (255,))
            if g > 0.05:
                d.text((x + 10, y0 - h - 34), f"{v:.1f}".replace(".", ","), font=F["s"], fill=(255, 255, 255, int(255 * g)))
            d.text((x + 18, y0 + 10), lab, font=F["xs"], fill=(220, 240, 232, 255))
    if s["key"] == "ai":
        nodes = [(860, 160), (1010, 240), (1150, 170), (930, 360), (1100, 400), (1210, 300)]
        edges = [(0, 1), (1, 2), (1, 3), (3, 4), (4, 5), (2, 5), (1, 4)]
        for k, (a, b) in enumerate(edges):
            (x1, y1), (x2, y2) = nodes[a], nodes[b]
            d.line([(x1, y1), (x2, y2)], fill=MINT + (110,), width=2)
            q = (t * 0.6 + k * 0.17) % 1
            px, py = x1 + (x2 - x1) * q, y1 + (y2 - y1) * q
            d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(255, 255, 255, 230))
        for (x, y) in nodes:
            r = 10 + 3 * math.sin(t * 3 + x)
            d.ellipse([x - r, y - r, x + r, y + r], fill=MINT + (240,))

    # мәтін
    a_k = ease((t - 0.3) / 0.8)
    a_t = ease((t - 0.6) / 0.9)
    left = 70
    top = 130 if s["key"] not in ("intro", "outro") else 210
    if s["key"] == "energy":
        top = 70
    if s["key"] == "climate":
        top = 300
    if s["key"] == "outro":
        top = 150
    d.rounded_rectangle([left, top, left + F["s"].getlength(s["kicker"]) + 36, top + 42], 21, fill=(16, 185, 129, int(200 * a_k)))
    text_alpha(d, (left + 18, top + 7), s["kicker"], F["s"], (255, 255, 255), a_k)
    tf = F["h1"] if s["key"] == "intro" else F["h2"]
    y = top + 62 + int(20 * (1 - a_t))
    for line in wrap(s["title"], tf, 760):
        text_alpha(d, (left, y), line, tf, (255, 255, 255), a_t)
        y += tf.size + 10
    y += 14
    for i, line in enumerate(s["lines"]):
        a = ease((t - 1.6 - i * 1.1) / 0.8)
        if a <= 0:
            continue
        fnt = F["b"] if s["key"] in ("intro",) else F["s"]
        if s["key"] != "intro":
            d.ellipse([left, y + 9, left + 12, y + 21], fill=GREEN + (int(255 * a),))
        text_alpha(d, (left + (0 if s["key"] == "intro" else 26) + int(16 * (1 - a)), y), line, fnt, (230, 248, 240), a)
        y += fnt.size + 18

    # субтитр
    a_s = ease((t - 1.0) / 0.8) * ease((s["dur"] - t) / 0.6)
    sub_lines = wrap(s["sub"], F["xs"], W - 260)
    sy = H - 40 - len(sub_lines) * 26
    for ln in sub_lines:
        tw = F["xs"].getlength(ln)
        d.rounded_rectangle([(W - tw) / 2 - 12, sy - 4, (W + tw) / 2 + 12, sy + 24], 6, fill=(0, 0, 0, int(150 * a_s)))
        text_alpha(d, ((W - tw) / 2, sy), ln, F["xs"], (255, 255, 255), a_s)
        sy += 28
    return frame.convert("RGB")


def main():
    total = sum(s["dur"] for s in SCENES)
    starts = []
    acc = 0
    for s in SCENES:
        starts.append(acc)
        acc += s["dur"]
    nframes = int(total * FPS)
    tmp = Path("/tmp/ecotech-film-silent.mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", str(tmp)], stdin=subprocess.PIPE)
    logo = Image.open("/tmp/prev/logo.png").convert("RGBA").resize((54, 54))
    for f in range(nframes):
        T = f / FPS
        si = max(i for i, st in enumerate(starts) if st <= T)
        t = T - starts[si]
        img = scene_frame(si, t)
        if si + 1 < len(SCENES) and t > SCENES[si]["dur"] - XF:
            nxt = scene_frame(si + 1, 0)
            img = Image.blend(img, nxt, ease((t - (SCENES[si]["dur"] - XF)) / XF))
        if si == 0:
            img.paste(logo, (70, 130), logo)
        # прогресс сызығы
        d = ImageDraw.Draw(img)
        d.rectangle([0, H - 4, int(W * T / total), H], fill=GREEN)
        if f == int(9.5 * FPS):
            img.save(POSTER, quality=88)
        ff.stdin.write(img.tobytes())
        if f % 250 == 0:
            print(f"  кадр {f}/{nframes}")
    ff.stdin.close()
    ff.wait()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-i", str(MUSIC), "-filter_complex",
                    f"[1:a]atrim=0:{total},afade=t=in:st=0:d=2,afade=t=out:st={total - 4}:d=4,volume=0.9[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", str(OUTV)], check=True)
    # WebVTT субтитрлері
    def ts(x):
        return f"{int(x // 3600):02d}:{int(x % 3600 // 60):02d}:{x % 60:06.3f}"
    cues = ["WEBVTT", ""]
    for i, s in enumerate(SCENES):
        cues += [str(i + 1), f"{ts(starts[i] + 1)} --> {ts(starts[i] + s['dur'] - 0.4)}", s["sub"], ""]
    VTT.write_text("\n".join(cues), encoding="utf-8")
    print("✓", OUTV, f"{total} s")


if __name__ == "__main__":
    main()
