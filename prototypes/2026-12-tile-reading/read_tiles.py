"""Can tiles be recognized by comparing them with one reference photo? Throwaway test on loose tiles.
Needs numpy, Pillow and the private photos in references/private/tiles/.   python read_tiles.py [TEST NUMBER]"""
import json
import sys
import numpy as np
from PIL import Image

PHOTOS, SIZE = "references/private/tiles/", 48
TILES = json.load(open("data/tiles/base-v1.json"))["tiles"]
IDS = [t["id"] for t in TILES]


def load(name):
    return np.asarray(Image.open(f"{PHOTOS}{name}.jpg").convert("RGB")).astype(float) / 255


def find(image, step=4):
    """Corners of every whole tile, from the top left clockwise, in reading order. The table is gray, the tiles are not."""
    small = image[::step, ::step]
    mask = (small.max(2) - small.min(2)) > 0.18
    for grow in (True, False):  # Closes the gaps that dark walls and roads leave.
        out = mask.copy()
        for dy in (-2, -1, 0, 1, 2):
            for dx in (-2, -1, 0, 1, 2):
                moved = np.roll(mask, (dy, dx), (0, 1))
                out = out | moved if grow else out & moved
        mask = out
    seen, found = np.zeros_like(mask), []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        stack, points = [(y, x)], []
        seen[y, x] = True
        while stack:
            b, a = stack.pop()
            points.append((a, b))
            for d, c in ((b + 1, a), (b - 1, a), (b, a + 1), (b, a - 1)):
                if 0 <= d < mask.shape[0] and 0 <= c < mask.shape[1] and mask[d, c] and not seen[d, c]:
                    seen[d, c] = True
                    stack.append((d, c))
        p = np.array(points) * step
        w, h = np.ptp(p, axis=0) + step
        if min(w, h) > image.shape[1] / 12 and 0.8 < w / h < 1.25:
            found.append(square(p, step))
    found.sort(key=lambda q: q[:, 1].mean())
    wide = len(found) // 4  # Every layout photo has four rows.
    return [q for row in range(0, len(found), wide) for q in sorted(found[row:row + wide], key=lambda q: q[:, 0].mean())]


def square(p, step):
    """Corners where the four straight edges would meet. The real corners are rounded or hidden by a shield."""
    lines = []
    for along, far in ((0, 0), (1, 1), (0, 1), (1, 0)):  # Top, right, bottom, left.
        low, high = p[:, along].min(), p[:, along].max()
        at = np.arange(low, high + 1, step)
        at = at[(at > low + 0.15 * (high - low)) & (at < high - 0.15 * (high - low))]
        edge = np.array([(p[p[:, along] == a, 1 - along].max() + step if far else p[p[:, along] == a, 1 - along].min()) for a in at], float)
        keep = np.ones(len(at), bool)
        for _ in range(4):
            slope, start = np.polyfit(at[keep], edge[keep], 1)
            off = np.abs(edge - slope * at - start)
            keep = off <= max(step, 1.5 * np.median(off))
        lines.append((slope, start))
    corner = lambda flat, tall: np.linalg.solve([[-flat[0], 1], [1, -tall[0]]], [flat[1], tall[1]])
    top, right, bottom, left = lines
    return np.array([corner(top, left), corner(top, right), corner(bottom, right), corner(bottom, left)])


def cut(image, corners, size=SIZE):
    """The tile as a square seen from straight above."""
    unit = [(0, 0), (1, 0), (1, 1), (0, 1)]
    a = [r for (u, v), (x, y) in zip(unit, corners) for r in ([u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y])]
    h = np.append(np.linalg.solve(np.array(a, float), corners.ravel()), 1).reshape(3, 3)
    n = size * 3  # Three samples per pixel each way, then averaged.
    v, u = np.mgrid[0:n, 0:n] / n * 0.94 + 0.03 + 0.47 / n
    x, y, w = np.tensordot(h, np.stack([u, v, np.ones_like(u)]), 1)
    xi, yi = np.clip((x / w).round().astype(int), 0, image.shape[1] - 1), np.clip((y / w).round().astype(int), 0, image.shape[0] - 1)
    return image[yi, xi].reshape(size, 3, size, 3, 3).mean((1, 3))


def feature(tile):
    """Each color channel without the overall brightness and contrast of the photo."""
    t = tile - tile.mean((0, 1))
    return (t / (t.std() + 1e-6)).ravel() / np.sqrt(tile.size)


def references(photo):
    tiles = [cut(photo, q) for q in find(photo)]
    assert len(tiles) == 24, len(tiles)
    return np.array([[feature(np.rot90(t, -r)) for r in range(4)] for t in tiles]), tiles


