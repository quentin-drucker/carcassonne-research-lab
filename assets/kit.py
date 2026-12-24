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


def wall(name, seed, length=0.92):
    """A short piece, two battlements long. Curved walls are chains of these."""
    m = Model(name, seed); h, t = 0.86, 0.34
    course, wide = 0.145, 0.27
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


def tower(name="tower", seed=8):
    m = Model(name, seed); h, r = 1.62, 0.47
    course, wide = 0.15, 0.2   # Flat stones on a round tower must be narrow.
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


# --- buildings ---------------------------------------------------------------------------------------------------------
X, Y = Vector((1, 0, 0)), Vector((0, 1, 0))


def sides(w, d, at=Vector()):
    """The four walls of a w by d building: middle of the foot, direction along the wall, length."""
    return ((at + Vector((0, -d / 2, 0)), X, w), (at + Vector((w / 2, 0, 0)), Y, d), (at + Vector((0, d / 2, 0)), -X, w), (at + Vector((-w / 2, 0, 0)), -Y, d))


def beam(m, at, right, up, w, h):
    m.block(at, right, up, w, h, 0.032, m.vary("timber", 0.12) * 1.12, 0.012, 0.003, 1.5)


def window(m, at, right, w=0.17, h=0.22, shutters=False):
    out = right.cross(UP)
    m.block(at, right, UP, w + 0.07, h + 0.07, 0.03, m.vary("timber", 0.08) * 1.2, 0.012)
    for x in (-1, 1):
        for z in (-1, 1): m.block(at + out * 0.028 + right * (x * w / 4) + UP * (z * h / 4), right, UP, w / 2 - 0.014, h / 2 - 0.014, 0.004, rgb("#3a4a4a", m.r.uniform(0.75, 1.15)), 0.004, brush=1.1)
    if shutters:
        for s in (-1, 1): m.block(at + right * (s * (w / 2 + 0.085)), right, UP, 0.09, h + 0.05, 0.035, m.vary("tree", 0.08) * 0.95, 0.012, 0.002, 1.5)


def door(m, at):
    """Faces -y."""
    m.block(at + UP * 0.21, X, UP, 0.32, 0.42, 0.045, m.vary("stone", 0.05) * 1.05, 0.02)
    for k in range(3): m.block(at + Vector((-0.075 + k * 0.075, -0.043, 0.19)), X, UP, 0.072, 0.35, 0.012, m.vary("timber", 0.12) * 1.35, 0.008, 0.002, 1.4)
    m.box(at + Vector((0, -0.1, 0)), (0.36, 0.17, 0.05), m.vary("stone", 0.05), 0, 0.015, 0.004)


def clay(m):
    return (m.vary("roof", 0.13) if m.r.random() < 0.8 else m.vary("roofDark", 0.1) * 1.15).lerp(DUST, 0.16) * 1.35


def roof(m, w, d, z1, ridge, eave=0.12, over=0.12, at=Vector(), turn=0.0):
    """Rows of curved clay tiles over a w by d building whose walls end at z1. The ridge runs along x, or along y with a quarter turn."""
    spin = Matrix.Rotation(turn, 3, "Z"); RX, RY = spin @ X, spin @ Y
    half = d / 2 + over; ze = z1 - ridge * over / half + 0.02; rl = w + 2 * eave
    run = math.hypot(half, ridge); rows, wide = max(3, round(run / 0.1)), 0.125; step = run / rows
    for s in (-1, 1):
        right = RX * -s; up = (RY * (-s * half) + UP * ridge).normalized(); out = right.cross(up)
        base = at + RY * (s * half) + UP * ze; under = -out * 0.05
        L, R = base - right * rl / 2, base + right * rl / 2
        m.face([L, R, R + up * run, L + up * run], rgb("roofDark", 0.5))
        m.face([R + under, L + under, L + up * run + under, R + up * run + under], rgb("timber", 0.75))
        m.face([L + under, R + under, R, L], rgb("timber", 1.1))
        for row in range(rows):
            x = -rl / 2 - (wide / 2 if row % 2 else 0)
            while x < rl / 2 - 0.01:
                a, b = max(-rl / 2, x), min(rl / 2, x + wide); x += wide
                if b - a < 0.02: continue
                lift = 0.05 + m.r.uniform(-0.008, 0.012); color = clay(m); g = 0.005
                lo, hi = base + up * (row * step - 0.02 + m.r.uniform(-0.012, 0.008)), base + up * ((row + 1) * step + 0.02)
                A, B = lo + right * (a + g) + out * lift, lo + right * (b - g) + out * lift
                C, D = hi + right * (b - g) + out * 0.012, hi + right * (a + g) + out * 0.012
                M, N = (A + B) / 2 + out * 0.026, (C + D) / 2 + out * 0.02
                m.face([A, M, N, D], color * 1.04); m.face([M, B, C, N], color * 0.93)
                m.face([A - out * 0.035, M - out * 0.03, M, A], color * 1.38); m.face([M - out * 0.03, B - out * 0.035, B, M], color * 1.3)
        for e in (-1, 1):  # Barge boards along the gable.
            m.block(base + right * (e * rl / 2) + up * run / 2 - out * 0.012, up * e, out, run, 0.09, 0.02, m.vary("timber", 0.08) * 1.25, 0.012, 0, 1.4)
    n = round(rl / 0.165)
    for k in range(n): m.box(at + RX * (-rl / 2 + (k + 0.5) * rl / n) + UP * (ze + ridge - 0.02), (rl / n - 0.01, 0.13, 0.08), clay(m), turn, 0.035, 0.003)


