# Model samples (step 2.4)

**Question:** how should the first real models look? Four samples, two options each, for Quentin to choose from.

- `choices.jpg`: each model beside the rough version from step 2.1
- `together.jpg`: all A, all B, and both at the size of the normal board view

**Result: A for everything** (Quentin, 2026-12-23). Column B was removed from the workshop. It remains in git, in the commit "Add first model samples with two options each".

| Model | A | Triangles | B | Triangles |
|---|---|---|---|---|
| Wall, 3.2 units | Small stones | 2,368 | Large blocks | 1,538 |
| Tower | Small stones | 3,546 | Large blocks | 2,816 |
| House | Red clay tiles | 4,186 | Brown wood shingles | 3,130 |
| Tree | Separate leaves | 1,878 | Smooth clumps | 487 |
| Meeple | Plain | 1,596 | With emblem | 1,736 |

**Method:** `assets/kit.py` builds and paints the models: base color, dark wash in the gaps, light edges. There are no textures. The pictures come from Three.js in a real browser, with the light values of the approved Blender picture. Roof and stone colors were then adjusted by measuring both pictures.

**Limits:** speed on a full board is not measured yet. The grass is a stand-in. Both sample meeples carry the circle, although Gold's emblem is a square.

**Run it again:** check out that commit. The picture tool has since moved to `assets/preview/`.
