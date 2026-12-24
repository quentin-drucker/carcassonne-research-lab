"""Can meeples be found on tiles, and their color told? Pastes photographed meeples onto photographed tiles.
Learns colors from the two angled photos and pastes the top-down ones.   python read_meeples.py PART PARTS"""
import sys
import numpy as np
from PIL import Image
from read_tiles import SIZE, cut, feature, find, load, read, references

COLORS = ["red", "yellow", "green", "blue", "black"]
MEEPLE = 0.36  # Height of a lying meeple as a share of a tile side: about 16 of 45 mm.


def box(image, r):
    """Mean over a square of side 2r+1."""
    p = np.pad(image, [(r + 1, r), (r + 1, r)] + [(0, 0)] * (image.ndim - 2), mode="edge").cumsum(0).cumsum(1)
    n = 2 * r + 1
    return (p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / n ** 2


def meeples(angle):
    """For each color, the lying and the standing meeple: pixels and mask, both cut to the meeple."""
    out = {}
    for color in COLORS:
        im = np.asarray(Image.open(f"references/private/meeples/02_Clean_Crops/{color}/{color}_{angle}.png").convert("RGB")).astype(float) / 255
        table = np.median(im.reshape(-1, 3), 0)
        soft = box(im, 4)
        strength = soft.max(2) - soft.min(2)
        solid = soft.mean(2) < 0.45 * table.mean() if color == "black" else strength > 0.4 * np.quantile(strength, 0.97)
        for pose, part in (("lying", slice(80, 440)), ("standing", slice(480, 830))):
            m = solid[60:400, part]
            if pose == "standing":  # Fill the dark fold between the two lit faces.
                between = lambda a: np.maximum.accumulate(a, 1) & np.maximum.accumulate(a[:, ::-1], 1)[:, ::-1]
                m = between(m) & between(m.T).T
            # Rows and columns that the meeple really fills, which ignores stray specks.
            ys, xs = np.nonzero(m.sum(1) > 25)[0], np.nonzero(m.sum(0) > 25)[0]
            ys, xs = slice(ys[0], ys[-1] + 1), slice(xs[0], xs[-1] + 1)
            out[color, pose] = im[60:400, part][ys, xs], m[ys, xs]
    return out


def paste(tile, image, mask, height, at, turn):
    """The meeple on a tile of 144 pixels, turned by `turn` degrees."""
    scale = height * len(tile) / image.shape[0]
    size = (max(1, round(image.shape[1] * scale)), max(1, round(image.shape[0] * scale)))
    rgba = Image.fromarray((np.dstack([image, mask]) * 255).astype("uint8"), "RGBA").resize(size, Image.LANCZOS).rotate(turn, expand=True, resample=Image.BICUBIC)
    base = Image.fromarray((tile * 255).astype("uint8")).convert("RGBA")
    base.alpha_composite(rgba, (int(at[0] * len(tile) - rgba.width / 2), int(at[1] * len(tile) - rgba.height / 2)))
    return np.asarray(base.convert("RGB")).astype(float) / 255


def spot(tile, looks, t, r):
    """The place that differs most from the bare tile: how much, where, and its color in the light of the reference photo."""
    bare = np.rot90(looks[t], -r)
    best = None
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            moved = np.roll(bare, (dy, dx), (0, 1))
            gain = np.median(tile / (moved + 0.05), (0, 1))
            off = np.abs(box(tile / gain - moved, 1)).sum(2)
            if best is None or np.median(off) < best[0]:
                best = np.median(off), off, tile / gain
    _, off, lit = best
    heat = box(np.minimum(off, 0.6), 3)[4:-4, 4:-4]
    y, x = np.unravel_index(heat.argmax(), heat.shape)
    y, x = y + 4, x + 4
    near = slice(max(0, y - 4), y + 5), slice(max(0, x - 4), x + 5)
    strong = off[near] >= np.quantile(off[near], 0.4)
    return heat.max(), (x / SIZE, y / SIZE), np.median(lit[near][strong], 0)


def unlike(a, b):
    """How different two colors are. Hue counts more than brightness, which depends on how the wood faces the lamp."""
    a, b = np.clip(a, 0, None) + 0.02, np.clip(b, 0, None) + 0.02
    return np.abs(a / a.sum() - b / b.sum()).sum() + 0.15 * abs(np.log(a.sum() / b.sum()))


if __name__ == "__main__":
    part, parts = int(sys.argv[1]), int(sys.argv[2])
    rng = np.random.default_rng(100 + part)
    known, looks = references(load("grid"))
    learn, use = [meeples("02_front-oblique"), meeples("03_side-oblique")], meeples("01_top-down")
    shades = {c: [np.median(photo[c, p][0][photo[c, p][1]], 0) for photo in learn for p in ("lying", "standing")] for c in COLORS}
    if part == 0:
        print("INFO shades", {c: np.round(s, 2).tolist() for c, s in shades.items()})
        show = Image.new("RGB", (10 * 148, 2 * 148))
    n = 0
    for first, name in enumerate(["columns-1-3", "columns-2-4", "columns-3-5", "columns-4-6"]):
        photo = load(name)
        for k, q in enumerate(find(photo)):
            truth, big = (k // 3) * 6 + first + k % 3, cut(photo, q, 144)
            for color, pose in [(None, None)] + [(c, p) for c in COLORS for p in ("lying", "standing")]:
                n += 1
                if n % parts != part:
                    continue
                turn, at, tile = int(rng.integers(4)), rng.uniform(0.25, 0.75, 2), big
                if color:
                    image, mask = use[color, pose]
                    tall = MEEPLE * (image.shape[0] / use[color, "lying"][0].shape[0])
                    tile = paste(big, image, mask, tall, at, rng.uniform(0, 360))
                    if part == 0 and n // parts < 200 and (i := getattr(sys, "shown", 0)) < 20:
                        show.paste(Image.fromarray((tile * 255).astype("uint8")), (i % 10 * 148, i // 10 * 148)); sys.shown = i + 1
                small = tile.reshape(SIZE, 3, SIZE, 3, 3).mean((1, 3))
                t, r, _ = read(small, known, looks)
                heat, where, seen = spot(small, looks, t, r)
                guess = min(COLORS, key=lambda c: min(unlike(seen, s) for s in shades[c]))
                close = color is not None and np.hypot(where[0] - at[0], where[1] - at[1]) < 0.2
                print("ROW", color, pose, int(t == truth and r == 0), round(float(heat), 3), int(close), guess)
    if part == 0:
        show.save("artifacts/tile-reading/pasted.png")