def cone_roof(m, at, radius, height, n=14):
    """Round tower roof in rings of clay tiles, with a ball on top."""
    rows = round(math.hypot(radius, height) / 0.12)
    for row in range(rows):
        t0, t1 = row / rows, min(1, (row + 1.15) / rows); r0, r1 = radius * (1 - t0), radius * (1 - t1); z0, z1 = height * t0, height * t1
        k_n = max(6, round(n * (1 - t0 * 0.6)))
        for k in range(k_n):
            a, b = (k + row % 2 / 2 + 0.03) * 2 * math.pi / k_n, (k + row % 2 / 2 + 0.97) * 2 * math.pi / k_n; c = (a + b) / 2
            P = lambda q, ang, z, lift: at + Vector(((q + lift) * math.cos(ang), (q + lift) * math.sin(ang), z))
            color = clay(m); A, M, B = P(r0, a, z0, 0.03), P(r0, c, z0, 0.052), P(r0, b, z0, 0.03); C, N, D = P(r1, b, z1, 0.004), P(r1, c, z1, 0.016), P(r1, a, z1, 0.004)
            m.face([A, M, N, D], color); m.face([M, B, C, N], color * 0.95)
            down = Vector((0, 0, -0.035)); m.face([A + down, M + down, M, A], color * 1.35); m.face([M + down, B + down, B, M], color * 1.35)
    ring = [at + Vector((radius * math.cos(k * 2 * math.pi / n), radius * math.sin(k * 2 * math.pi / n), 0)) for k in range(n)]
    m.face(ring[::-1], rgb("timber", 0.7))
    for k in range(n): m.face([ring[k], ring[(k + 1) % n], at + UP * height], rgb("roofDark", 0.5))   # Behind the gaps.
    m.box(at + UP * (height - 0.03), (0.07, 0.07, 0.12), m.vary("timber", 0.05) * 1.3, 0, 0.02)


def chimney(m, x, y, z, top):
    m.box((x, y, z), (0.2, 0.2, top - z), rgb("stone", 0.55), 0, 0.01)
    for mid, right, w in sides(0.2, 0.2, Vector((x, y, z))): courses(m, lambda s, h: (mid + right * (s - w / 2) + UP * h, right), w, top - z, 0.085, 0.13, proud=(0.012, 0.022))
    m.box((x, y, top - 0.01), (0.27, 0.27, 0.05), m.vary("stone", 0.05) * 1.1, 0, 0.015, bottom=True)
    m.box((x, y, top + 0.04), (0.11, 0.11, 0.1), clay(m), 0, 0.02)


def house(name="house", seed=4):
    """Two floors, the upper one jutting out on beams. The roof ridge runs along x."""
    m = Model(name, seed)
    lw, ld, lh = 1.12, 0.8, 0.52       # Lower floor.
    uw, ud, uh = 1.24, 0.96, 0.5       # Upper floor.
    plaster = lambda: m.vary("plaster", 0.035)
    for mid, right, w in sides(lw, ld):
        m.face([mid - right * w / 2, mid + right * w / 2, mid + right * w / 2 + UP * lh, mid - right * w / 2 + UP * lh], plaster() * 0.95)
        courses(m, lambda s, z: (mid + right * (s - w / 2) + UP * z, right), w, 0.2, 0.1, 0.19)
        for x in (-w / 2 + 0.035, w / 2 - 0.035): beam(m, mid + right * x + UP * (0.2 + (lh - 0.2) / 2), right, UP, 0.07, lh - 0.2)
    z0 = lh + 0.07; z1 = z0 + uh; ridge = 0.62
    m.box((0, 0, lh), (uw - 0.03, ud - 0.03, 0.08), rgb("timber", 0.8), 0, 0.01, bottom=True)
    for k in range(6):  # Beam ends below the upper floor.
        for s in (-1, 1): m.box((-uw / 2 + 0.12 + k * (uw - 0.24) / 5, s * (ud / 2 - 0.03), lh - 0.02), (0.075, 0.12, 0.08), m.vary("timber", 0.12) * 1.15, 0, 0.012, bottom=True)
    timbered(m, uw, ud, z0, z1, ridge)
    window(m, Vector((0, -ud / 2, z0 + 0.25)), X, 0.2)
    window(m, Vector((-0.24, -ld / 2, 0.36)), X, shutters=True)
    window(m, Vector((0.05, ud / 2, z0 + 0.25)), -X, 0.2)
    window(m, Vector((uw / 2, 0.2, z0 + 0.25)), Y, 0.14, 0.2); window(m, Vector((-uw / 2, -0.2, z0 + 0.25)), -Y, 0.14, 0.2)
    door(m, Vector((0.22, -ld / 2, 0)))
    roof(m, uw, ud, z1, ridge)
    chimney(m, 0.34, 0.16, z1 + 0.2, z1 + 0.82)
    return m


