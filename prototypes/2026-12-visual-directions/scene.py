"""Three looks for one board. blender -b --python scene.py -- <board.json> <style> <out prefix> <views> <width>"""
import bpy, bmesh, json, math, random, sys
from mathutils import Vector, Matrix
board, STYLE, OUT, VIEWS, WIDTH = sys.argv[sys.argv.index("--") + 1:]
WIDTH = int(WIDTH)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
A, B, C = STYLE == "painted", STYLE == "carved", STYLE == "clay"

def rgb(h): return tuple(((int(h[i:i+2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)
PAL = {
 "painted": dict(grass="#7d8f55", grass2="#94a062", soil="#6d543c", road="#c9b48c", floor="#b9a27d", stone="#aaa494", plaster="#e6dac0", roof="#a65c43", roof2="#8c4a38", timber="#5b4330", tree="#5d7a50", tree2="#7d9156", crop="#a99a4e", church="#d3cab6", table="#d9cfbb"),
 "carved": dict(grass="#c7ad82", grass2="#bfa377", soil="#a3825a", road="#eadfc8", floor="#dccbab", stone="#efe9dc", plaster="#f3eee3", roof="#b5705a", roof2="#b5705a", timber="#a3825a", tree="#8d9b72", tree2="#8d9b72", crop="#b2925f", church="#f3eee3", table="#e6dfd2"),
 "clay": dict(grass="#8fa764", grass2="#a3b574", soil="#9a7350", road="#e2c795", floor="#d6b98c", stone="#c4baa6", plaster="#f0dfbd", roof="#c06a4b", roof2="#d08a58", timber="#7d5a3e", tree="#5d8050", tree2="#7f9c57", crop="#cfae57", church="#eadbc0", table="#e7dcc8"),
}[STYLE]
PLAYER = ["#2456a6", "#b8327a"]

def mat(name, color, rough=0.85, vary=0.12, scale=1.5, bump=0.25, kind="noise"):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = rough
    co = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); l.new(co.outputs["Object"], mp.inputs[0])
    if kind == "wood":
        mp.inputs["Scale"].default_value = (0.25, 2.2, 2.2)
    if kind == "brick":
        t = n.new("ShaderNodeTexVoronoi"); t.inputs["Scale"].default_value = scale; fac = t.outputs["Distance"]
    else:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 6; fac = t.outputs["Fac"]
    l.new(mp.outputs[0], t.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB"); c = rgb(color)
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
    ramp.color_ramp.elements[0].color = tuple(x * (1 - vary * 1.6) for x in c[:3]) + (1,)
    ramp.color_ramp.elements[1].color = tuple(min(1, x * (1 + vary)) for x in c[:3]) + (1,)
    l.new(fac, ramp.inputs[0])
    info = n.new("ShaderNodeObjectInfo"); hsv = n.new("ShaderNodeHueSaturation"); mr = n.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 1 - vary, 1 + vary
    l.new(info.outputs["Random"], mr.inputs["Value"]); hsv.inputs["Saturation"].default_value = .82 if not name[0] == "p" or name == "plaster" else 1; l.new(mr.outputs[0], hsv.inputs["Value"])
    l.new(ramp.outputs[0], hsv.inputs["Color"]); l.new(hsv.outputs[0], b.inputs["Base Color"])
    bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = 0.08
    l.new(fac, bp.inputs["Height"]); l.new(bp.outputs[0], b.inputs["Normal"])
    return m
if A: P = dict(rough=0.9, vary=0.16, bump=0.5)
elif B: P = dict(rough=0.6, vary=0.05, bump=0.08, kind="wood")
else: P = dict(rough=0.55, vary=0.05, bump=0.35, scale=0.9)
M = {k: mat(k, v, **P) for k, v in PAL.items()}
if A:
    M["stone"] = mat("stoneb", PAL["stone"], 0.9, 0.2, 2.2, 0.8, "brick"); M["church"] = mat("churchb", PAL["church"], 0.9, 0.12, 2.0, 0.6, "brick")
    M["grass"] = mat("grassn", PAL["grass"], 1.0, 0.22, 1.1, 0.9)
M["window"] = mat("window", "#3a3630", 0.6, 0.02)
for i, c in enumerate(PLAYER): M[f"p{i}"] = mat(f"p{i}", c, 0.4 if not B else 0.5, 0.02, 1, 0.03)

cache = {}
def mesh(key, build, bevel=0.0, segs=2, smooth=False):
    if key not in cache:
        bm = bmesh.new(); build(bm)
        if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6], offset=bevel, segments=segs, affect="EDGES", clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(key); bm.to_mesh(me); bm.free()
        for f in me.polygons: f.use_smooth = smooth
        if smooth and bevel: me.set_sharp_from_angle(angle=math.radians(50))
        cache[key] = me
    return cache[key]
def put(me, material, loc, rot=0.0, scale=(1, 1, 1)):
    name = f"{me.name}|{material}"
    if name not in cache: d = me.copy(); d.materials.clear(); d.materials.append(M[material]); cache[name] = d
    o = bpy.data.objects.new(me.name, cache[name]); o.location = loc; o.rotation_euler = (0, 0, rot)
    o.scale = scale if isinstance(scale, tuple) else (scale,) * 3
    scene.collection.objects.link(o); return o
BEV = 0.05 if A else 0.03 if B else 0.22
SEG = 2 if not C else 4
def box(x, y, z, material, loc, rot=0.0, bevel=None):
    def f(bm):
        bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, z / 2), verts=bm.verts)
    b = min(BEV if bevel is None else bevel, min(x, y, z) * 0.45)
    return put(mesh(f"box{x:.2f},{y:.2f},{z:.2f},{b:.2f}", f, b, SEG, C), material, loc, rot)
def cone(r1, r2, h, n, material, loc, rot=0.0, bevel=None, smooth=None):
    def f(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=max(r2, 0.001), depth=h); bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    b = min(BEV if bevel is None else bevel, h * 0.3, max(r1, r2) * 0.3) if r2 > 0.05 else 0
    return put(mesh(f"cone{r1:.2f},{r2:.2f},{h:.2f},{n},{b:.2f}", f, b, SEG, C if smooth is None else smooth), material, loc, rot)
def ball(r, material, loc, squash=1.0, rough=0.0, seed=0):
    def f(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=2 if A else 3, radius=r); rr = random.Random(seed)
        for v in bm.verts: v.co *= 1 + rr.uniform(-rough, rough)
    return put(mesh(f"ball{r:.2f},{rough},{seed}", f, smooth=not A), material, loc, random.random() * 6, (1, 1, squash))
def gable(x, y, h, material, loc, rot, over=0.25):
    def f(bm):
        a, b = x / 2 + over, y / 2 + over; t = 0.12 if not C else 0.3
        vs = [bm.verts.new(p) for p in [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-a, 0, h), (a, 0, h)]]
        for q in [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]: bm.faces.new([vs[i] for i in q])
        bmesh.ops.translate(bm, vec=(0, 0, -t), verts=bm.verts)
    return put(mesh(f"gable{x:.2f},{y:.2f},{h:.2f}", f, 0.04 if not C else 0.09, SEG, C), material, loc, rot)