TWIN = {a: IDS.index(t["id"] + "-pennant") for a, t in enumerate(TILES) if t["id"] + "-pennant" in IDS}
SHIFTS = [(y, x) for y in range(-3, 4) for x in range(-3, 4)]


def read(tile, known, looks):
    """Tile type and turn, with the lead over the second best type."""
    moved = [np.roll(tile, shift, (0, 1)) for shift in SHIFTS]
    score = np.max([known @ feature(m) for m in moved], 0)
    t, r = np.unravel_index(score.argmax(), score.shape)
    base = next((a for a, b in TWIN.items() if b == t), t)
    rivals = np.delete(score, [base, TWIN.get(base, base)], 0)
    if base in TWIN:  # The twins differ only by the shield, so compare just that spot.
        plain, shield = (np.rot90(looks[k], -r) for k in (base, TWIN[base]))
        spot = shield_spot(base, r)
        patch = lambda image: feature(image[spot])
        yes = max(patch(shield) @ patch(m) for m in moved)
        no = max(patch(plain) @ patch(m) for m in moved)
        t = TWIN[base] if yes > no else base
    return t, r, score.max() - rivals.max()


def shield_spot(base, turn):
    """Where the shield is, as rows and columns: top left, or on the right for the band."""
    here = np.zeros((SIZE, SIZE), bool)
    if IDS[base] == "city-band":
        here[SIZE * 40 // 100:SIZE * 63 // 100, SIZE * 80 // 100:] = True
    else:
        here[:SIZE * 24 // 100, :SIZE * 20 // 100] = True
    rows, columns = np.nonzero(np.rot90(here, -turn))
    return slice(rows.min(), rows.max() + 1), slice(columns.min(), columns.max() + 1)


def same(tile, a, b):
    """Whether two turns look the same to the rules."""
    e = TILES[tile]["edges"]
    return e[4 - a:] + e[:4 - a] == e[4 - b:] + e[:4 - b]


if __name__ == "__main__":
    known, looks = references(load("grid"))
    rng = np.random.default_rng(1)
    columns = {"columns-1-3": 0, "columns-2-4": 1, "columns-3-5": 2, "columns-4-6": 3}
    photos = {name: load(name) for name in columns}
    quads = {name: find(p) for name, p in photos.items()}
    assert all(len(q) == 12 for q in quads.values()), "every close-up shows 12 whole tiles"
    sheet = Image.new("RGB", (12 * 100, 4 * 100))
    for row, name in enumerate(columns):
        for k, q in enumerate(quads[name][:12]):
            sheet.paste(Image.fromarray((cut(photos[name], q, 96) * 255).astype("uint8")), (k * 100, row * 100))
    sheet.save("artifacts/tile-reading/cut.png")

    def test(label, shake=0.0, light=False, blur=1, repeats=1):
        right = total = 0
        margins, wrong = [], {}
        for name, first in columns.items():
            for k, q in enumerate(quads[name]):
                truth = (k // 3) * 6 + first + k % 3
                for _ in range(repeats):
                    side = np.ptp(q[:, 0])
                    tile = cut(photos[name], q + rng.normal(0, shake * side, q.shape))
                    if light:
                        ramp = np.linspace(*rng.uniform(0.45, 1.3, 2), SIZE)[None, :, None]
                        tile = np.clip(tile * ramp * rng.uniform(0.8, 1.2, 3), 0, 1)
                    if blur > 1:
                        tile = tile.reshape(SIZE // blur, blur, SIZE // blur, blur, 3).mean((1, 3)).repeat(blur, 0).repeat(blur, 1)
                    for turn in range(4):
                        t, r, lead = read(np.rot90(tile, -turn), known, looks)
                        ok = t == truth and same(t, r, turn)
                        right += ok
                        total += 1
                        margins.append(lead if ok else -lead)
                        if not ok:
                            key = f"{IDS[truth]} read as {IDS[t]}"
                            wrong[key] = wrong.get(key, 0) + 1
        print(f"{label}: {right} of {total} right, 5% have a lead below {np.quantile(margins, 0.05):.3f}", dict(sorted(wrong.items(), key=lambda w: -w[1])[:6]))

    tests = [("as photographed", {}), ("corners off by 2%", dict(shake=0.02, repeats=5)), ("corners off by 4%", dict(shake=0.04, repeats=5)),
             ("uneven colored light", dict(light=True, repeats=5)), ("12 pixels per tile", dict(blur=4)), ("corners 4%, light, 24 pixels", dict(shake=0.04, light=True, blur=2, repeats=5))]
    for i in map(int, sys.argv[1:] or range(len(tests))):
        test(tests[i][0], **tests[i][1])