def timbered(m, w, d, z0, z1, ridge, over=0.12, braces=True):
    """Plaster walls in a timber frame, with gables."""
    h = z1 - z0; high = ridge * d / (d + 2 * over)
    for mid, right, n in sides(w, d):
        a, b = mid - right * n / 2, mid + right * n / 2
        m.face([a + UP * z0, b + UP * z0, b + UP * z1, a + UP * z1], m.vary("plaster", 0.035))
        for z in (z0 + 0.03, z1 - 0.03): beam(m, mid + UP * z, right, UP, n + 0.05, 0.075)
        long = n == w
        for x in [-n / 2 + 0.035, n / 2 - 0.035] + ([-0.2, 0.2] if long else [0]): beam(m, mid + right * x + UP * (z0 + h / 2), right, UP, 0.07, h - 0.1)
        for s in ((-1, 1) if long and braces else ()):  # Braces.
            up = (right * (s * 0.24) + UP * 0.33).normalized()
            beam(m, mid + right * (s * (n / 2 - 0.22)) + UP * (z0 + h / 2), up.cross(right.cross(UP)), up, 0.055, h * 0.84)
    for s in (-1, 1):
        p = [Vector((s * w / 2, -d / 2, z1)), Vector((s * w / 2, d / 2, z1)), Vector((s * w / 2, 0, z1 + high))]
        m.face(p if s > 0 else [p[1], p[0], p[2]], m.vary("plaster", 0.035))
        beam(m, Vector((s * w / 2, 0, z1 + high * 0.44)), Y * s, UP, 0.065, high * 0.82)
        beam(m, Vector((s * w / 2, 0, z1 + high * 0.38)), Y * s, UP, d * 0.52, 0.06)


def cottage(name="cottage", seed=11):
    """One low floor on a stone foot, with a lean-to shed."""
    m = Model(name, seed); w, d, z1, ridge = 1.3, 0.78, 0.56, 0.6
    for mid, right, n in sides(w, d): courses(m, lambda s, z: (mid + right * (s - n / 2) + UP * z, right), n, 0.14, 0.14, 0.2)
    timbered(m, w, d, 0.12, z1, ridge, braces=False)
    door(m, Vector((-0.02, -d / 2 - 0.02, 0)))
    window(m, Vector((0.41, -d / 2, 0.36)), X, 0.15, 0.17); window(m, Vector((-0.41, -d / 2, 0.36)), X, 0.15, 0.17)
    window(m, Vector((0, d / 2, 0.36)), -X, 0.16, 0.18); window(m, Vector((w / 2, -0.19, 0.36)), Y, 0.13, 0.17)
    roof(m, w, d, z1, ridge)
    chimney(m, -0.4, 0.14, z1 + 0.2, z1 + 0.74)
    for k in range(3): m.box((w / 2 + 0.17, 0.05 + k * 0.1, 0), (0.24, 0.085, 0.085), m.vary("timber", 0.15) * 1.6, 0, 0.03, 0.004)   # Firewood.
    for k in range(2): m.box((w / 2 + 0.17, 0.1 + k * 0.1, 0.085), (0.24, 0.085, 0.085), m.vary("timber", 0.15) * 1.6, 0, 0.03, 0.004)
    return m


def masonry(m, w, d, h, at=Vector(), course=0.13, wide=0.24, stone="stone"):
    for mid, right, n in sides(w, d, at):
        m.face([mid - right * n / 2, mid + right * n / 2, mid + right * n / 2 + UP * h, mid - right * n / 2 + UP * h], rgb(stone, 0.5))
        courses(m, lambda s, z: (mid + right * (s - n / 2) + UP * z, right), n, h, course, wide, stone, proud=(0.02, 0.036))


def arch(m, at, right, w, h, depth=0.06, fill=None, stones=7):
    """A round-topped opening framed with stones. `at` is the middle of its foot."""
    out = right.cross(UP); r = w / 2; spring = h - r; fill = fill or rgb("#33413f", 0.8)
    top = [Vector((r * math.cos(k * math.pi / 8), 0, spring + r * math.sin(k * math.pi / 8))) for k in range(9)]
    m.face([at + out * 0.045 + right * p.x + UP * p.z for p in [Vector((-r, 0, 0)), Vector((r, 0, 0))] + top], fill)
    n = max(1, round(spring / 0.13))
    for s in (-1, 1):
        for k in range(n): m.block(at + right * (s * (r + 0.035)) + UP * ((k + 0.5) * spring / n), right, UP, 0.08, spring / n - 0.008, depth, m.vary("plaster", 0.07) * 0.85, 0.012, 0.002)
    for k in range(stones):
        a = (k + 0.5) * math.pi / stones; u = right * math.cos(a) + UP * math.sin(a)
        m.block(at + UP * spring + u * (r + 0.04), u.cross(out), u, (r + 0.04) * math.pi / stones - 0.006, 0.09, depth + 0.012, m.vary("plaster", 0.07) * 0.88, 0.012, 0.002)