def slab(points, z0, z1, material, bevel=0.0):
    bm = bmesh.new(); bot = [bm.verts.new((p[0], p[1], z0)) for p in points]; top = [bm.verts.new((p[0], p[1], z1)) for p in points]; n = len(points)
    tf = bm.faces.new(top); bm.faces.new(list(reversed(bot)))
    for i in range(n): bm.faces.new((bot[i], bot[(i + 1) % n], top[(i + 1) % n], top[i]))
    if bevel: bmesh.ops.bevel(bm, geom=list(tf.edges), offset=bevel, segments=SEG, affect="EDGES", clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("slab"); bm.to_mesh(me); bm.free(); me.materials.append(M[material])
    o = bpy.data.objects.new("slab", me); scene.collection.objects.link(o); return o

# --- tile geometry, same shapes as scripts/tile-geometry.ts (0 to 100, y down)
CORNER = {"N": (0, 0), "E": (100, 0), "S": (100, 100), "W": (0, 100)}; NEXT = dict(zip("NESW", "ESWN")); CENTER = {"N": (50, 60), "E": (40, 50), "S": (50, 40), "W": (60, 50)}
MID = {"N": (50, 0), "E": (100, 50), "S": (50, 100), "W": (0, 50)}
def curve(s, n=18):
    a, b, c = CORNER[s], CORNER[NEXT[s]], CENTER[s]
    return [tuple((1-t)**2*a[i] + 2*t*(1-t)*c[i] + t*t*b[i] for i in (0, 1)) for t in (k / n for k in range(n + 1))]
def city_shape(sides):
    """Outline and the wall lines inside the tile."""
    if len(sides) == 1: c = curve(sides[0]); return c, [c]
    if len(sides) == 2 and NEXT[NEXT[sides[0]]] != sides[1]:
        f = next(s for s in sides if NEXT[s] in sides); a, b, c = CORNER[f], CORNER[NEXT[f]], CORNER[NEXT[NEXT[f]]]
        return [a, b, c], [[tuple(c[i] + (a[i] - c[i]) * k / 18 for i in (0, 1)) for k in range(19)]]
    pts, walls = [], []
    for s in "NESW":
        if s in sides: pts.append(CORNER[s])
        else: c = curve(s); pts += c[:-1]; walls.append(c)
    return pts, walls
def road_line(sides, city):
    if len(sides) == 1:
        a = MID[sides[0]]; end = 0.42 if city else 1.0
        return [tuple(a[i] + (50 - a[i]) * end * k / 8 for i in (0, 1)) for k in range(9)]
    a, b = (MID[s] for s in sides)
    if NEXT[NEXT[sides[0]]] == sides[1]: return [tuple(a[i] + (b[i] - a[i]) * k / 16 for i in (0, 1)) for k in range(17)]
    cx, cy = 100 if "E" in sides else 0, 100 if "S" in sides else 0
    t0, t1 = (math.atan2(p[1] - cy, p[0] - cx) for p in (a, b)); d = (t1 - t0 + math.pi) % (2 * math.pi) - math.pi
    return [(cx + 50 * math.cos(t0 + d * k / 16), cy + 50 * math.sin(t0 + d * k / 16)) for k in range(17)]
def inside(p, poly):
    r = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1: r = not r
    return r
def near(p, line): 
    best = 1e9
    for a, b in zip(line, line[1:]):
        dx, dy = b[0]-a[0], b[1]-a[1]; t = max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / (dx*dx + dy*dy or 1))); best = min(best, math.hypot(p[0]-a[0]-t*dx, p[1]-a[1]-t*dy))
    return best

