"""
EcoTech Kazakhstan — фондық музыканың алгоритмдік генераторы.
Композицияны Claude (Anthropic) AI моделі Python/NumPy кодымен құрастырды:
аккордтар тізбегі, пад-синтезатор, Карплус–Стронг әдісімен шертпелі арпеджио,
«дала желі» шуы және реверберация. Үлгілер (samples) пайдаланылмаған.
Іске қосу:  python3 tools/music.py  →  assets/audio/eco-ambient.wav (кейін ffmpeg арқылы mp3)
"""
import numpy as np
from scipy.signal import fftconvolve, butter, lfilter
from pathlib import Path
import wave

SR = 44100
BPM = 72
BEAT = 60 / BPM
BAR = BEAT * 4
rng = np.random.default_rng(2026)

def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)

# A-minor ambient: Am9 – Fmaj7 – C(add9) – G6 ; соңында Am
PROG = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 69], [48, 55, 60, 62, 64], [55, 59, 62, 64, 67]]
BARS = 36                       # 36 тақт × 3,33 с ≈ 120 с
TOTAL = BARS * BAR + 6
N = int(TOTAL * SR)
L = np.zeros(N)
R = np.zeros(N)

def env_adsr(n, a, r):
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na) ** 2
    e[-nr:] *= np.linspace(1, 0, nr) ** 1.5
    return e

def pad(freq, dur, amp):
    t = np.arange(int(dur * SR)) / SR
    sig = np.zeros_like(t)
    for det in (-0.12, 0.0, 0.11):          # детюн — «кең» дыбыс
        f = freq * 2 ** (det / 12)
        sig += np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t)
    lfo = 1 + 0.15 * np.sin(2 * np.pi * 0.18 * t)
    return sig * lfo * env_adsr(len(t), dur * 0.35, dur * 0.4) * amp / 3

def pluck(freq, dur, amp):
    n = int(dur * SR)
    p = int(SR / freq)
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.5 * (buf[i % p] + buf[(i + 1) % p]) * 0.996
    return out * amp * np.linspace(1, 0, n) ** 2

def place(sig, start, pan=0.0):
    s = int(start * SR)
    e = min(N, s + len(sig))
    seg = sig[: e - s]
    L[s:e] += seg * np.sqrt(0.5 * (1 - pan))
    R[s:e] += seg * np.sqrt(0.5 * (1 + pan))

# 1) Пад аккордтары (әр аккорд 2 тақт)
for b in range(0, BARS, 2):
    chord = PROG[(b // 2) % 4] if b < BARS - 2 else [57, 60, 64, 69, 71]
    for k, note in enumerate(chord):
        place(pad(midi(note), BAR * 2 + 1.5, 0.11), b * BAR, pan=(k - 2) * 0.25)
    place(pad(midi(chord[0] - 12), BAR * 2 + 1.5, 0.12), b * BAR)   # бас

# 2) Пентатоникалық арпеджио — 5-тақттан бастап, соңғы 3 тақтта тоқтайды
PENTA = [69, 72, 74, 76, 79, 81, 84]
pattern = [0, 2, 4, 3, 5, 4, 2, 1]
for b in range(4, BARS - 3):
    for i in range(8):
        if rng.random() < 0.82:
            note = PENTA[(pattern[i] + (b // 2) % 3) % len(PENTA)]
            place(pluck(midi(note), 1.6, 0.16), b * BAR + i * BEAT / 2 + rng.normal(0, 0.008), pan=rng.uniform(-0.6, 0.6))

# 3) Қоңырау тәрізді жоғары нота (әр 4 тақт)
for b in range(8, BARS - 4, 4):
    t = np.arange(int(4 * SR)) / SR
    bell = (np.sin(2 * np.pi * midi(88) * t) + 0.4 * np.sin(2 * np.pi * midi(88) * 2.76 * t)) * np.exp(-t * 1.3) * 0.05
    place(bell, b * BAR + BEAT, pan=0.4)

# 4) Дала желі — сүзгіленген шу, баяу толқынмен
b_lp, a_lp = butter(2, 700 / (SR / 2), btype="low")
noise = lfilter(b_lp, a_lp, rng.normal(0, 1, N))
tt = np.arange(N) / SR
wind = noise * (0.5 + 0.5 * np.sin(2 * np.pi * tt / 11)) * 0.03
L += wind
R += np.roll(wind, 900)

# 5) Реверберация (экспоненциал өшетін шу импульсі)
ir_len = int(3.2 * SR)
ir = rng.normal(0, 1, ir_len) * np.exp(-np.arange(ir_len) / SR * 2.2)
ir /= np.abs(ir).sum() / 6
wetL = fftconvolve(L, ir)[:N]
wetR = fftconvolve(R, np.roll(ir, 333))[:N]
outL = 0.72 * L + 0.28 * wetL
outR = 0.72 * R + 0.28 * wetR

# Жалпы fade-in/out және қалыпқа келтіру
fade = np.ones(N)
fade[: 3 * SR] = np.linspace(0, 1, 3 * SR)
fade[-6 * SR:] = np.linspace(1, 0, 6 * SR)
st = np.stack([outL * fade, outR * fade], axis=1)
st = st / np.max(np.abs(st)) * 0.85
pcm = (st * 32767).astype(np.int16)

out = Path(__file__).resolve().parent.parent / "assets" / "audio" / "eco-ambient.wav"
with wave.open(str(out), "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("✓", out, f"{TOTAL:.1f} s")