def monastery(name="monastery", seed=21):
    """A chapel with a bell tower and a small side wing. About 3.6 wide."""
    m = Model(name, seed)
    w, d, h, ridge = 2.2, 1.12, 1.08, 0.92
    masonry(m, w, d, h, Vector((0.35, 0, 0)), stone="plaster")
    for s in (-1, 1):  # Gables.
        x = 0.35 + s * w / 2; high = ridge * d / (d + 0.24); p = [Vector((x, -d / 2, h)), Vector((x, d / 2, h)), Vector((x, 0, h + high))]
        m.face(p if s > 0 else [p[1], p[0], p[2]], m.vary("plaster", 0.03) * 0.92)
    for x in (-0.3, 0.32, 0.94):
        for s, right in ((-1, X), (1, -X)):
            arch(m, Vector((x, s * d / 2, 0.36)), right, 0.2, 0.52)
    for x in (0.01, 0.63, 1.25):  # Buttresses.
        for s in (-1, 1):
            m.box((x, s * (d / 2 + 0.08), 0), (0.15, 0.2, 0.62), m.vary("plaster", 0.06) * 0.85, 0, 0.025, 0.004)
            m.box((x, s * (d / 2 + 0.05), 0.62), (0.17, 0.15, 0.1), clay(m), 0, 0.03)
    arch(m, Vector((0.35 + w / 2, 0, 0.55)), Y, 0.34, 0.72, 0.07)
    roof(m, w, d, h, ridge, 0.1, 0.12, Vector((0.35, 0, 0)))
    tx, tw, th = -1.12, 0.86, 2.15   # Bell tower.
    masonry(m, tw, tw, th, Vector((tx, 0, 0)), stone="plaster")
    for mid, right, n in sides(tw, tw, Vector((tx, 0, 0))):
        for x in (-0.15, 0.15): arch(m, mid + right * x + UP * 1.52, right, 0.17, 0.42, 0.055, rgb("timber", 0.25), 5)
        m.block(mid + UP * 1.38, right, UP, n + 0.08, 0.075, 0.07, m.vary("plaster", 0.04) * 0.95, 0.018)
        m.block(mid + UP * (th - 0.03), right, UP, n + 0.1, 0.1, 0.09, m.vary("plaster", 0.04) * 0.98, 0.02)
    arch(m, Vector((tx, -tw / 2, 0)), X, 0.32, 0.6, 0.075, rgb("timber", 1.15))
    m.box((tx, -tw / 2 - 0.16, 0), (0.56, 0.26, 0.06), m.vary("stone", 0.05), 0, 0.02, 0.004)
    pyramid(m, Vector((tx, 0, th + 0.02)), tw / 2 + 0.1, 0.95)
    m.box((tx, 0, th + 0.9), (0.035, 0.035, 0.32), rgb("timber", 0.7), 0, 0.006); m.box((tx, 0, th + 1.07), (0.16, 0.035, 0.035), rgb("timber", 0.7), 0, 0.006, bottom=True)
    wx, wy, ww, wd, wh = 0.75, 0.98, 1.05, 0.78, 0.55   # Side wing.
    masonry(m, ww, wd, wh, Vector((wx, wy, 0)), stone="plaster")
    s = 1; p = [Vector((wx - ww / 2, wy + wd / 2, wh)), Vector((wx + ww / 2, wy + wd / 2, wh)), Vector((wx, wy + wd / 2, wh + 0.42))]
    m.face(p[::-1], m.vary("plaster", 0.03) * 0.92)
    window(m, Vector((wx + ww / 2, wy + 0.05, 0.33)), Y, 0.16, 0.2); window(m, Vector((wx, wy + wd / 2, 0.33)), -X, 0.16, 0.2)
    roof(m, wd, ww, wh, 0.52, 0.1, 0.12, Vector((wx, wy, 0)), math.pi / 2)
    return m


def pyramid(m, at, half, height):
    """A four-sided clay roof."""
    rows = round(math.hypot(half, height) / 0.1)
    for turn in range(4):
        spin = Matrix.Rotation(turn * math.pi / 2, 3, "Z"); right, back = spin @ X, spin @ Y
        slope = (back * half + UP * height).normalized(); out = right.cross(slope); run = math.hypot(half, height); foot = at - back * half
        m.face([foot - right * half, foot + right * half, at + UP * height], rgb("roofDark", 0.5))
        for row in range(rows):
            lo, hi = row / rows, min(1, (row + 1.2) / rows); wide = 0.125
            x = -half - (wide / 2 if row % 2 else 0)
            while x < half:
                a, b = x, x + wide; x += wide
                # Tiles are cut along the corner ridges.
                a0, b0, a1, b1 = (max(-half * (1 - t), min(half * (1 - t), v)) for t, v in ((lo, a), (lo, b), (hi, a), (hi, b)))
                if b0 - a0 < 0.015: continue
                color = clay(m); q = lambda v, t, lift: foot + right * v + slope * (run * t) + out * lift
                A, B, C, D = q(a0 + 0.004, lo, 0.05), q(b0 - 0.004, lo, 0.05), q(b1, hi, 0.012), q(a1, hi, 0.012); M, N = (A + B) / 2 + out * 0.024, (C + D) / 2 + out * 0.012
                m.face([A, M, N, D], color); m.face([M, B, C, N], color * 0.94)
                m.face([A - out * 0.035, M - out * 0.03, M, A], color * 1.35); m.face([M - out * 0.03, B - out * 0.035, B, M], color * 1.3)
        edge = (at + UP * height) - (foot + right * half); u = edge.normalized(); n = round(edge.length / 0.15)
        o = (out + (Matrix.Rotation(math.pi / 2, 3, "Z") @ out)).normalized()
        for k in range(n): m.block(foot + right * half + u * ((k + 0.5) * edge.length / n) + o * 0.025, u.cross(o), u, 0.1, edge.length / n - 0.008, 0.055, clay(m), 0.025)
    m.face([at + Vector((x * half, y * half, 0)) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))], rgb("timber", 0.7))


