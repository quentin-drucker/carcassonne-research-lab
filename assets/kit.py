"""Builds the model kit and saves each model as a GLB. Run it with: node assets/build.ts

One tile is 10 units wide. Each model stands on z = 0 with its front toward -y.
There are no textures. Every model is painted into its vertex colors the way a real miniature is painted:
a base color with small differences, a dark wash where surfaces meet, and lighter edges from a dry brush.
"""
import json, math, os, random, sys
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

COLORS, OUT, ONLY = json.loads(sys.argv[-3]), sys.argv[-2], sys.argv[-1]
UP = Vector((0, 0, 1))
DUST = Vector((0.3, 0.29, 0.27))   # Softens strong colors, like dry pigment on a model.


def rgb(name, light=1.0, warm=0.0):
    """A design color in linear RGB, made lighter or darker and warmer or cooler."""
    h = COLORS.get(name, name)
    c = [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
    return Vector((c[0] * light * (1 + warm), c[1] * light, c[2] * light * (1 - warm)))


class Model:
    def __init__(self, name, seed=1):
        self.name, self.r = name, random.Random(seed)
        self.verts, self.faces, self.paint, self.normals = [], [], [], []

    def face(self, points, color, normal=None):
        """One flat face. `normal` replaces the shading direction, for soft shapes: a vector per corner."""
        i = len(self.verts)
        self.verts += [Vector(p) for p in points]
        self.faces.append(tuple(range(i, i + len(points))))
        self.paint.append(color)
        self.normals.append(normal)

    def vary(self, name, by=0.08):
        return rgb(name, 1 + self.r.uniform(-by, by), self.r.uniform(-by, by) * 0.4)

    def block(self, at, right, up, w, h, depth, color, chamfer=0.03, wobble=0.0, brush=1.32):
        """A stone, plank or tile standing out of a surface: a front face with four sloping, brushed edges. 10 triangles."""
        out = right.cross(up).normalized()
        jig = lambda: Vector((self.r.uniform(-wobble, wobble), self.r.uniform(-wobble, wobble)))
        corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        back = [at + right * (x * w / 2) + up * (y * h / 2) for x, y in corners]
        front = []
        for x, y in corners:
            j = jig(); front.append(at + right * (x * (w / 2 - chamfer) + j.x) + up * (y * (h / 2 - chamfer) + j.y) + out * depth)
        self.face(front, color)
        for k in range(4):
            a, b = k, (k + 1) % 4
            # Lower edges stay in shadow, the others catch the brush.
            self.face([back[a], back[b], front[b], front[a]], color * (0.72 if k == 0 else brush if k == 2 else 1.14))

    def box(self, center, size, color, turn=0.0, chamfer=0.03, wobble=0.0, bottom=False, tilt=None):
        """A box with brushed edges. `center` is the middle of its underside."""
        x, y, z = (s / 2 for s in size)
        m = Matrix.Translation(Vector(center)) @ Matrix.Rotation(turn, 4, "Z") @ (tilt or Matrix()) @ Matrix.Translation((0, 0, z))
        c = min(chamfer, x * 0.6, y * 0.6, z * 0.6)
        rot = m.to_3x3()
        sides = [((0, -1, 0), (1, 0, 0), UP, x, z, y), ((1, 0, 0), (0, 1, 0), UP, y, z, x), ((0, 1, 0), (-1, 0, 0), UP, x, z, y), ((-1, 0, 0), (0, -1, 0), UP, y, z, x), ((0, 0, 1), (1, 0, 0), (0, 1, 0), x, y, z)]
        if bottom: sides.append(((0, 0, -1), (-1, 0, 0), (0, 1, 0), x, y, z))
        inner = {}
        def corner(sx, sy, sz, axis):
            """Corner of the face on `axis`, pulled in by the chamfer. Shared jitter keeps faces joined."""
            key = (sx, sy, sz)
            if key not in inner: inner[key] = Vector([self.r.uniform(-wobble, wobble) for _ in range(3)])
            p = Vector((sx * (x - (0 if axis == 0 else c)), sy * (y - (0 if axis == 1 else c)), sz * (z - (0 if axis == 2 else c)))) + inner[key]
            return m @ p
        for axis in range(3):
            for s in (-1, 1):
                if axis == 2 and s < 0 and not bottom: continue
                o = [a for a in range(3) if a != axis]
                pts = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    k = [0, 0, 0]; k[axis] = s; k[o[0]], k[o[1]] = u, v; pts.append(corner(*k, axis))
                if (s > 0) == (axis == 1): pts.reverse()
                self.face(pts, color * (1.06 if axis == 2 else 1))
        for a in range(3):  # Edges between two faces.
            for b in range(a + 1, 3):
                e = 3 - a - b
                for sa in (-1, 1):
                    for sb in (-1, 1):
                        if (b == 2 and sb < 0) and not bottom: continue
                        k = [0, 0, 0]; k[a], k[b] = sa, sb
                        lo, hi = list(k), list(k); lo[e], hi[e] = -1, 1
                        pts = [corner(*lo, a), corner(*hi, a), corner(*hi, b), corner(*lo, b)]
                        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                        want = rot @ Vector([sa if i == a else sb if i == b else 0 for i in range(3)])
                        if n.dot(want) < 0: pts.reverse()
                        self.face(pts, color * (1.34 if b == 2 and sb > 0 else 1.18))
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in ((-1, 1) if bottom else (1,)):
                    pts = [corner(sx, sy, sz, a) for a in range(3)]
                    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(rot @ Vector((sx, sy, sz))) < 0: pts.reverse()
                    self.face(pts, color * 1.4)

    def save(self, wash=0.62, reach=0.55, rays=40, ground=True):
        """Adds the dark wash by checking how closed-in each corner is, then writes the GLB."""
        tree = BVHTree.FromPolygons(self.verts, self.faces)
        r = random.Random(5)
        dirs = []
        for k in range(rays):  # Even directions over a half sphere.
            z = (k + 0.5) / rays; a = k * 2.399963; q = math.sqrt(1 - z * z); dirs.append(Vector((q * math.cos(a), q * math.sin(a), z)))
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        custom, loop = [], 0
        for f, color, soft in zip(self.faces, self.paint, self.normals):
            pts = [self.verts[i] for i in f]
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0]); n = n.normalized() if n.length > 1e-9 else UP
            mid = sum(pts, Vector()) / len(pts)
            for i, p in enumerate(pts):
                s = soft[i] if soft else n
                turn = UP.rotation_difference(s).to_matrix()
                start = p.lerp(mid, 0.12) + s * 0.012
                open_ = 0.0
                for d in dirs:
                    v = turn @ d
                    hit = tree.ray_cast(start, v, reach)[3]
                    if ground and v.z < 0 and start.z / -v.z < reach: hit = min(reach if hit is None else hit, max(0, start.z / -v.z))
                    open_ += 1 if hit is None else (hit / reach) ** 1.5
                shade = 1 - wash * (1 - open_ / rays)
                # The wash is brown, not black, so shaded areas stay warm.
                layer.data[loop].color = (min(1, color.x * shade), min(1, color.y * shade ** 1.04), min(1, color.z * shade ** 1.08), 1)
                custom.append(s); loop += 1
        mesh.normals_split_custom_set(custom)
        ob = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(ob)
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
        path = os.path.join(OUT, self.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_vertex_color="ACTIVE", export_materials="NONE", export_animations=False)
        print("MODEL", self.name, sum(len(f) - 2 for f in self.faces), "triangles", os.path.getsize(path) // 1024, "KB")


# --- walls -------------------------------------------------------------------------------------------------------------
def courses(m, place, length, height, course, wide, stone="stone", skip=None, spread=(0.7, 1.35), proud=(0.03, 0.055)):
    """Rows of stones over a surface. `place(s, z)` gives the point, the direction along the wall and up."""
    rows = round(height / course); step = height / rows
    for row in range(rows):
        s = -m.r.uniform(0, wide) if row % 2 else 0.0
        while s < length - 0.02:
            w = wide * m.r.uniform(*spread)
            a, b = max(0, s), min(length, s + w)
            if length - b < wide * 0.35: b = length
            z = (row + 0.5) * step
            if b - a > 0.05 and not (skip and skip(a, b, z)):
                at, right = place((a + b) / 2, z)
                # Lower stones are dirtier.
                color = m.vary(stone, 0.13) * 1.18 * (0.86 + 0.14 * min(1, z / 0.5))
                m.block(at, right, UP, b - a - 0.012, step - 0.012, m.r.uniform(*proud), color, 0.022, 0.006)
            s += w if s >= 0 or b < length else w


def wall(name="wall", length=3.2, rough=True, seed=3):
    m = Model(name, seed); h, t = 0.86, 0.34
    course, wide = (0.145, 0.27) if rough else (0.215, 0.44)
    mortar = rgb("stone", 0.5)
    for side in (-1, 1):
        y = side * t / 2
        a, b = Vector((-length / 2, y, 0)), Vector((length / 2, y, 0))
        if side > 0: a, b = b, a
        m.face([a, b, b + UP * h, a + UP * h], mortar)
        right = (b - a).normalized()
        courses(m, lambda s, z: (a + right * s + UP * z, right), length, h, course, wide)
    # Walkway of flat slabs, then battlements that overhang a little.
    x = -length / 2
    while x < length / 2 - 0.02:
        w = min(m.r.uniform(0.3, 0.46), length / 2 - x)
        m.box((x + w / 2, 0, h), (w - 0.012, t + 0.13, 0.075), m.vary("stone", 0.09) * 1.05, 0, 0.018, 0.003, bottom=True); x += w
    n = round(length / 0.46)
    for k in range(n):
        x = -length / 2 + (k + 0.5) * length / n
        m.box((x, -t / 2 + 0.03, h + 0.07), (0.255, 0.15, 0.24), m.vary("stone", 0.1), 0, 0.028, 0.006)
        m.box((x, -t / 2 + 0.03, h + 0.30), (0.285, 0.185, 0.05), m.vary("stone", 0.06) * 1.1, 0, 0.018, 0.002, bottom=True)
    return m


def tower(name="tower", rough=True, seed=8):
    m = Model(name, seed); h, r = 1.62, 0.47
    course, wide = (0.15, 0.2) if rough else (0.215, 0.27)   # Flat stones on a round tower must be narrow.
    mortar = rgb("stone", 0.5); n = 20
    ring = lambda k, z, q: Vector((q * math.cos(k * 2 * math.pi / n), q * math.sin(k * 2 * math.pi / n), z))
    taper = lambda z: r * (1.10 - 0.10 * min(1, z / 0.5))
    for z0, z1 in ((0, 0.5), (0.5, h)):
        for k in range(n): m.face([ring(k, z0, taper(z0)), ring(k + 1, z0, taper(z0)), ring(k + 1, z1, taper(z1)), ring(k, z1, taper(z1))], mortar)
    slits = [math.radians(a) for a in (-90, 30, 150)]
    around = 2 * math.pi * r
    def place(s, z):
        a = s / r; q = taper(z) - 0.006
        return Vector((q * math.cos(a), q * math.sin(a), z)), Vector((-math.sin(a), math.cos(a), 0))
    def skip(a, b, z):
        return any(abs((((a + b) / 2 / r - s + math.pi) % (2 * math.pi)) - math.pi) * r < (b - a) / 2 + 0.03 and 0.72 < z < 1.12 for s in slits)
    courses(m, place, around, h, course, wide, skip=skip, spread=(0.8, 1.2))
    for s in slits:  # Arrow slits with a stone frame.
        out, right = Vector((math.cos(s), math.sin(s), 0)), Vector((-math.sin(s), math.cos(s), 0))
        m.block(out * r + UP * 0.92, right, UP, 0.075, 0.34, 0.012, rgb("timber", 0.22), 0.004, brush=1)
        for x in (-0.115, 0.115):
            for z in (0.80, 0.92, 1.04): m.block(out * (r - 0.01) + right * x + UP * z, right, UP, 0.15, 0.115, 0.06, m.vary("stone", 0.08) * 1.1, 0.02, 0.003)
        for z in (0.725, 1.125): m.block(out * (r - 0.01) + UP * z, right, UP, 0.36, 0.08, 0.075, m.vary("stone", 0.05) * 1.14, 0.02)
    # Corbels carry a wider parapet.
    for k in range(16):
        a = (k + 0.5) * 2 * math.pi / 16
        m.box((0.51 * math.cos(a), 0.51 * math.sin(a), h - 0.16), (0.16, 0.1, 0.16), m.vary("stone", 0.09), a, 0.025, 0, bottom=True)
    top, wide_r = h + 0.02, 0.6
    for k in range(n):
        a, b = k, k + 1
        m.face([ring(b, h, 0.4), ring(a, h, 0.4), ring(a, h, wide_r), ring(b, h, wide_r)][::-1], rgb("stone", 0.6))
        m.face([ring(a, h, wide_r), ring(b, h, wide_r), ring(b, h + 0.2, wide_r), ring(a, h + 0.2, wide_r)], mortar)
        m.face([ring(b, h + 0.2, 0.46), ring(a, h + 0.2, 0.46), ring(a, h + 0.06, 0.46), ring(b, h + 0.06, 0.46)][::-1], m.vary("stone", 0.05) * 0.85)
        m.face([ring(a, h + 0.2, wide_r), ring(b, h + 0.2, wide_r), ring(b, h + 0.2, 0.46), ring(a, h + 0.2, 0.46)], m.vary("stone", 0.05) * 1.15)
        m.face([Vector((0, 0, h + 0.06)), ring(a, h + 0.06, 0.46), ring(b, h + 0.06, 0.46)], m.vary("timber", 0.12) * 1.5)
    courses(m, lambda s, z: (Vector((wide_r * math.cos(s / wide_r), wide_r * math.sin(s / wide_r), h + z)), Vector((-math.sin(s / wide_r), math.cos(s / wide_r), 0))), 2 * math.pi * wide_r, 0.2, 0.2, 0.27, spread=(0.85, 1.15))
    for k in range(8):
        a = (k + 0.5) * math.pi / 4
        m.box((0.545 * math.cos(a), 0.545 * math.sin(a), h + 0.2), (0.17, 0.27, 0.23), m.vary("stone", 0.1), a, 0.03, 0.006)
        m.box((0.545 * math.cos(a), 0.545 * math.sin(a), h + 0.42), (0.205, 0.305, 0.05), m.vary("stone", 0.05) * 1.1, a, 0.018, 0.002, bottom=True)
    return m


# --- house -------------------------------------------------------------------------------------------------------------
def house(name="house", roof="tile", seed=4):
    """Two floors, the upper one jutting out on beams. The roof ridge runs along x."""
    m = Model(name, seed); X = Vector((1, 0, 0)); Y = Vector((0, 1, 0))
    lw, ld, lh = 1.12, 0.8, 0.52       # Lower floor.
    uw, ud, uh = 1.24, 0.96, 0.5       # Upper floor.
    plaster = lambda: m.vary("plaster", 0.035)
    faces = lambda w, d: ((Vector((0, -d / 2, 0)), X, w), (Vector((w / 2, 0, 0)), Y, d), (Vector((0, d / 2, 0)), -X, w), (Vector((-w / 2, 0, 0)), -Y, d))
    for mid, right, w in faces(lw, ld):
        m.face([mid - right * w / 2, mid + right * w / 2, mid + right * w / 2 + UP * lh, mid - right * w / 2 + UP * lh], plaster() * 0.95)
        courses(m, lambda s, z: (mid + right * (s - w / 2) + UP * z, right), w, 0.2, 0.1, 0.19)
    z0 = lh + 0.07; z1 = z0 + uh; ridge = 0.62
    m.box((0, 0, lh), (uw - 0.03, ud - 0.03, 0.08), rgb("timber", 0.8), 0, 0.01, bottom=True)
    for k in range(6):  # Beam ends below the upper floor.
        for s in (-1, 1): m.box((-uw / 2 + 0.12 + k * (uw - 0.24) / 5, s * (ud / 2 - 0.03), lh - 0.02), (0.075, 0.12, 0.08), m.vary("timber", 0.12) * 1.15, 0, 0.012, bottom=True)
    for mid, right, w in faces(uw, ud):
        a, b = mid - right * w / 2, mid + right * w / 2
        m.face([a + UP * z0, b + UP * z0, b + UP * z1, a + UP * z1], plaster())
    for s in (-1, 1):  # Gables.
        p = [Vector((s * uw / 2, -ud / 2, z1)), Vector((s * uw / 2, ud / 2, z1)), Vector((s * uw / 2, 0, z1 + ridge * ud / (ud + 0.24)))]
        m.face(p if s > 0 else [p[1], p[0], p[2]], plaster())
    beam = lambda at, right, up, w, h: m.block(at, right, up, w, h, 0.032, m.vary("timber", 0.12) * 1.12, 0.012, 0.003, 1.5)
    for mid, right, w in faces(uw, ud):
        for z in (z0 + 0.03, z1 - 0.03): beam(mid + UP * z, right, UP, w + 0.05, 0.075)
        xs = [-w / 2 + 0.035, w / 2 - 0.035] + ([-0.2, 0.2] if w > 1 else [0])
        for x in xs: beam(mid + right * x + UP * (z0 + uh / 2), right, UP, 0.07, uh - 0.1)
        for s in ((-1, 1) if w > 1 else ()):  # Braces.
            d = (right * (s * 0.24) + UP * 0.33).normalized(); q = d.cross(right.cross(UP))
            beam(mid + right * (s * 0.4) + UP * (z0 + uh / 2), q, d, 0.055, 0.42)
    for mid, right, w in faces(lw, ld):
        for x in (-w / 2 + 0.035, w / 2 - 0.035): beam(mid + right * x + UP * (0.2 + (lh - 0.2) / 2), right, UP, 0.07, lh - 0.2)
    for s in (-1, 1):
        right = Y * s
        beam(Vector((s * uw / 2, 0, z1 + 0.24)), right, UP, 0.065, 0.44)
        beam(Vector((s * uw / 2, 0, z1 + 0.2)), right, UP, 0.5, 0.06)
    def window(at, right, w=0.17, h=0.22, shutters=True):
        out = right.cross(UP)
        m.block(at, right, UP, w + 0.07, h + 0.07, 0.03, m.vary("timber", 0.08) * 1.2, 0.012)
        for x in (-1, 1):
            for z in (-1, 1): m.block(at + out * 0.028 + right * (x * w / 4) + UP * (z * h / 4), right, UP, w / 2 - 0.014, h / 2 - 0.014, 0.004, rgb("#3a4a4a", m.r.uniform(0.75, 1.15)), 0.004, brush=1.1)
        if shutters:
            for s in (-1, 1): m.block(at + right * (s * (w / 2 + 0.085)), right, UP, 0.09, h + 0.05, 0.035, m.vary("tree", 0.08) * 0.95, 0.012, 0.002, 1.5)
    front = Vector((0, -ud / 2, 0))
    window(front + UP * (z0 + 0.25), X, 0.2, 0.22, False)
    window(Vector((-0.24, -ld / 2, 0.36)), X)
    window(Vector((0.05, ud / 2, z0 + 0.25)), -X, 0.2, 0.22, False)
    window(Vector((uw / 2, 0.2, z0 + 0.25)), Y, 0.14, 0.2, False); window(Vector((-uw / 2, -0.2, z0 + 0.25)), -Y, 0.14, 0.2, False)
    door = Vector((0.22, -ld / 2, 0))
    m.block(door + UP * 0.21, X, UP, 0.32, 0.42, 0.045, m.vary("stone", 0.05) * 1.05, 0.02)
    for k in range(3): m.block(door + Vector((-0.075 + k * 0.075, -0.043, 0.19)), X, UP, 0.072, 0.35, 0.012, m.vary("timber", 0.12) * 1.35, 0.008, 0.002, 1.4)
    m.box(door + Vector((0, -0.1, 0)), (0.36, 0.17, 0.05), m.vary("stone", 0.05), 0, 0.015, 0.004)
    # Roof: rows of tiles, each overlapping the row below.
    eave, over = 0.12, 0.12; half = ud / 2 + over; slope = Vector((0, half, ridge + 0.0)); run = slope.length
    drop = ridge * over / half; ze = z1 - drop + 0.02
    rl = uw + 2 * eave
    rows, wide = (8, 0.125) if roof == "tile" else (7, 0.16)
    for s in (-1, 1):
        right = X if s < 0 else -X
        up = Vector((0, -s * half, ridge)).normalized(); out = right.cross(up) * 1
        if out.z < 0: out = -out
        base = Vector((0, s * half, ze))
        m.face([base - right * rl / 2, base + right * rl / 2, base + right * rl / 2 + up * run, base - right * rl / 2 + up * run], rgb("roofDark", 0.5))
        under = -out * 0.05
        m.face([base + right * rl / 2 + under, base - right * rl / 2 + under, base - right * rl / 2 + up * run + under, base + right * rl / 2 + up * run + under], rgb("timber", 0.75))
        m.face([base - right * rl / 2 + under, base + right * rl / 2 + under, base + right * rl / 2, base - right * rl / 2], rgb("timber", 1.1))
        step = run / rows
        for row in range(rows):
            x = -rl / 2 - (wide / 2 if row % 2 else 0)
            while x < rl / 2 - 0.01:
                w = wide * (1 if roof == "tile" else m.r.uniform(0.7, 1.4)); a, b = max(-rl / 2, x), min(rl / 2, x + w); x += w
                if b - a < 0.02: continue
                sag = m.r.uniform(-0.012, 0.008); lift = 0.05 + m.r.uniform(-0.008, 0.012)
                color = ((m.vary("roof", 0.13) if m.r.random() < 0.8 else m.vary("roofDark", 0.1) * 1.15).lerp(DUST, 0.16) * 1.35) if roof == "tile" else m.vary("timber", 0.16) * 1.75
                lo, hi = base + up * (row * step - 0.02 + sag), base + up * ((row + 1) * step + 0.02)
                g = 0.005; A, B = lo + right * (a + g) + out * lift, lo + right * (b - g) + out * lift
                C, D = hi + right * (b - g) + out * 0.012, hi + right * (a + g) + out * 0.012
                if roof == "tile":  # Curved tiles: a raised middle.
                    M, N = (A + B) / 2 + out * 0.026, (C + D) / 2 + out * 0.02
                    m.face([A, M, N, D], color * 1.04); m.face([M, B, C, N], color * 0.93)
                    m.face([A - out * 0.035, M - out * 0.03, M, A], color * 1.38); m.face([M - out * 0.03, B - out * 0.035, B, M], color * 1.3)
                else:
                    m.face([A, B, C, D], color); m.face([A - out * 0.04, B - out * 0.04, B, A], color * 1.4)
        for e in (-1, 1):  # Barge boards along the gable.
            at = base + right * (e * rl / 2) + up * run / 2 - out * 0.012
            m.block(at, up * e, out, run, 0.09, 0.02, m.vary("timber", 0.08) * 1.25, 0.012, 0, 1.4)
    zr = ze + ridge
    for k in range(9):
        w = rl / 9
        m.box((-rl / 2 + (k + 0.5) * w, 0, zr - 0.02), (w - 0.01, 0.13, 0.08), (m.vary("roof", 0.1).lerp(DUST, 0.16) * 1.25 if roof == "tile" else m.vary("timber", 0.1) * 1.6), 0, 0.035, 0.003)
    cx, cy = 0.34, 0.16
    m.box((cx, cy, z1 + 0.2), (0.2, 0.2, 0.62), rgb("stone", 0.55), 0, 0.01)
    for mid, right, w in faces(0.2, 0.2): courses(m, lambda s, z: (Vector((cx, cy, z1 + 0.3)) + mid + right * (s - w / 2) + UP * z, right), w, 0.5, 0.085, 0.13, proud=(0.012, 0.022))
    m.box((cx, cy, z1 + 0.8), (0.27, 0.27, 0.05), m.vary("stone", 0.05) * 1.1, 0, 0.015, bottom=True)
    m.box((cx, cy, z1 + 0.85), (0.11, 0.11, 0.1), m.vary("roof", 0.05), 0, 0.02)
    return m


# --- tree --------------------------------------------------------------------------------------------------------------
def tree(name="tree", leafy=True, seed=6):
    m = Model(name, seed); r = m.r
    n, z0 = 7, 0.0
    path = [(0, 0, 0, 0.13), (0.01, 0, 0.1, 0.085), (0.03, 0.01, 0.35, 0.065), (0.0, 0.02, 0.62, 0.055)]
    for (x0, y0, a, ra), (x1, y1, b, rb) in zip(path, path[1:]):
        for k in range(n):
            q = lambda j, x, y, z, w: Vector((x + w * math.cos(j * 2 * math.pi / n), y + w * math.sin(j * 2 * math.pi / n), z))
            m.face([q(k, x0, y0, a, ra), q(k + 1, x0, y0, a, ra), q(k + 1, x1, y1, b, rb), q(k, x1, y1, b, rb)], m.vary("timber", 0.18) * 1.35)
    clumps = [(0, 0, 1.02, 0.4), (0.27, 0.06, 0.82, 0.29), (-0.25, 0.13, 0.86, 0.3), (0.04, -0.27, 0.8, 0.28), (-0.12, -0.12, 1.24, 0.26), (0.13, 0.22, 1.1, 0.27), (-0.2, -0.24, 0.92, 0.22)]
    middle = Vector((0, 0, 0.95))
    def tone(p, name_):
        light = 0.74 + 0.5 * max(0, min(1, (p.z - 0.55) / 0.9))   # Darker below, brushed lighter on top.
        return m.vary(name_, 0.1) * light
    import bmesh
    for cx, cy, cz, cr in clumps:
        c = Vector((cx, cy, cz)); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if leafy else 2, radius=cr * (0.86 if leafy else 1))
        bump = {v.index: 1 + r.uniform(-0.05, 0.05) * (1 if leafy else 1.6) for v in bm.verts}
        for f in bm.faces:
            pts = [c + v.co * bump[v.index] for v in f.verts]
            if all(any((p - Vector(o[:3])).length < o[3] * 0.8 for o in clumps if o[:3] != (cx, cy, cz)) for p in pts): continue
            mid = sum(pts, Vector()) / 3
            m.face(pts, tone(mid, "tree") * (0.62 if leafy else 1.12), [((p - c).normalized() * 0.7 + (p - middle).normalized() * 0.3).normalized() for p in pts])
        bm.free()
        if not leafy: continue
        for k in range(int(1500 * cr * cr / 0.6)):  # Leaves: small folded pieces lying on the clump.
            z = r.uniform(-0.75, 1); a = r.uniform(0, 2 * math.pi); q = math.sqrt(1 - z * z); d = Vector((q * math.cos(a), q * math.sin(a), z))
            p = c + d * cr * r.uniform(0.86, 1.04)
            if any((p - Vector(o[:3])).length < o[3] * 0.84 for o in clumps if o[:3] != (cx, cy, cz)): continue
            t = d.cross(UP); t = (t if t.length > 0.1 else d.cross(Vector((1, 0, 0)))).normalized(); t = Matrix.Rotation(r.uniform(0, 6.28), 3, d) @ t; b = d.cross(t)
            s = r.uniform(0.034, 0.056); tip = p + t * s * 1.25 + d * s * r.uniform(0.0, 0.5); tail = p - t * s * 0.9 - d * s * 0.25
            left, right = p + b * s * 0.72, p - b * s * 0.72
            soft = ((p - c).normalized() * 0.6 + (p - middle).normalized() * 0.4).normalized()
            color = tone(p, "treeLight" if r.random() < 0.45 else "tree") * 1.12
            for tri in ((tail, right, tip), (tail, tip, left)):
                nrm = (tri[1] - tri[0]).cross(tri[2] - tri[0]); tri = tri if nrm.dot(d) > 0 else tri[::-1]
                m.face(list(tri), color * r.uniform(0.92, 1.1), [soft] * 3)
    return m