FAT = 1.0 if A else 0.85 if B else 1.5
def house(p, rot, rnd, big=1.0):
    w, d, h = rnd.uniform(.95, 1.25) * big, rnd.uniform(.75, .9) * big, rnd.uniform(.6, .95) * big
    if C: w, d, h = w * 1.3, d * 1.35, h * 1.15
    box(round(w, 1), round(d, 1), round(h, 1), "plaster", (*p, Z), rot)
    r = "roof" if rnd.random() < .65 else "roof2"
    gable(round(w, 1), round(d, 1), round(d * (.75 if not C else .7), 1), r, (*p, Z + round(h, 1)), rot, .12 if not C else .22)
    c, s = math.cos(rot), math.sin(rot); at = lambda x, y, z: (p[0] + x * c - y * s, p[1] + x * s + y * c, Z + z)
    if A:
        for x in (-w / 2, w / 2): box(.07, .07, round(h, 1), "timber", at(x, -d / 2, 0), rot, 0); box(.07, .07, round(h, 1), "timber", at(x, d / 2, 0), rot, 0)
        box(round(w, 1), .06, .07, "timber", at(0, -d / 2, h * .5), rot, 0); box(round(w, 1), .06, .07, "timber", at(0, d / 2, h * .5), rot, 0)
        box(.16, .16, .5, "stone", at(w * .28, d * .15, h + d * .3), rot)
    if not B:
        box(.2, .05, .34 if A else .45, "window", at(-w * .2, -d / 2 - .02, 0), rot, 0); box(.17, .05, .17, "window", at(w * .22, -d / 2 - .02, h * .5), rot, 0)