def gate(name="gate", seed=31):
    """Two round towers with clay roofs around an open archway. The road runs through along y."""
    m = Model(name, seed); r, h, cx = 0.36, 1.5, 0.88; n = 16; bh, bd = 1.2, 0.56; gap, spring = 0.44, 0.4
    for s in (-1, 1):
        c = Vector((s * cx, 0, 0)); ring = lambda k, z, q=r: c + Vector((q * math.cos(k * 2 * math.pi / n), q * math.sin(k * 2 * math.pi / n), z))
        for k in range(n): m.face([ring(k, 0), ring(k + 1, 0), ring(k + 1, h), ring(k, h)], rgb("stone", 0.5))
        courses(m, lambda d, z: (c + Vector((r * math.cos(d / r), r * math.sin(d / r), z)), Vector((-math.sin(d / r), math.cos(d / r), 0))), 2 * math.pi * r, h, 0.15, 0.19, spread=(0.85, 1.15))
        for a in (-math.pi / 2, math.pi / 2):
            m.block(c + Vector((0, math.sin(a) * (r + 0.03), 0.95)), Vector((-math.sin(a), 0, 0)), UP, 0.07, 0.3, 0.02, rgb("timber", 0.22), 0.004, brush=1)
        for k in range(12):
            a = (k + 0.5) * math.pi / 6; m.box(c + Vector((0.4 * math.cos(a), 0.4 * math.sin(a), h - 0.13)), (0.14, 0.09, 0.13), m.vary("stone", 0.09), a, 0.022, 0, bottom=True)
        cone_roof(m, c + UP * h, 0.52, 0.92)
    # The arch: a front and a back face with stones, and a vault between them.
    curve = [(gap * math.cos(k * math.pi / 10), spring + gap * math.sin(k * math.pi / 10)) for k in range(11)]
    for s, right in ((-1, X), (1, -X)):
        o = Vector((0, s * bd / 2, 0)); P = lambda x, z: o + right * x + UP * z
        for (x0, z0), (x1, z1) in zip(curve, curve[1:]): m.face([P(x0, z0), P(x0, bh), P(x1, bh), P(x1, z1)], rgb("stone", 0.5))
        for t in (-1, 1):  # The wall beside the opening, into the tower.
            q = [P(t * gap, 0), P(t * 0.62, 0), P(t * 0.62, bh), P(t * gap, bh)]; m.face(q if t > 0 else q[::-1], rgb("stone", 0.5))
        near = lambda a, b: 0 if a < 0.6 < b else min(abs(a - 0.6), abs(b - 0.6))
        skip = lambda a, b, z: math.hypot(near(a, b), max(0, z - 0.07 - spring)) < gap + 0.06
        courses(m, lambda d, z: (P(d - 0.6, z), right), 1.2, bh, 0.145, 0.24, skip=skip)
        for k in range(9):
            a = (k + 0.5) * math.pi / 9; u = right * math.cos(a) + UP * math.sin(a); at = o + UP * spring + u * (gap + 0.065)
            m.block(at, u.cross(right.cross(UP)), u, (gap + 0.065) * math.pi / 9 - 0.008, 0.14, 0.075, m.vary("stone", 0.07) * 1.22, 0.018, 0.002)
        for t in (-1, 1):
            for z in (0.07, 0.2, 0.33): m.block(o + right * (t * (gap + 0.06)) + UP * z, right, UP, 0.13, 0.122, 0.07, m.vary("stone", 0.07) * 1.22, 0.018, 0.002)
        for x in (-0.36, 0, 0.36): m.box(o + Vector((x, -s * 0.075, bh + 0.07)), (0.24, 0.14, 0.22), m.vary("stone", 0.1), 0, 0.026, 0.005); m.box(o + Vector((x, -s * 0.075, bh + 0.28)), (0.27, 0.17, 0.045), m.vary("stone", 0.06) * 1.1, 0, 0.016, bottom=True)
    for (x0, z0), (x1, z1) in zip([(gap, 0)] + curve, curve + [(-gap, 0)]):
        m.face([Vector((x0, -bd / 2, z0)), Vector((x1, -bd / 2, z1)), Vector((x1, bd / 2, z1)), Vector((x0, bd / 2, z0))], m.vary("stone", 0.06) * 0.72)
    m.box((0, 0, bh), (1.1, bd + 0.1, 0.07), m.vary("stone", 0.05), 0, 0.018, 0, bottom=True)
    for k in range(5): m.box((-0.24 + k * 0.12, 0, spring + 0.24), (0.035, 0.035, 0.32), rgb("timber", 0.6), 0, 0.008, bottom=True)   # Raised portcullis.
    m.box((0, 0, spring + 0.29), (0.56, 0.04, 0.04), rgb("timber", 0.6), 0, 0.008, bottom=True)
    return m


