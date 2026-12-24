"""Cuts the filmed shots into the trailer.
  python assets/trailer/edit.py stills 1.5 9.2   some moments to artifacts/trailer/still-*.jpg
  python assets/trailer/edit.py                  the film: docs/trailer.mp4 and the moving picture for the README
"""
import math, os, subprocess, sys
from functools import lru_cache
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

FPS, W, H, BEAT, FADE = 60, 1920, 1080, 0.6, 0.2
WORK, FONTS = "artifacts/trailer", "node_modules/@fontsource"
TEXT, MUTED, DARK = (242, 235, 221), (190, 186, 170), (22, 27, 24)
# Shot, length in beats, on a page, captions (from, to, text) in seconds of the shot.
CUTS = [
    ("flight", 7, False, [(0.35, 9, "What makes a strategy\nwin at Carcassonne?")]),
    ("growth", 7, False, [(0.2, 9, "Watch a whole game unfold")]),
    ("replay", 6, True, [(0.0, 9, "Replay any game, turn by turn")]),
    ("play", 8, True, [(0.0, 9, "Take a seat against the computer")]),
    ("photo", 10, False, [(0.15, 2.45, "Photograph a real board"), (3.95, 9, "Get it back in 3D")]),
    ("check", 8, True, [(0.0, 2.35, "Compare each tile with your photo"), (2.4, 9, "Fix what was read wrong")]),
    ("forecast", 4, True, [(0.0, 9, "See who is likely to win")]),
    ("results", 6, False, []),
    ("finale", 8, False, []),
]
# How the page moves inside its window: second, middle x, middle y (of 1280 x 720), enlargement.
MOVES = {
    "replay": [(0, 640, 360, 1), (4.1, 640, 360, 1)],
    "play": [(0, 640, 360, 1), (5, 640, 360, 1)],
    "check": [(0.5, 640, 360, 1), (1.35, 952, 256, 1.95), (3.3, 952, 256, 1.95), (4.1, 709, 399, 1.12)],
    "forecast": [(0, 709, 399, 1.12), (1.8, 806, 339, 1.35)],
}
STARTS = [sum(c[1] for c in CUTS[:i]) * BEAT for i in range(len(CUTS))]
TOTAL = sum(c[1] for c in CUTS) * BEAT
BOX = (195, 172, 1530, 861)  # The window: left, top, width, height.


def ease(t, a, b):
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


@lru_cache(None)
def font(size, name="alegreya/files/alegreya-latin-500-normal"):
    return ImageFont.truetype(f"{FONTS}/{name}.woff", size)


SANS, BOLD = (f"alegreya-sans/files/alegreya-sans-latin-{n}-normal" for n in (400, 700))


def words(image, xy, text, face, color, show, anchor="ls", spacing=1.08, shadow=True):
    """Text that fades in while rising a little."""
    if show <= 0: return image
    layer = Image.new("RGBA", image.size, (*color, 0)); pen = ImageDraw.Draw(layer); x, y = xy; lines = text.split("\n")
    for i, line in enumerate(lines): pen.text((x, y - (len(lines) - 1 - i) * face.size * spacing + 14 * (1 - show)), line, (*color, round(255 * show)), face, anchor)
    if shadow:
        dark = Image.new("RGBA", image.size, (0, 0, 0, 0)); dark.putalpha(layer.getchannel("A").filter(ImageFilter.GaussianBlur(9)).point(lambda v: min(255, int(v * 0.8)))); image = Image.alpha_composite(image, dark)
    return Image.alpha_composite(image, layer)


@lru_cache(None)
def lens_shade():
    y, x = np.mgrid[0:H, 0:W]; r = np.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)); return (1 - 0.3 * np.clip(r - 0.55, 0, 1) ** 1.6)[..., None].astype("float32")


@lru_cache(None)
def floor_shade():
    """Darker toward the lower left, where the captions stand."""
    y, x = np.mgrid[0:H, 0:W]; return (np.clip((y - H * 0.58) / (H * 0.42), 0, 1) ** 1.3 * np.clip(1.25 - x / W, 0, 1))[..., None].astype("float32")


def graded(image, caption):
    a = np.asarray(ImageEnhance.Color(image).enhance(1.16), dtype="float32") / 255
    a = a + 0.32 * (a * a * (3 - 2 * a) - a); a = a * np.array([1.015, 1, 0.965], "float32")
    return Image.fromarray((np.clip(a * lens_shade() * (1 - 0.72 * caption * floor_shade()), 0, 1) * 255 + 0.5).astype("uint8"))