def tree(p, rnd):
    s = rnd.uniform(.75, 1.2); m = "tree" if rnd.random() < .6 else "tree2"
    if B:
        cone(.04, .04, .3, 8, "timber", (*p, 0)); (cone(.3 * s, 0, 1.1 * s, 24, m, (*p, .25), smooth=True) if rnd.random() < .5 else ball(.36 * s, m, (*p, .3 + .33 * s)))
    elif C:
        cone(.12, .1, .5, 12, "timber", (*p, 0)); ball(.55 * s, m, (*p, .5 + .45 * s), 1.05)
    elif rnd.random() < .4:
        cone(.07, .05, .3, 7, "timber", (*p, 0))
        for i in range(3): cone((.42 - i * .1) * s, .02, .55 * s, 9, "tree", (*p, .2 + i * .3 * s), rnd.random())
    else:
        cone(.08, .05, .5, 7, "timber", (*p, 0))
        for i in range(4): ball(.3 * s, m, (p[0] + rnd.uniform(-.2, .2) * s, p[1] + rnd.uniform(-.2, .2) * s, .55 + rnd.uniform(0, .4) * s), .9, .12, i)
def meeple(p, player, rot):
    outline = [(-.62, 0), (-.18, 0), (0, .34), (.18, 0), (.62, 0), (.62, .12), (.36, .62), (.36, .74), (.78, .82), (.8, 1.04), (.32, 1.16), (.24, 1.24), (.3, 1.42), (.2, 1.62), (0, 1.7)]
    outline += [(-x, y) for x, y in reversed(outline[5:-1])]
    def f(bm):
        for side in (-.21, .21): pass
        a = [bm.verts.new((x, -.21, y)) for x, y in outline]; b = [bm.verts.new((x, .21, y)) for x, y in outline]; n = len(outline)
        bm.faces.new(a); bm.faces.new(list(reversed(b)))
        for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    put(mesh("meeple", f, .07, 3, True), f"p{player}", (*p, .12 + Z * 0), rot, 1.05)