def keep(name="keep", seed=61):
    """Marks a city with a pennant: a square keep with four turrets and a banner. About 2 wide."""
    m = Model(name, seed); w, h, r = 1.2, 1.75, 0.27; n = 12
    masonry(m, w, w, h, course=0.15, wide=0.25)
    m.box((0, 0, h), (w + 0.08, w + 0.08, 0.07), m.vary("stone", 0.05), 0, 0.02, 0, bottom=True)
    for mid, right, _ in sides(w, w):
        for x in (-0.2, 0.2):
            window(m, mid + right * x + UP * 1.15, right, 0.13, 0.24)
            m.box(mid + right * x + UP * (h + 0.06) - right.cross(UP) * 0.06, (0.22, 0.22, 0.2), m.vary("stone", 0.1), 0, 0.026, 0.005)
    arch(m, Vector((0, -w / 2, 0)), X, 0.34, 0.58, 0.075, rgb("timber", 1.15))
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = Vector((sx * w / 2, sy * w / 2, 0)); top = h + 0.38; ring = lambda k, z: c + Vector((r * math.cos(k * 2 * math.pi / n), r * math.sin(k * 2 * math.pi / n), z))
            for k in range(n): m.face([ring(k, 0), ring(k + 1, 0), ring(k + 1, top), ring(k, top)], rgb("stone", 0.5))
            courses(m, lambda d, z: (c + Vector((r * math.cos(d / r), r * math.sin(d / r), z)), Vector((-math.sin(d / r), math.cos(d / r), 0))), 2 * math.pi * r, top, 0.16, 0.18, spread=(0.9, 1.1), proud=(0.02, 0.035))
            cone_roof(m, c + UP * top, 0.38, 0.66, 11)
    m.box((0, 0, h), (0.06, 0.06, 1.5), rgb("timber", 1.2), 0, 0.012)
    wave = [Vector((0.03 + k * 0.12, 0.05 * math.sin(k * 1.3), 0)) for k in range(7)]
    for k, (a, b) in enumerate(zip(wave, wave[1:])):  # Banner, visible from both sides.
        cut = lambda j: 0.1 * max(0, j - 4) / 2
        q = [a + UP * (h + 0.98 + cut(k)), b + UP * (h + 0.98 + cut(k + 1)), b + UP * (h + 1.46 - cut(k + 1)), a + UP * (h + 1.46 - cut(k))]
        color = rgb("roofDark", 1.25 + 0.25 * math.cos(k * 1.3)); m.face(q, color); m.face([p + Vector((0, 0.012, 0)) for p in q[::-1]], color)
    return m


def crossing(name="crossing", seed=67):
    """A round dirt square with a roofed well, where roads end. 2 wide."""
    m = Model(name, seed); n = 36; rings = [(0.0, 0.05, 1.04), (0.5, 0.05, 1.0), (0.85, 0.047, 0.98), (1.0, 0.004, 0.82)]
    for (r0, z0, l0), (r1, z1, l1) in zip(rings, rings[1:]):
        for k in range(n):
            P = lambda q, z, j: Vector((q * math.cos(j * 2 * math.pi / n), q * math.sin(j * 2 * math.pi / n), z))
            q = [P(r0, z0, k), P(r1, z1, k), P(r1, z1, k + 1), P(r0, z0, k + 1)]
            m.face(q[1:] if r0 == 0 else q, m.vary("road", 0.05) * ((l0 + l1) / 2), [UP] * (3 if r0 == 0 else 4))
    r = 0.25
    for z in range(3):
        for k in range(9):
            a = (k + z % 2 / 2) * 2 * math.pi / 9
            m.box((r * math.cos(a), r * math.sin(a), 0.04 + z * 0.1), (0.1, 0.165, 0.092), m.vary("stone", 0.13) * 1.12, a, 0.022, 0.004)
    m.face([Vector((0.2 * math.cos(k * math.pi / 6), 0.2 * math.sin(k * math.pi / 6), 0.25)) for k in range(12)], rgb("#2c4a52", 0.7))
    for s in (-1, 1): m.box((s * 0.3, 0, 0.04), (0.06, 0.06, 0.72), m.vary("timber", 0.1) * 1.4, 0, 0.012)
    m.box((0, 0, 0.6), (0.6, 0.05, 0.05), m.vary("timber", 0.1) * 1.4, 0, 0.012, bottom=True)
    m.box((0.02, 0, 0.4), (0.09, 0.09, 0.09), m.vary("timber", 0.1) * 1.1, 0.3, 0.015, bottom=True)
    roof(m, 0.62, 0.36, 0.74, 0.26, 0.06, 0.08)
    return m


