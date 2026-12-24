"""Builds the labeled comparison sheets: python prototypes/2026-12-model-samples/sheets.py <approved close-up>"""
import sys
from PIL import Image, ImageDraw, ImageFont
P, OUT = "artifacts/model-samples/", "prototypes/2026-12-model-samples/"
pic = lambda n: Image.open(P + n + ".png").convert("RGB")
font = lambda size: ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", size)
approved = Image.open(sys.argv[1]).convert("RGB")
W, H, TOP, SIDE = 560, 420, 60, 0
ROWS = [("wall", (400, 420, 720, 660), "small stones", "large blocks"), ("house", (740, 400, 960, 565), "red clay tiles", "brown wood shingles"),
        ("tree", (230, 650, 430, 800), "separate leaves", "smooth clumps"), ("meeple", (610, 350, 850, 530), "plain", "with the player's emblem")]
sheet = Image.new("RGB", (W * 3 + 40, (H + TOP) * 4 + 60), "#f2ebdd"); d = ImageDraw.Draw(sheet)
for c, t in enumerate(("Rough version you approved", "A", "B")): d.text((c * (W + 20) + 6, 8), t, "#292f2b", font(32))
for r, (name, box, a, b) in enumerate(ROWS):
    y = 60 + r * (H + TOP)
    for c, (im, t) in enumerate(((approved.crop(box), name.capitalize()), (pic(name + "-a"), "A: " + a), (pic(name + "-b"), "B: " + b))):
        s = max(W / im.width, H / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        x0, y0 = (im.width - W) // 2, (im.height - H) // 2
        sheet.paste(im.crop((x0, y0, x0 + W, y0 + H)), (c * (W + 20), y)); d.text((c * (W + 20) + 6, y + H + 6), t, "#292f2b", font(26))
sheet.save(OUT + "choices.jpg", quality=90)
together = Image.new("RGB", (1600, 1930), "#f2ebdd"); d = ImageDraw.Draw(together)
for k, s in enumerate("ab"):
    together.paste(pic("all-" + s), (0, k * 750 + 50)); d.text((8, k * 750 + 4), "All " + s.upper(), "#292f2b", font(30))
    small = pic("board-" + s); small = small.resize((round(800 * 40 / 77), round(600 * 40 / 77)), Image.LANCZOS)  # 77: the board camera at 128, for this picture height.
    together.paste(small.crop((0, 0, small.width, small.height)), (k * 800 + 190, 1580)); d.text((k * 800 + 8, 1536), f"{s.upper()} at normal board size", "#292f2b", font(30))
together.save(OUT + "together.jpg", quality=90)