data = json.load(open(board)); rnd = random.Random(7); random.seed(7); Z = 0.12
CLAIMS = [((.6, 5.6), 0), ((10, -8.6), 1), ((1.7, -12.3), 0)]
towers = {}; T = 10.0; GAP = .06 if A else .1 if B else .16
built = []
for t in data["placed"]:
    X, Y, r, d = t["x"] * T, t["y"] * T, t["rotation"], t["def"]
    def W(p, r=r, X=X, Y=Y):
        x, y = (p[0] - 50) / 10, (50 - p[1]) / 10
        for _ in range(r): x, y = y, -x
        return (X + x, Y + y)
    e = T / 2 - GAP / 2; sq = [(X - e, Y - e), (X + e, Y - e), (X + e, Y + e), (X - e, Y + e)]
    slab(sq, -.75, -.08, "soil", .04); slab(sq, -.08, 0, "grass", .05 if not C else .08)
    cities = [city_shape(c["sides"]) for c in d["cities"]]; roads = [road_line(q["sides"], len(d["cities"]) and len(d["cities"][0]["sides"]) >= 3) for q in d["roads"]]
    clip = lambda p: (max(X - e, min(X + e, p[0])), max(Y - e, min(Y + e, p[1])))
    for line in roads:
        w = 4.6 if not C else 6; pts = [W(p) for p in line]; left, right = [], []
        for i, p in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; q = math.hypot(dx, dy); nx, ny = -dy / q * w / 10, dx / q * w / 10
            left.append(clip((p[0] + nx, p[1] + ny))); right.append(clip((p[0] - nx, p[1] - ny)))
        slab(left + right[::-1], -.02, .05, "road", .02)
        if A:
            for i in range(26):
                k = rnd.randrange(len(pts)); s = rnd.choice((-1, 1)); q = left[k] if s > 0 else right[k]; ball(rnd.choice((.06, .09)), "stone", (q[0] + rnd.uniform(-.1, .1), q[1] + rnd.uniform(-.1, .1), .04), .6, .1)
    for (poly, walls), c in zip(cities, d["cities"]):
        wp = [clip(W(p)) for p in poly]; slab(wp, -.02, Z, "floor", .02)
        for wall in walls:
            pts = [W(p) for p in wall]; th, h = .42 * FAT, .95 if A else .8 if B else .85
            gate = next((k for k in range(len(pts)) if any(near(wall[k], ln) < 3 for ln in roads)), None)
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                L = math.dist(a, b); ang = math.atan2(b[1] - a[1], b[0] - a[0]); mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                if gate is not None and i in (gate - 1, gate): continue
                if any(math.dist(mid, q) < .3 for owner, q in built): continue
                built.append(((X, Y), mid))
                box(round(L + .08, 2), round(th, 2), h, "stone", (*mid, -rnd.uniform(0, .02)), ang, .03 if not C else .06)
                if not C or i % 2 == 0:
                    box(.24 if not C else .46, round(th * 1.02, 2), .22 if not C else .26, "stone", (*mid, h - rnd.uniform(0, .03)), ang, .02 if not C else .07)
            if gate is not None:
                g = pts[gate]; a, b = pts[gate - 1], pts[gate + 1]; ang = math.atan2(b[1] - a[1], b[0] - a[0])
                for s in (-1, 1): cone(.38 * FAT, .36 * FAT, 1.6, 16, "stone", (g[0] + math.cos(ang) * s * .72, g[1] + math.sin(ang) * s * .72, 0)); cone(.5 * FAT, 0, .7, 16, "roof", (g[0] + math.cos(ang) * s * .72, g[1] + math.sin(ang) * s * .72, 1.6))
                box(1.1, .5, .5, "stone", (*g, 1.0), ang)
            for p in (pts[0], pts[-1]): towers[(round(p[0]), round(p[1]))] = p
            if len(walls) == 1 and len(pts) > 12: towers[("m", round(pts[9][0], 1), round(pts[9][1], 1))] = pts[9]
        tries, spots = 0, []; want = 1.35 if not C else 2.1
        keep = [W((50, 50))] if any(m for m in [0]) else []
        if c["pennants"]:
            fp = W((50, 50)); box(1.5, 1.5, 1.9, "church", (*fp, Z), 0); cone(.05, .05, 1.6, 8, "timber", (*fp, Z + 1.9)); 
            for a in range(4): cone(.32, .3, 2.4, 14, "stone", (fp[0] + (.75 if a % 2 else -.75), fp[1] + (.75 if a > 1 else -.75), Z)); cone(.42, 0, .75, 14, "roof", (fp[0] + (.75 if a % 2 else -.75), fp[1] + (.75 if a > 1 else -.75), Z + 2.4))
            box(.75, .05, .5, "roof2", (fp[0] + .4, fp[1], Z + 2.9), 0, .01); spots.append(fp)
        while tries < 500:
            tries += 1; p = (rnd.uniform(4, 96), rnd.uniform(4, 96))
            if not inside(p, poly) or any(near(p, w) < (10 if not C else 13) for w in walls) or min(p[0], p[1], 100 - p[0], 100 - p[1]) < 7: continue
            q = W(p)
            if any(math.dist(q, m) < (1.5 if not C else 1.9) for m, _ in CLAIMS): continue
            if any(0 < (q[0] - m[0]) * .616 + (q[1] - m[1]) * -.788 < 2.6 and abs((q[0] - m[0]) * .788 + (q[1] - m[1]) * .616) < 1.1 for m, _ in CLAIMS): continue
            if any(math.dist(q, s) < want * (1.35 if c["pennants"] and s == spots[0] else 1) for s in spots): continue
            spots.append(q); house(q, rnd.choice((0, math.pi / 2)) + rnd.uniform(-.12, .12) * (0 if B else 1), rnd)
    ends = [q for q in d["roads"] if len(q["sides"]) == 1]
    if len(ends) > 1:
        cone(1.0, .95, .1, 28, "road", (*W((50, 50)), 0)); cone(.34, .34, .35, 14, "stone", (*W((50, 50)), .1)); 
        for s in (-1, 1): box(.07, .07, .7, "timber", (W((50, 50))[0] + s * .3, W((50, 50))[1], .3), 0, 0)
        gable(.8, .6, .35, "roof", (*W((50, 50)), 1.0), 0, .08)
    if d["monastery"]:
        c = W((50, 50)); Zs = Z; Z = 0.06; cone(2.3, 2.25, .06, 40, "floor", (*c, 0))
        box(2.6, 1.3, 1.3, "church", (*c, .06)); gable(2.6, 1.3, 1.0, "roof", (*c, 1.36), 0, .14); box(.95, .95, 2.5, "church", (c[0] - 1.6, c[1], .06)); cone(.82, 0, 1.3, 4, "roof2", (c[0] - 1.6, c[1], 2.56), math.pi / 4); box(1.0, .8, .8, "plaster", (c[0] + .8, c[1] + 1.0, .06)); gable(1.0, .8, .6, "roof", (c[0] + .8, c[1] + 1.0, .86), 0, .1)
        for i in range(4): box(.16, .05, .5, "window", (c[0] - .8 + i * .55, c[1] - .66, .5), 0, 0)
        Z = Zs
    # fields: trees and crops, kept away from every boundary
    def free(p, m): return not any(inside(p, poly) or any(near(p, w) < m for w in walls) for poly, walls in cities) and all(near(p, ln) > m + 2 for ln in roads) and min(p[0], p[1], 100 - p[0], 100 - p[1]) > 5 and not (d["monastery"] and math.dist(p, (50, 50)) < 29) and not (len(ends) > 1 and math.dist(p, (50, 50)) < 15)
    spots = []
    if not d["cities"] or len(d["cities"][0]["sides"]) == 1:
        for _ in range(60):
            p = (rnd.uniform(18, 82), rnd.uniform(18, 82))
            if all(free((p[0] + dx, p[1] + dy), 4 if not C else 7) for dx in (-13, 0, 13) for dy in (-9, 0, 9)):
                slab([W((p[0] + a, p[1] + b)) for a, b in ((-13, 9), (13, 9), (13, -9), (-13, -9))], -.02, .025, "soil", .01)
                for k in range(8 if not C else 6):
                    q = W((p[0], p[1] - 7.5 + k * (15 / (7 if not C else 5)))); ang = r * math.pi / 2; box(2.3, .1 if not C else .2, .12 if A else .06 if B else .2, "crop" if k % 2 or B else "tree2", (*q, 0), -ang, .02 if not C else .08)
                spots += [(p[0] + dx, p[1] + dy) for dx in (-12, 0, 12) for dy in (-7, 0, 7)]; break
    n = 0
    for _ in range(400):
        if n >= (13 if A else 8 if B else 8): break
        p = (rnd.uniform(6, 94), rnd.uniform(6, 94))
        if spots and rnd.random() < .6 and n: b = rnd.choice(spots[-n:]); p = (b[0] + rnd.uniform(-10, 10), b[1] + rnd.uniform(-10, 10))
        if not free(p, 5) or any(math.dist(W(p), m) < 1.5 or 0 < (W(p)[0] - m[0]) * .616 + (W(p)[1] - m[1]) * -.788 < 3.2 and abs((W(p)[0] - m[0]) * .788 + (W(p)[1] - m[1]) * .616) < 1.2 for m, _ in CLAIMS) or any(math.dist(p, s) < (5 if A else 6.5 if B else 9) for s in spots): continue
        spots.append(p); tree(W(p), rnd); n += 1
    if A:
        for _ in range(420):
            p = (rnd.uniform(2, 98), rnd.uniform(2, 98))
            if free(p, 2) or (free((max(6, min(94, p[0])), max(6, min(94, p[1]))), 2)): cone(rnd.choice((.05, .08)), .01, rnd.choice((.1, .16)), 5, rnd.choice(("grass2", "tree2", "grass")), (*W(p), 0), rnd.random())