# --- roads and fences --------------------------------------------------------------------------------------------------
def road(name, bend, seed):
    """A dirt road 0.8 wide from a tile's edge: straight to the middle (5 long, along x), or a quarter bend of radius 5."""
    m = Model(name, seed); half = 0.4; n = 30 if bend else 20
    def place(t, off):
        if not bend: return Vector((5 * t, off, 0))
        a = t * math.pi / 2; return Vector(((5 + off) * math.cos(a), (5 + off) * math.sin(a), 0))
    length = 5 * math.pi / 2 if bend else 5
    # Height and brightness across: soft edge, wheel ruts, grassy middle. Ends match, so pieces join.
    across = [(-0.4, 0.0, 0.8), (-0.33, 0.03, 0.98), (-0.23, 0.022, 0.86), (-0.14, 0.036, 1.02), (0, 0.044, 1.08), (0.14, 0.036, 1.02), (0.23, 0.022, 0.86), (0.33, 0.03, 0.98), (0.4, 0.0, 0.8)]
    wander = [[0 if i in (0, n) else m.r.uniform(-1, 1) for _ in across] for i in range(n + 1)]
    P = lambda i, j: place(i / n, across[j][0] + wander[i][j] * (0.022 if j in (0, len(across) - 1) else 0.008)) + UP * (across[j][1] + 0.004 + wander[i][j] * 0.003 * (0 < j < len(across) - 1))
    for i in range(n):
        for j in range(len(across) - 1):
            q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]
            if (q[1] - q[0]).cross(q[2] - q[0]).z < 0: q.reverse()
            m.face(q, m.vary("road", 0.05) * ((across[j][2] + across[j + 1][2]) / 2), [UP] * 4)
    for _ in range(int(length * 7)):  # Stones along the edge, a few on the road.
        t = m.r.uniform(0.02, 0.98); side = m.r.choice((-1, 1)); off = side * (m.r.uniform(0.38, 0.47) if m.r.random() < 0.8 else m.r.uniform(0, 0.3)); s = m.r.uniform(0.035, 0.1) * (1 if abs(off) > 0.36 else 0.5)
        m.box(place(t, off) - UP * 0.01 + UP * (0.03 if abs(off) < 0.36 else 0), (s, s * m.r.uniform(0.7, 1), s * 0.62), m.vary("stone", 0.14) * 1.1, m.r.uniform(0, 3), s * 0.28, s * 0.08)
    return m


def fence(name="fence", seed=41):
    """1.2 long along x."""
    m = Model(name, seed)
    for x in (-0.58, -0.2, 0.2, 0.58):
        lean = Matrix.Rotation(m.r.uniform(-0.05, 0.05), 4, "X") @ Matrix.Rotation(m.r.uniform(-0.05, 0.05), 4, "Y")
        m.box((x, 0, -0.02), (0.065, 0.065, m.r.uniform(0.36, 0.42)), m.vary("timber", 0.12) * 1.5, m.r.uniform(-0.2, 0.2), 0.016, 0.004, tilt=lean)
    for z in (0.12, 0.26):
        for x in (-0.39, 0, 0.39): m.box((x, -0.042, z + m.r.uniform(-0.012, 0.012)), (0.42, 0.03, 0.055), m.vary("timber", 0.14) * 1.7, 0, 0.01, 0.005, bottom=True, tilt=Matrix.Rotation(m.r.uniform(-0.05, 0.05), 4, "Y"))
    return m


# --- plants ------------------------------------------------------------------------------------------------------------
def trunk(m, path, n=7):
    for (x0, y0, a, ra), (x1, y1, b, rb) in zip(path, path[1:]):
        q = lambda k, x, y, z, w: Vector((x + w * math.cos(k * 2 * math.pi / n), y + w * math.sin(k * 2 * math.pi / n), z))
        for k in range(n): m.face([q(k, x0, y0, a, ra), q(k + 1, x0, y0, a, ra), q(k + 1, x1, y1, b, rb), q(k, x1, y1, b, rb)], m.vary("timber", 0.18) * 1.35)


def foliage(m, clumps, middle, low, high, density=2500, size=(0.034, 0.056), light="treeLight", squash=1.0):
    """Separate leaves lying on round clumps. Darker below, brushed lighter on top."""
    import bmesh
    r = m.r; middle = Vector(middle); S = Vector((1, 1, squash))
    tone = lambda p, name: m.vary(name, 0.1) * (0.74 + 0.5 * max(0, min(1, (p.z - low) / (high - low))))
    hidden = lambda p, me, f: p.z < 0 or any((p - Vector(o[:3])).length < o[3] * f for o in clumps if o is not me)
    for me in clumps:
        c, cr = Vector(me[:3]), me[3]; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=cr * 0.86)
        for f in bm.faces:
            pts = [c + v.co * S for v in f.verts]
            if all(hidden(p, me, 0.8) for p in pts): continue
            mid = sum(pts, Vector()) / 3
            m.face(pts, tone(mid, "tree") * 0.62, [((p - c).normalized() * 0.7 + (p - middle).normalized() * 0.3).normalized() for p in pts])
        bm.free()
        for k in range(int(density * cr * cr)):
            z = r.uniform(-0.75, 1); a = r.uniform(0, 2 * math.pi); q = math.sqrt(1 - z * z); d = Vector((q * math.cos(a), q * math.sin(a), z))
            p = c + d * S * cr * r.uniform(0.86, 1.04)
            if hidden(p, me, 0.84): continue
            t = d.cross(UP); t = (t if t.length > 0.1 else d.cross(X)).normalized(); t = Matrix.Rotation(r.uniform(0, 6.28), 3, d) @ t; b = d.cross(t)
            s = r.uniform(*size); tip = p + t * s * 1.25 + d * s * r.uniform(0.0, 0.5); tail = p - t * s * 0.9 - d * s * 0.25
            left, right = p + b * s * 0.72, p - b * s * 0.72
            soft = ((p - c).normalized() * 0.6 + (p - middle).normalized() * 0.4).normalized()
            color = tone(p, light if r.random() < 0.45 else "tree") * 1.12
            for tri in ((tail, right, tip), (tail, tip, left)):
                m.face(list(tri if (tri[1] - tri[0]).cross(tri[2] - tri[0]).dot(d) > 0 else tri[::-1]), color * r.uniform(0.92, 1.1), [soft] * 3)


