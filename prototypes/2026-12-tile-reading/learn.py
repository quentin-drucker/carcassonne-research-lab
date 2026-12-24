"""Writes data/tiles/looks.json: 24 blurred 16 x 16 color samples, the average of the private layout photos. Also raw copies of the board photos for tests."""
import glob, io, json, os
import numpy as np
from PIL import Image, ImageCms
from read_tiles import IDS, cut, find, load

N, sums = 16, {}
for name, first in {"grid": 0, "columns-1-3": 0, "columns-2-4": 1, "columns-3-5": 2, "columns-4-6": 3}.items():
    photo = load(name)
    quads = find(photo)
    wide = len(quads) // 4
    tiles = [cut(photo, q, 48).reshape(N, 3, N, 3, 3).mean((1, 3)) for q in quads]
    light = np.mean(tiles, (0, 1, 2))
    for k, t in enumerate(tiles):
        # Every photo gets the same average color per tile set, so that lamps matter less.
        sums.setdefault((k // wide) * 6 + first + k % wide, []).append(t / light.mean() * 0.4)
looks = {IDS[k]: "".join(f"{v:02x}" for v in (np.clip(np.mean(sums[k], 0), 0, 1) * 255).round().astype(int).ravel()) for k in sorted(sums)}
assert len(looks) == 24
json.dump({"size": N, "looks": looks}, open("data/tiles/looks.json", "w"), indent=1)
os.makedirs("artifacts/tile-reading/raw", exist_ok=True)
for f in glob.glob("references/private/boards/03_Originals/*/*.jpeg"):
    # iPhone photos use Display P3 colors, and a browser turns them into sRGB.
    im = Image.open(f)
    im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(im.info["icc_profile"])), ImageCms.createProfile("sRGB"), outputMode="RGB").convert("RGBA")
    im.thumbnail((1200, 1200))
    out = "artifacts/tile-reading/raw/" + os.path.basename(f)[:8]
    open(out + ".rgba", "wb").write(im.tobytes()); json.dump(im.size, open(out + ".json", "w"))
print(len(json.dumps(looks)))