for p in towers.values():
    h = 1.75 if A else 1.45 if B else 1.4; r = .48 * (1 if not C else 1.35)
    cone(r, r * .94, h, 18, "stone", (*p, 0)); cone(r * 1.12, r * 1.12, .22, 18, "stone", (*p, h))
    if not B:
        n = 8 if A else 5
        for i in range(n): a = i * 2 * math.pi / n; box(.2 if A else .32, .14 if A else .24, .2 if A else .24, "stone", (p[0] + math.cos(a) * r, p[1] + math.sin(a) * r, h + .22), a + math.pi / 2, .02 if A else .06)
# claims: blue holds the finished city and the monastery, magenta the long road
face = math.radians(38)
for spot, player in CLAIMS: meeple(spot, player, face)

# --- light, table, camera
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -.75)); bpy.context.object.data.materials.append(mat("tabletop", PAL["table"], .95, .02, .3, .02))
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.0; sun.data.angle = math.radians(7); sun.data.color = (1, .93, .82); sun.rotation_euler = (math.radians(46), 0, math.radians(100)); scene.collection.objects.link(sun)
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.72, .8, .92, 1); bg.inputs[1].default_value = .75
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam; cam.data.clip_end = 1000
def aim(target, az, el, dist, lens):
    a, e = math.radians(az), math.radians(el); v = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    cam.location = Vector(target) + v * dist; cam.rotation_euler = v.to_track_quat("Z", "Y").to_euler(); cam.data.lens = lens
scene.render.engine = "CYCLES"; prefs = bpy.context.preferences.addons["cycles"].preferences
for k in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = k; prefs.get_devices()
        for d in prefs.devices: d.use = d.type == k
        scene.cycles.device = "GPU"; print("DEVICE", k); break
    except TypeError: pass
scene.cycles.samples = 160; scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = -.1 if not B else -.35
print("OBJECTS", len(scene.objects))
for v in VIEWS.split(","):
    if v == "default": aim((0, 0, -.2), -52, 37, 122, 88); size = (WIDTH, int(WIDTH * .68))
    if v == "close": aim((2, 5, .4), -58, 27, 46, 90); size = (WIDTH, int(WIDTH * .68))
    if v == "top": cam.data.type = "ORTHO"; cam.data.ortho_scale = 33; cam.location = (0, 0, 80); cam.rotation_euler = (0, 0, 0); size = (WIDTH, WIDTH)
    scene.render.resolution_x, scene.render.resolution_y = size; scene.render.filepath = f"{OUT}-{v}.png"; bpy.ops.render.render(write_still=True)
    cam.data.type = "PERSP"