def tree(name="tree", seed=6):
    m = Model(name, seed)
    trunk(m, [(0, 0, 0, 0.13), (0.01, 0, 0.1, 0.085), (0.03, 0.01, 0.35, 0.065), (0.0, 0.02, 0.62, 0.055)])
    foliage(m, [(0, 0, 1.02, 0.4), (0.27, 0.06, 0.82, 0.29), (-0.25, 0.13, 0.86, 0.3), (0.04, -0.27, 0.8, 0.28), (-0.12, -0.12, 1.24, 0.26), (0.13, 0.22, 1.1, 0.27), (-0.2, -0.24, 0.92, 0.22)], (0, 0, 0.95), 0.55, 1.45)
    return m


def tree_tall(name="tree-tall", seed=17):
    """A slim poplar."""
    m = Model(name, seed)
    trunk(m, [(0, 0, 0, 0.1), (0, 0, 0.1, 0.065), (0.01, 0, 0.45, 0.05)])
    foliage(m, [(0, 0, 0.55, 0.22), (0.02, 0.01, 0.82, 0.26), (-0.02, 0, 1.12, 0.25), (0.01, -0.01, 1.4, 0.2), (0, 0.01, 1.64, 0.13)], (0, 0, 1.0), 0.35, 1.7)
    return m


def tree_small(name="tree-small", seed=23):
    m = Model(name, seed)
    trunk(m, [(0, 0, 0, 0.085), (0.01, 0, 0.08, 0.055), (-0.01, 0.01, 0.4, 0.04)])
    foliage(m, [(0, 0, 0.64, 0.27), (0.17, -0.05, 0.54, 0.18), (-0.15, 0.08, 0.56, 0.19), (0.02, 0.1, 0.8, 0.17)], (0, 0, 0.6), 0.36, 0.95)
    return m


def bush(name="bush", seed=29):
    m = Model(name, seed)
    foliage(m, [(0, 0, 0.14, 0.21), (0.2, 0.05, 0.1, 0.15), (-0.18, -0.03, 0.11, 0.16), (0.04, -0.14, 0.09, 0.13)], (0, 0, 0), 0.02, 0.34)
    return m


def hedge(name="hedge", seed=37):
    """1.2 long along x, clipped."""
    m = Model(name, seed)
    foliage(m, [(-0.5 + k * 0.2, m.r.uniform(-0.015, 0.015), 0.14, 0.17 + m.r.uniform(-0.01, 0.015)) for k in range(6)], (0, 0, 0.05), 0.02, 0.34, density=2600)
    return m


def blades(m, at, count, spread, height, names, light=1.3):
    for _ in range(count):
        a = m.r.uniform(0, 6.28); p = at + Vector((m.r.uniform(-spread, spread), m.r.uniform(-spread, spread), 0)); h = height * m.r.uniform(0.7, 1.25)
        side = Vector((math.cos(a), math.sin(a), 0)) * h * 0.13; tip = p + UP * h + Vector((m.r.uniform(-1, 1), m.r.uniform(-1, 1), 0)) * h * 0.35
        color = m.vary(m.r.choice(names), 0.12) * light
        for q in ([p - side, p + side, tip], [p + side, p - side, tip]): m.face(q, color, [UP] * 3)


def tuft(name="tuft", seed=71):
    m = Model(name, seed); blades(m, Vector(), 7, 0.045, 0.13, ("grassLight", "treeLight", "grass"), 1.05); return m


def crops(name="crops", seed=73):
    """A small plowed plot, 2.4 by 1.6, with rows of grain and greens along x."""
    m = Model(name, seed); w, d, rows = 2.4, 1.6, 8
    m.box((0, 0, -0.02), (w, d, 0.05), rgb("soil", 0.95), 0, 0.02)
    for k in range(rows):
        y = -d / 2 + (k + 0.5) * d / rows
        m.box((0, y, 0.02), (w - 0.1, 0.11, 0.045), m.vary("soil", 0.08) * 1.15, 0, 0.03)
        for i in range(26): blades(m, Vector((-w / 2 + 0.1 + i * (w - 0.2) / 25, y, 0.06)), 3, 0.03, 0.2 if k % 2 else 0.12, ("crop",) if k % 2 else ("tree", "treeLight"), 1.35)
    return m


# --- meeple ------------------------------------------------------------------------------------------------------------
def meeple(name="meeple", seed=2):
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
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
KIT = {
    "wall-1": lambda: wall("wall-1", 3), "wall-2": lambda: wall("wall-2", 5), "tower": tower, "gate": gate,
    "house": house, "cottage": cottage, "monastery": monastery,
    "road": lambda: road("road", False, 51), "road-bend": lambda: road("road-bend", True, 52), "fence": fence,
    "tree": tree, "tree-tall": tree_tall, "tree-small": tree_small, "bush": bush, "hedge": hedge,
    "keep": keep, "crossing": crossing, "crops": crops, "tuft": tuft, "meeple": meeple,
}
for key, build in KIT.items():
    if ONLY == "all" or key in ONLY.split(","): build().save(*((0.35, 0.5) if key == "meeple" else (0.62, 0.55)))
