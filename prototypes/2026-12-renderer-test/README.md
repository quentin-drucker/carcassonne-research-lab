# Renderer test (step 2.3)

**Question:** should the soft shading where objects touch be baked, or computed live in every frame?

**Approach:** the rough painted board from step 2.1, drawn by Three.js 0.188 at 1600 by 1000. The 72-tile case repeats it eight times (about 750,000 triangles). Each case ran alone in headless Edge. Times are the median of 90 frames on the graphics chip.

**Result: baked.** See `comparison.jpg` (top: none, baked; bottom: SSAO, GTAO) and D-009.

72 tiles, milliseconds per frame:

| Shading | Intel, WebGPU | Intel, WebGPU, repeat | Intel, WebGPU, 1.6 times sharper | Intel, WebGL 2 | RTX 5080, WebGPU | RTX 5080, WebGL 2 |
|---|---|---|---|---|---|---|
| None | 5.3 | 6.2 | 10.6 | 5.8 | 0.5 | 1.4 |
| **Baked** | 5.7 | 6.3 | **11.1** | 6.9 | 0.4 | 1.1 |
| SSAO | 11.4 | 11.9 | 23.5 | 12.0 | 1.2 | 1.9 |
| GTAO with TRAA | 15.1 | 12.4 | 24.1 | 11.7 | 1.7 | 3.4 |

**Limits**
- One laptop (Core Ultra 9 275HX), one browser, a still camera. No phone was tested.
- The Intel WebGPU driver returned an impossible time (over 90 seconds) for some frames, at most one per case in the repeat. They stay in the medians, which they do not move noticeably. The slowest-frame figure leaves them out.
- Differences under about 1 ms are noise, as the repeat shows.
- Colors are stronger than in the Blender pictures. Matching them belongs to step 2.4.

**Run it again**

1. `blender -b --python export.py -- ../2026-12-visual-directions/board.json painted scene.json - 0`
2. From the project folder: `node prototypes/2026-12-renderer-test/run.ts pictures`, or `times` or `repeat`, then `low-power` or `high-performance`. Results go to `artifacts/renderer-test/`.