# --- meeple ------------------------------------------------------------------------------------------------------------
def meeple(name="meeple", emblem=None, seed=2):
    """White, so the viewer can tint it with a player's color."""
    m = Model(name, seed)
    half = [(0, 0.36), (0.1, 0.27), (0.2, 0.06), (0.26, 0.0), (0.56, 0.0), (0.63, 0.06), (0.6, 0.18), (0.38, 0.56), (0.36, 0.68), (0.46, 0.72), (0.74, 0.77), (0.83, 0.87), (0.78, 1.0), (0.64, 1.06), (0.36, 1.14), (0.26, 1.2), (0.26, 1.28), (0.31, 1.4), (0.27, 1.57), (0.15, 1.67), (0, 1.7)]
    pts = half + [(-x, y) for x, y in reversed(half[1:-1])]
    smooth = []
    for i in range(len(pts)):  # Two extra points per step along a smooth curve.
        p = [Vector(pts[(i + k) % len(pts)]) for k in (-1, 0, 1, 2)]
        for t in (0, 0.5):
            smooth.append(0.5 * ((2 * p[1]) + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3))
    smooth = [Vector((p.x, max(0, p.y))) for p in smooth]; n = len(smooth)
    out = []
    for i in range(n):
        d = (smooth[(i + 1) % n] - smooth[i - 1]).normalized(); out.append(Vector((d.y, -d.x)))
    depth, radius, steps = 0.23, 0.075, 4
    rings = []
    for k in range(steps + 1):  # Rounded edge from the front face to the side.
        a = k / steps * math.pi / 2
        rings.append((radius * (1 - math.sin(a)), -depth + radius * (1 - math.cos(a)), math.sin(a), -math.cos(a)))
    rings += [(i, -y, o, -f) for i, y, o, f in reversed(rings)]
    P = lambda r_, i: Vector((smooth[i % n].x - out[i % n].x * r_[0], r_[1], smooth[i % n].y - out[i % n].y * r_[0]))
    N = lambda r_, i: Vector((out[i % n].x * r_[2], r_[3], out[i % n].y * r_[2])).normalized()
    base = Vector((0.93, 0.93, 0.93))
    for q, (a, b) in enumerate(zip(rings, rings[1:])):
        edge = 1.0 if q == steps else 1.07
        for i in range(n):
            m.face([P(b, i), P(b, i + 1), P(a, i + 1), P(a, i)], base * edge, [N(b, i), N(b, i + 1), N(a, i + 1), N(a, i)])
    from mathutils.geometry import tessellate_polygon
    for r_, y in ((rings[0], -1), (rings[-1], 1)):
        loop = [P(r_, i) for i in range(n)]
        for t in tessellate_polygon([loop]):
            tri = [loop[i] for i in t]
            if (tri[1] - tri[0]).cross(tri[2] - tri[0]).y * y < 0: tri.reverse()
            m.face(tri, base, [Vector((0, y, 0))] * 3)
    if emblem:  # A raised badge on both sides, dark so it shows on every player color.
        shape = {"circle": [(math.cos(k * math.pi / 12), math.sin(k * math.pi / 12)) for k in range(24)]}[emblem]
        for y in (-1, 1):
            c = Vector((0, y * (depth + 0.012), 0.86)); q = [c + Vector((x * 0.17, 0, z * 0.17)) for x, z in shape]
            if y > 0: q.reverse()
            m.face(q, Vector((0.05, 0.055, 0.05)))
            for k in range(len(q)): m.face([q[k] - Vector((0, y * 0.02, 0)), q[(k + 1) % len(q)] - Vector((0, y * 0.02, 0)), q[(k + 1) % len(q)], q[k]], Vector((0.09, 0.095, 0.09)))
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
KIT = {
    "wall": lambda: wall(), "wall-blocks": lambda: wall("wall-blocks", rough=False),
    "tower": lambda: tower(), "tower-blocks": lambda: tower("tower-blocks", rough=False),
    "house": lambda: house(), "house-shingle": lambda: house("house-shingle", "shingle", 9),
    "tree": lambda: tree(), "tree-smooth": lambda: tree("tree-smooth", False),
    "meeple": lambda: meeple(), "meeple-badge": lambda: meeple("meeple-badge", "circle"),
}
for key, build in KIT.items():
    if ONLY == "all" or key in ONLY.split(","): build().save(*((0.35, 0.5) if key.startswith("meeple") else (0.62, 0.55)))
