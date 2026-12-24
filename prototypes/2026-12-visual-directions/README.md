# Visual directions (step 2.1)

**Question:** which look should the miniature world have?

**Approach:** one legal nine-tile board, rendered in three styles with the same layout, camera, sun and meeples. Open `index.html` to compare them. The models are throwaway: only the look is being chosen.

**Render one:** `blender -b --python scene.py -- board.json <painted|carved|clay> <output prefix> default,close,top 1400` (Blender 5.3).

**Result:** Quentin chose A, the painted model. The target look, with calmer grass and the final player colors, is in `docs/style-guide.html`.