@lru_cache(None)
def backdrop():
    im = Image.open(f"{WORK}/finale/0200.jpg").convert("RGB").resize((W, H)).filter(ImageFilter.GaussianBlur(38))
    return Image.blend(im, Image.new("RGB", (W, H), DARK), 0.72)


@lru_cache(None)
def window():
    x, y, w, h = BOX; mask = Image.new("L", (w * 2, h * 2)); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 2 * w - 1, 2 * h - 1), 32, 255); mask = mask.resize((w, h), Image.LANCZOS)
    shade = Image.new("L", (W, H)); shade.paste(mask.point(lambda v: v * 6 // 10), (x, y + 18)); base = backdrop().copy(); base.paste((0, 0, 0), (0, 0), shade.filter(ImageFilter.GaussianBlur(34)))
    return base, mask


def picture(name, t):
    folder = f"{WORK}/{name}"; n = len(os.listdir(folder)); return Image.open(f"{folder}/{min(n - 1, max(0, round(t * FPS))):04d}.jpg").convert("RGB")


def scene(index, t):
    name, _, page, captions = CUTS[index]
    show = [ease(t, a, a + 0.4) * (1 - ease(t, b - 0.25, b)) if a else 1 - ease(t, b - 0.25, b) for a, b, _ in captions]
    if page:
        keys = MOVES[name]; k = next((i for i in range(len(keys) - 1) if t < keys[i + 1][0]), len(keys) - 2); p, q = keys[k], keys[k + 1]; e = ease(t, p[0], q[0]); cx, cy, z = (p[i] + (q[i] - p[i]) * e for i in (1, 2, 3))
        w, h = 1280 / z, 720 / z; left, top = min(max(cx - w / 2, 0), 1280 - w), min(max(cy - h / 2, 0), 720 - h)
        shown = picture(name, t); s = shown.width / 1280; base, mask = window(); im = base.copy(); im.paste(shown.resize(BOX[2:], Image.LANCZOS, (s * left, s * top, min(shown.width, s * (left + w)), min(shown.height, s * (top + h)))), BOX[:2], mask); im = im.convert("RGBA")
        for (_, _, text), s in zip(captions, show): im = words(im, (BOX[0] + 4, 124), text, font(74), TEXT, s)
        return im.convert("RGB")
    im = picture(name, t)
    if name == "results": return im
    if name == "finale":
        s = ease(t, 0.5, 1.5); im = graded(im, 0); im = Image.blend(im, Image.new("RGB", im.size, DARK), 0.5 * s).convert("RGBA")
        im = words(im, (W / 2, 470), "Carcassonne Research Lab", font(142), TEXT, s, "ms")
        im = words(im, (W / 2, 566), "Watch, play and analyze games in your browser", font(50, SANS), TEXT, ease(t, 0.9, 1.9), "ms")
        im = words(im, (W / 2, 690), "quentin-drucker.github.io/carcassonne-research-lab", font(46, BOLD), (247, 189, 18), ease(t, 1.3, 2.3), "ms")
        im = words(im, (W / 2, 1010), "Independent, unofficial research project", font(30, SANS), MUTED, ease(t, 1.3, 2.3), "ms")
        return im.convert("RGB")
    if name == "photo": s = ease(t, 2.5, 3.9); im = Image.blend(im, graded(im, 0), s) if 0 < s < 1 else graded(im, 0) if s else im
    dim = max(show); lines = floor_shade() * 0.72 * dim
    if name == "photo": im = Image.fromarray((np.asarray(im, "float32") * (1 - lines) + 0.5).astype("uint8"))
    else: im = graded(im, dim)
    im = im.convert("RGBA")
    for (_, _, text), s in zip(captions, show): im = words(im, (110, H - 96), text, font(112 if name == "flight" else 92), TEXT, s, spacing=1.02)
    return im.convert("RGB")


def frame(t):
    i = max(j for j, s in enumerate(STARTS) if s <= t + 1e-6); im = scene(i, t - STARTS[i]); into = t - STARTS[i]
    if i and into < FADE: im = Image.blend(scene(i - 1, t - STARTS[i - 1]), im, ease(into, 0, FADE))  # The shot before runs on underneath.
    black = 1 - ease(t, 0, 0.5) + ease(t, TOTAL - 0.6, TOTAL - 0.05)
    return Image.blend(im, Image.new("RGB", (W, H)), min(1, black)) if black > 0 else im


def save(n): frame(n / FPS).save(f"{WORK}/cut/{n:04d}.jpg", quality=97, subsampling=0)


# ---- Sound: plucked strings, a soft low string, a hand drum, and wood where tiles land. All made here. ----
RATE = 48000


def pluck(freq, length, bright=0.5, seed=0):
    """A plucked string (Karplus and Strong). Its own pitch is RATE / (size + 0.5), so it is stretched to the exact one."""
    n, size = int(length * RATE), round(RATE / freq - 0.5); rng = np.random.default_rng(seed); loop = rng.uniform(-1, 1, size)
    for _ in range(int(6 - 5 * bright)): loop = (loop + np.roll(loop, 1)) / 2
    loop -= loop.mean(); loop -= np.roll(loop, int(0.18 * size)) * 0.6; loop /= np.abs(loop).max()
    keep = 10 ** (-3 / (freq * (2.6 if freq > 200 else 3.4))); rounds = [loop]; before = loop[-1]
    for _ in range(int(n * 1.03) // size + 2):
        now = rounds[-1]; rounds.append(keep * 0.5 * (now + np.concatenate(([before], now[:-1])))); before = now[-1]
    string = np.concatenate(rounds); t = np.arange(n) / RATE
    return np.interp(np.arange(n) * freq * (size + 0.5) / RATE, np.arange(string.size), string) * np.minimum(1, t / 0.002) * np.minimum(1, (length - t) / 0.08)


def tock(pitch, seed):
    t = np.arange(int(0.16 * RATE)) / RATE; rng = np.random.default_rng(seed)
    return (np.sin(2 * np.pi * pitch * t) * np.exp(-t * 48) + 0.5 * np.sin(2 * np.pi * pitch * 2.71 * t) * np.exp(-t * 90) + 0.35 * rng.normal(size=t.size) * np.exp(-t * 320)) * np.minimum(1, t / 0.0008)


def drum(seed, low=78):
    t = np.arange(int(0.5 * RATE)) / RATE; return np.sin(2 * np.pi * (low * t + 1.6 * (1 - np.exp(-t * 26)))) * np.exp(-t * 9) + 0.05 * np.random.default_rng(seed).normal(size=t.size) * np.exp(-t * 60)


def landings():
    """When the tiles of the growing board touch the table, by the rule in stage.ts."""
    out, last, done = [], -1, 71
    for i in range(1, 4000):
        t = i / 800; turns = done * min(1, max(0, (t + 0.15) / 4.2)) ** 1.75
        if int(turns) != last and int(turns) > 0 and t < 4.2: out.append(t); last = int(turns)
    return out


def sound():
    n = int(TOTAL * RATE) + RATE; dry = np.zeros((n, 2)); send = np.zeros(n)
    def put(at, wave, gain, pan=0.0, wet=0.35):
        a = int(at * RATE); wave = wave[: max(0, n - a)] * gain; dry[a:a + wave.size, 0] += wave * math.cos((pan + 1) * math.pi / 4); dry[a:a + wave.size, 1] += wave * math.sin((pan + 1) * math.pi / 4); send[a:a + wave.size] += wave * wet
    note = lambda m: 440 * 2 ** ((m - 69) / 12)
    D, C, A, F, B, G = (50, 57, 62, 65, 69), (48, 55, 60, 64, 67), (45, 57, 60, 64, 69), (41, 53, 60, 65, 69), (46, 53, 62, 65, 70), (43, 55, 59, 62, 67)
    bars = [D, C, D, A, F, C, G, D, B, F, C, D, F, C, D, (38, 50, 57, 62, 66)]
    tune = {4: 74, 5: 76, 6: 77, 7: 76, 8: 74, 10: 72, 11: 69, 12: 72, 14: 74, 16: 77, 17: 79, 18: 81, 20: 79, 21: 77, 22: 76, 24: 74, 26: 71, 28: 74, 30: 69, 32: 77, 33: 74, 34: 70, 36: 72, 38: 77, 40: 76, 41: 77, 42: 79, 44: 77, 45: 76, 46: 74, 48: 81, 50: 77, 51: 79, 52: 76, 54: 72, 56: 74, 58: 69, 59: 72}
    seed = 1
    for b, chord in enumerate(bars):
        start = b * 4 * BEAT; put(start, pluck(note(chord[0]), 3.2, 0.35, seed), 0.5, 0, 0.3)
        if b == 15:
            for i, m in enumerate(chord[1:]): put(start + 0.045 * i, pluck(note(m), 3.4, 0.5, 90 + i), 0.36, -0.3 + 0.2 * i, 0.5)
            put(start + 0.2, pluck(note(74), 3.2, 0.6, 99), 0.3, 0.2, 0.6); continue
        for i, k in enumerate((1, 2, 3, 4, 3, 2, 3, 2)):
            seed += 1; swing = 0.012 * math.sin(seed * 2.1); put(start + i * BEAT / 2 + max(0, swing) + (0.004 if i else 0), pluck(note(chord[k]), 2.0, 0.42, seed), (0.24 if i % 4 else 0.3) * (0.75 if b == 0 else 1), -0.35 + 0.1 * k, 0.35)
        if 2 <= b < 14:
            for beat, gain in ((0, 0.42), (1.5, 0.2), (2, 0.32), (3.5, 0.18)): put(start + beat * BEAT, drum(int(b * 8 + beat * 2), 82 if beat in (0, 2) else 104), gain * 0.8, 0.1, 0.12)
    for beat, m in tune.items(): put(beat * BEAT, pluck(note(m), 2.2, 0.75, 200 + beat), 0.3, 0.25, 0.5)
    growth = STARTS[1]; times = landings()
    for i, t in enumerate(times): put(growth + t, tock(620 + 90 * math.sin(i * 5.3), i), 0.34 * min(1, (4 / max(4, i / 2.2))) , 0.6 * math.sin(i * 1.7), 0.18)
    clicks = {"replay": (0.6, 1.3, 1.8, 2.4, 2.8, 3.3), "play": (0.6, 3.3, 4.55), "check": (0.6, 2.3, 3.2)}
    for name, ts in clicks.items():
        for i, t in enumerate(ts): put(STARTS[[c[0] for c in CUTS].index(name)] + t, tock(700 + 60 * i, 400 + i), 0.2, 0.2, 0.15)
    for i in range(22): put(STARTS[4] + 0.9 + 1.4 * i / 22 + 0.15, tock(1150 + 22 * i, 500 + i), 0.075, -0.6 + 1.2 * i / 22, 0.3)
    rng = np.random.default_rng(7); size = int(1.7 * RATE); fall = np.exp(-np.arange(size) / RATE * 4.2); fall[: int(0.012 * RATE)] = 0; wet = np.zeros((n, 2)); total = 2 ** math.ceil(math.log2(n + size))
    for c in (0, 1):
        room = rng.normal(size=size) * fall; room = np.convolve(room, np.ones(9) / 9, "same"); wet[:, c] = np.fft.irfft(np.fft.rfft(send, total) * np.fft.rfft(room, total), total)[:n]
    wet *= 0.32 * np.sqrt((dry ** 2).mean()) / np.sqrt((wet ** 2).mean()); mix = (dry + wet)[: int(TOTAL * RATE)]
    spectrum = np.fft.rfft(mix, axis=0); f = np.fft.rfftfreq(len(mix), 1 / RATE)[:, None]; mix = np.fft.irfft(spectrum * (f > 32) / np.sqrt(1 + (f / 9500) ** 4), len(mix), axis=0)
    mix *= 0.1 / np.sqrt((mix ** 2).mean()); mix = np.tanh(mix * 1.15) / 1.15; mix *= min(1, 0.89 / np.abs(mix).max())
    end = np.clip((TOTAL - np.arange(len(mix)) / RATE) / 1.4, 0, 1)[:, None]; mix *= end
    import wave
    with wave.open(f"{WORK}/sound.wav", "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(RATE); f.writeframes((mix * 32767).astype("<i2").tobytes())
    print("sound: peak %.2f, level %.1f dB" % (np.abs(mix).max(), 20 * math.log10(np.sqrt((mix ** 2).mean()))))


BLENDER = "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"

if __name__ == "__main__":
    if sys.argv[1:2] == ["stills"]:
        for t in sys.argv[2:]: frame(float(t)).save(f"{WORK}/still-{t}.jpg", quality=92)
        sys.exit()
    if sys.argv[1:2] == ["sound"]: sound(); sys.exit()
    os.makedirs(f"{WORK}/cut", exist_ok=True); count = round(TOTAL * FPS); sound()
    with Pool(10) as pool: pool.map(save, range(count), chunksize=12)
    subprocess.run([BLENDER, "-b", "--factory-startup", "--python-exit-code", "1", "--python", "assets/trailer/encode.py", "--", str(count)], check=True, stdout=subprocess.DEVNULL)
    small = [Image.open(f"{WORK}/cut/{n:04d}.jpg").resize((880, 495), Image.LANCZOS) for n in range(0, count, 5)]
    small = small[30:] + small[:30]  # Starts on the title, not on black, for readers who have motion turned off.
    small[0].save("docs/images/trailer.webp", save_all=True, append_images=small[1:], duration=[83, 83, 84] * (len(small) // 3) + [83] * (len(small) % 3), loop=0, quality=52, method=4)
    for f in ("docs/trailer.mp4", "docs/images/trailer.webp"): print(f, round(os.path.getsize(f) / 1e6, 1), "MB")
