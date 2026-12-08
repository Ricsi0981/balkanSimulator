"""Builds the dressed NPCs from the Quaternius CC0 base bodies.
blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_people.py [-- id ...]
Bodies are shaped and dressed in the T-pose (Z up, facing -Y); bones are never moved,
so every clip in public/assets/anims keeps working."""
import bpy, bmesh, sys, math, os
import numpy as np
from mathutils import Vector, noise
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
P = os.path.join(ROOT, 'public', 'assets', 'people')
gauss = lambda d, s: math.exp(-(d / s) ** 2)
def smooth01(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
def material(name, hexc, rough=.85, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(hexc); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m

def load(f):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(P, f + '.glb'))
    new = [o for o in bpy.data.objects if o not in old]
    for o in [o for o in new if o.type == 'MESH' and not o.parent]: bpy.data.objects.remove(o)  # importer's bone icon
    live = set(bpy.data.objects)
    return [o for o in new if o in live]

def coords(o):
    a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def setco(o, a): o.data.vertices.foreach_set('co', a.ravel()); o.data.update()
def normals(o):
    o.data.update(); return np.array([v.normal for v in o.data.vertices])
def relax(o, n, mask=None, keep=True):
    """Laplacian smooth. Seam duplicates must be welded first; hems only slide along themselves."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    ea, eb = [], []
    edge = {v.index for v in bm.verts if v.is_boundary}
    for e in bm.edges:
        i, j = e.verts[0].index, e.verts[1].index
        for x, y in ((i, j), (j, i)):
            if x in edge and not e.is_boundary: continue
            ea.append(x); eb.append(y)
    bm.free(); a = coords(o); ea = np.array(ea); eb = np.array(eb); m = np.ones(len(a)) if mask is None else mask
    cnt = np.maximum(np.bincount(ea, minlength=len(a)), 1)[:, None]
    for _ in range(n):
        for f in ((.5, -.515) if keep else (.5,)):  # Taubin: smooths muscles away without thinning the limbs
            s = np.zeros_like(a); np.add.at(s, ea, a[eb]); s = np.where(np.bincount(ea, minlength=len(a))[:, None] > 0, s / cnt, a); a += (s - a) * f * m[:, None]
    setco(o, a)
def weld(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
def weights(o, names):
    idx = {o.vertex_groups[n].index for n in names if n in o.vertex_groups}
    return np.array([min(1, sum(g.weight for g in v.groups if g.group in idx)) for v in o.data.vertices])

def cut(src, name, mat, planes, n=6, off=.012, wrinkle=.003, rim=.012, keep=False, stripe=None, fit=None):
    """A garment: copy the body, clip with planes (point, normal: the normal's side is removed), smooth, push out."""
    o = src.copy(); o.data = src.data.copy(); o.name = name; bpy.context.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(mat)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces: f.material_index = 0; f.smooth = True
    for co, no in planes:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bm.to_mesh(o.data); bm.free()
    if len(o.data.vertices) == 0: raise RuntimeError(name + ': everything was clipped')
    relax(o, n, keep=keep); a = coords(o); nm = normals(o)
    for i, v in enumerate(a):
        d = off(v) if callable(off) else off
        d += wrinkle * noise.noise(Vector((v[0] * 14, v[1] * 14, v[2] * 26)))
        a[i] += nm[i] * d
    setco(o, a)
    if fit: fit(o)
    bm = bmesh.new(); bm.from_mesh(o.data)
    if stripe:  # straight edges first, then colour the band between them
        mat2, y, hw, test = stripe; o.data.materials.append(mat2)
        for yy in (y - hw, y + hw): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, yy, 0), plane_no=(0, 1, 0))
        bm.normal_update()
        for f in bm.faces:
            if abs(f.calc_center_median().y - y) < hw and test(f): f.material_index = 1
    bm.to_mesh(o.data); bm.free()
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    be = [e for e in bm.edges if e.is_boundary]; vn = {v: v.normal.copy() for e in be for v in e.verts}
    r = bmesh.ops.extrude_edge_only(bm, edges=be)
    inn = {v: n for v, n in vn.items()}
    for v in [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]:
        src_v = min(inn, key=lambda q: (q.co - v.co).length_squared); v.co -= inn[src_v] * rim
    bm.to_mesh(o.data); bm.free(); return o

def hang(o, axis, c, sel, lo, hi, slope, taper=None, blend=lambda v: 1):
    """Make cloth hang instead of cling. Around `axis` (2 = torso/leg, 0 = sleeve) centred on c,
    each slice becomes its own convex hull, and lower slices can't cut in faster than `slope`.
    taper=(r_start, r_end) pulls a sleeve toward a straight tube."""
    a = coords(o); u, w = [(1, 2), None, (0, 1)][axis]; B, K = 36, 96
    idx = [i for i in range(len(a)) if lo <= a[i][axis] <= hi and sel(a[i])]
    if not idx: return
    q = a[idx]; step = (hi - lo) / B; th = np.linspace(-math.pi, math.pi, K, endpoint=False); D = np.stack([np.cos(th), np.sin(th)], 1)
    cc = np.array([c[u], c[w]]); R = np.zeros((B + 1, K))
    for b in range(B + 1):
        z = lo + b * step; pts = q[abs(q[:, axis] - z) < max(step, .022)][:, [u, w]] - cc
        if len(pts) < 5: continue
        h = (pts @ D.T).max(0)  # support function -> hull radius by intersecting its half-planes
        cosd = D @ D.T
        R[b] = np.min(np.where(cosd > .05, h[None, :] / np.maximum(cosd, .05), 9), axis=1)
    for b in range(B - 1, -1, -1):
        R[b] = np.where(R[b + 1] > 0, np.maximum(R[b], R[b + 1] - slope * step), R[b])
    if taper:
        for b in range(B + 1):
            R[b] = .25 * R[b] + .75 * (taper[0] + (taper[1] - taper[0]) * b / B)
    for _ in range(3):
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4; R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    for i in idx:
        v = a[i]; d = np.array([v[u], v[w]]) - cc; l = np.linalg.norm(d)
        if l < 1e-4: continue
        k = (math.atan2(d[1], d[0]) + math.pi) / (2 * math.pi) * K; k0 = int(k) % K; fk = k - int(k); bb = min((v[axis] - lo) / step, B - 1e-6); b0 = int(bb); fb = bb - b0
        row = R[b0] * (1 - fb) + R[b0 + 1] * fb; t = row[k0] * (1 - fk) + row[(k0 + 1) % K] * fk
        f = blend(v); n = cc + d / l * (l + (t - l) * f); a[i][u], a[i][w] = n
    setco(o, a)
def collar(garment, arm, mat, rad=.009):
    bm = bmesh.new(); bm.from_mesh(garment.data)
    pts = np.array([v.co[:] for v in bm.verts if v.is_boundary and abs(v.co.x) < .16 and v.co.z > 1.36]); bm.free()
    c = pts.mean(0); ang = np.arctan2(pts[:, 1] - c[1], pts[:, 0] - c[0]); N = 48; loop = []
    for i in range(N):
        t = -math.pi + 2 * math.pi * i / N; d = np.abs((ang - t + math.pi) % (2 * math.pi) - math.pi); ww = np.exp(-(d / .22) ** 2)
        q = (pts * ww[:, None]).sum(0) / ww.sum(); rr = (np.linalg.norm(pts[:, :2] - c[:2], axis=1) * ww).sum() / ww.sum()
        loop.append(np.array([c[0] + rr * math.cos(t), c[1] + rr * math.sin(t), q[2]]))
    vs = []; M = 8
    for i, q in enumerate(loop):
        out = np.array([q[0] - c[0], q[1] - c[1], 0]); out /= np.linalg.norm(out)
        for m in range(M):
            t = 2 * math.pi * m / M; vs.append(q + out * rad * math.cos(t) + np.array([0, 0, 1.7 * rad * math.sin(t)]))
    fs = [(i * M + m, ((i + 1) % N) * M + m, ((i + 1) % N) * M + (m + 1) % M, i * M + (m + 1) % M) for i in range(N) for m in range(M)]
    return mesh('Collar', vs, fs, mat, arm, lambda v: {'spine_03': .75, 'neck_01': .25})

def mesh(name, verts, faces, mat, arm, wfn):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat); bind(o, arm, wfn); return o
def bind(o, arm, wfn):
    o.vertex_groups.clear()
    for p in o.data.polygons: p.use_smooth = True
    for i, v in enumerate(o.data.vertices):
        w = wfn(v.co); t = sum(w.values())
        for k, x in w.items():
            if x <= 0: continue
            g = o.vertex_groups.get(k) or o.vertex_groups.new(name=k); g.add([i], x / t, 'REPLACE')
    o.parent = arm; m = o.modifiers.new('Armature', 'ARMATURE'); m.object = arm
HEAD = lambda v: {'Head': 1}
CHEST = lambda v: {'spine_03': 1}
def prim(op, name, mat, arm, wfn=HEAD, **k):
    op(**k); o = bpy.context.object; o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.clear(); o.data.materials.append(mat); bind(o, arm, wfn); return o

def lathe(body, name, mat, arm, z0, z1, flare, off=.02, pleat=0, seg=48, rings=14):
    """Skirt: follows the hips at the top, hangs from the widest point, flares to the hem."""
    a = coords(body); vs = []; prev = None
    ang = [2 * math.pi * i / seg for i in range(seg)]
    for r in range(rings + 1):
        t = r / rings; z = z0 + (z1 - z0) * t
        s = a[(abs(a[:, 2] - z) < .035) & (abs(a[:, 0]) < .35)]
        cy = .03; ax = abs(s[:, 0]).max(); fr = cy - s[:, 1].min(); bk = s[:, 1].max() - cy; rad = []
        for th in ang:
            b = bk if math.sin(th) > 0 else fr
            rad.append(1 / math.hypot(math.cos(th) / ax, math.sin(th) / b) + .006 + off * smooth01(0, .15, t))
        if prev: rad = [max(x, p) + flare / rings for x, p in zip(rad, prev)]
        for _ in range(3): rad = [(rad[i - 1] + 2 * rad[i] + rad[(i + 1) % seg]) / 4 for i in range(seg)]
        prev = rad
        for i, th in enumerate(ang):
            q = rad[i] + pleat * t * math.sin(th * 14); vs.append((q * math.cos(th), cy + q * math.sin(th), z))
    fs = [(r * seg + i, (r + 1) * seg + i, (r + 1) * seg + (i + 1) % seg, r * seg + (i + 1) % seg) for r in range(rings) for i in range(seg)]
    def w(v):
        d = smooth01(.96, .70, v.z) * .85; l = smooth01(-.13, .13, v.x); c = smooth01(.58, .42, v.z) * .8
        return {'pelvis': 1 - d, 'thigh_l': d * l * (1 - c), 'thigh_r': d * (1 - l) * (1 - c), 'calf_l': d * l * c, 'calf_r': d * (1 - l) * c}
    o = mesh(name, vs, [f[::-1] for f in fs], mat, arm, w)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    mat.use_backface_culling = False
    return o

class Person:
    def __init__(s, sex, skin_tint=None):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s.f = sex == 'Female'; objs = load(f'Superhero_{sex}_Light')
        s.arm = next(o for o in objs if o.type == 'ARMATURE')
        s.body = max((o for o in objs if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
        s.parts = [o for o in objs if o.type == 'MESH' and o is not s.body]; s.body.name = 'Skin'
        s.J = {b.name: s.arm.matrix_world @ b.head_local for b in s.arm.data.bones}
        weld(s.body)
        for n in (n for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes):
            if n.type == 'NORMAL_MAP': n.inputs['Strength'].default_value = .35
        s.brow = next(o for o in s.parts if 'brow' in o.name.lower())
    def brows(s, c): s.brow.data.materials.clear(); s.brow.data.materials.append(material('Brows', c))
    def shape(s, soften=12, torso=0, limbs=0, belly=0, bust_z=None, hips=0, face=0, nose=0):
        o = s.body; soft = 1 - weights(o, ['Head', 'neck_01', 'foot_l', 'foot_r', 'ball_l', 'ball_r'])
        hand = weights(o, [g.name for g in o.vertex_groups if any(k in g.name for k in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))])
        relax(o, soften, soft * (1 - hand), keep=False)
        a = coords(o); nm = normals(o); m = soft * (1 - hand)
        T = weights(o, ['pelvis', 'spine_01', 'spine_02', 'spine_03']); hd = weights(o, ['Head'])
        for i, v in enumerate(a):
            d = torso * T[i] + limbs * (m[i] - T[i] * m[i])
            a[i] += nm[i] * d
            x, y, z = v
            if y < .1: a[i][1] -= belly * T[i] * gauss(z - 1.07, .13) * gauss(x, .17) * smooth01(.09, -.06, y)
            a[i][0] += math.copysign(hips * gauss(z - .93, .13) * smooth01(0, .1, abs(x)), x) * (1 - hd[i]) * (abs(x) < .3)
            if hd[i] > .5 and face:  # rounder, heavier lower face
                k = gauss(z - (s.J['Head'].z + .045), .05) * smooth01(.05, -.03, y) * smooth01(.012, .045, abs(x))
                a[i][0] += math.copysign(face * k, x); a[i][2] -= face * .5 * k
            if hd[i] > .5 and nose:
                k = gauss(z - (s.J['Head'].z + .075), .02) * gauss(x, .016) * smooth01(-.07, -.1, y); a[i][1] -= nose * k; a[i][2] -= nose * .7 * k
        setco(o, a)
    def add(s, *o): s.parts += o
    def top(s, mat, sleeve, hem, trim=None, tube=None, flare=.014, off=.020, neck=.0, vneck=.5, **k):
        z = s.J['neck_01'].z + .012 + neck; s.neck = z; s.sleeve = sleeve; s.vneck = vneck
        base = off; off = lambda v: base + flare * smooth01(1.10, .99, v[2])
        pit = s.J['upperarm_l'].z - .085; sx = s.J['upperarm_l'].x + .09
        def fit(o):
            hang(o, 2, (0, .03, 0), lambda v: abs(v[0]) < .30, hem, pit, .35, blend=lambda v: smooth01(pit, pit - .07, v[2]))
            for sg in (1, -1):  # sleeves, worked in +x
                a = coords(o); a[:, 0] *= sg; setco(o, a)
                hang(o, 0, (0, s.J['lowerarm_l'].y - .004, s.J['lowerarm_l'].z), lambda v: v[0] > sx, sx, sleeve, 9, taper=tube or ((.070, .052) if s.f else (.080, .056)), blend=lambda v: smooth01(sx, sx + .06, v[0]))
                a = coords(o); a[:, 0] *= sg; setco(o, a)
        o = cut(s.body, 'Top', mat, fit=fit, planes= [((sleeve, 0, 0), (1, 0, 0)), ((-sleeve, 0, 0), (-1, 0, 0)), ((0, 0, hem), (0, 0, -1)), ((0, .02, z), (0, -vneck, 1))], off=off, **k); s.add(o, collar(o, s.arm, trim or mat)); return o
    def trousers(s, mat, off=.014, cuff=.07, waist=1.00, **k):
        tx = s.J['thigh_l'].x
        def fit(o):
            for sg in (1, -1):
                hang(o, 2, (sg * (tx + .004), .05, 0), lambda v: v[0] * sg > .004, cuff, .84, .13, blend=lambda v: smooth01(.84, .72, v[2]))
        o = cut(s.body, 'Trousers', mat, fit=fit, planes= [((0, 0, waist), (0, 0, 1)), ((0, 0, cuff), (0, 0, -1))], off=off, **k); s.add(o); return o
    def shoes(s, mat, sole, top=.105):
        a = coords(s.body)
        for side, sg in (('l', 1), ('r', -1)):
            f = a[(a[:, 2] < top) & (a[:, 0] * sg > 0)]; c = f.mean(0)
            bm = bmesh.new()
            for q in f: bm.verts.new(q)
            hull = bmesh.ops.convex_hull(bm, input=bm.verts)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.006)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            for _ in range(3):
                bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .022], cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
            # instep: pull the straight hull ramp down into a shoe profile
            for v in bm.verts:
                fwd = smooth01(.03, -.05, v.co.y); v.co.z -= .018 * fwd * smooth01(.04, .08, v.co.z)
            for _ in range(4): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
            for v, n in [(v, v.normal.copy()) for v in bm.verts]:
                v.co += n * .013
                if v.co.z < .014: v.co.z = -.012
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, .012), plane_no=(0, 0, 1))
            me = bpy.data.meshes.new('Shoe'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('Shoe', me); bpy.context.collection.objects.link(o)
            me.materials.append(mat); me.materials.append(sole)
            for p in me.polygons:
                if p.center.z < .012: p.material_index = 1
            by = s.J['ball_' + side].y
            def w(v, side=side, by=by):
                k = smooth01(by + .03, by - .03, v.y); return {'foot_' + side: 1 - k, 'ball_' + side: k}
            bind(o, s.arm, w); s.add(o)
    def hair(s, f, mat, shrink=1):
        objs = load(f)
        for o in objs:
            if o.type == 'MESH':
                o.data.materials.clear(); o.data.materials.append(mat)
                # the hair sets are modelled on one body: move onto this head if the heads differ
                o.parent = s.arm
                for m in o.modifiers:
                    if m.type == 'ARMATURE': src = m.object; m.object = s.arm
                d = s.J['Head'] - (src.matrix_world @ src.data.bones['Head'].head_local)
                a = coords(o); a += np.array(d); c = np.array([0, s.J['Head'].y + .02, s.J['Head'].z + .12]); a = c + (a - c) * shrink; setco(o, a); s.add(o)
        for o in objs:
            if o.type == 'ARMATURE': bpy.data.objects.remove(o)
    def strip(s, legs=True):
        """Delete skin that is safely under clothes, so it can never poke through."""
        bm = bmesh.new(); bm.from_mesh(s.body.data)
        def hid(v):
            x, y, z = v.co
            if z < .075: return True
            if z < .95: return legs and z > (.11) or z > .84
            return abs(x) < s.sleeve - .035 and z < s.neck + s.vneck * (y - .02) - .03
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hid(v) for v in f.verts)], context='FACES'); bm.to_mesh(s.body.data); bm.free()
    def buttons(s, mat, garment, zs, x=0):
        a = coords(garment)
        for z in zs:
            near = a[(abs(a[:, 0] - x) < .02) & (abs(a[:, 2] - z) < .03)]
            if len(near): 
                y = near[:, 1].min()
                s.add(prim(bpy.ops.mesh.primitive_uv_sphere_add, 'Button', mat, s.arm, wfn=lambda v: {'spine_03': 1} if v.z > 1.24 else {'spine_02': 1} if v.z > 1.11 else {'spine_01': 1} if v.z > 1.0 else {'pelvis': 1}, segments=10, ring_count=6, radius=.011, location=(x, y, z), scale=(1, .5, 1)))
    def export(s, pid):
        for o in s.parts + [s.body]:
            if not any(m.type == 'ARMATURE' for m in o.modifiers): raise RuntimeError('unrigged ' + o.name)
        for im in bpy.data.images:
            if im.size[0] > 1024: im.scale(1024, 1024)
        bpy.ops.object.select_all(action='DESELECT')
        for o in s.parts + [s.body]: o.select_set(True)
        bpy.context.view_layer.objects.active = s.body; bpy.ops.object.join(); s.body.name = s.body.data.name = pid
        for p in s.body.data.polygons: p.use_smooth = True
        s.arm.select_set(True); s.arm.name = 'Armature'
        bpy.ops.export_scene.gltf(filepath=os.path.join(P, 'npc_' + pid + '.glb'), export_format='GLB', use_selection=True, export_animations=False, export_image_format='WEBP', export_image_quality=85)

def bozsi():
    p = Person('Female'); p.brows('#b9b2a8'); p.shape(14, torso=.035, limbs=.014, belly=.075, hips=.02, face=.016, nose=.016)
    knit = material('Cardigan', '#6a4157', .95); trim = material('CardiganTrim', '#4c2d3f', .95); skirt = material('Skirt', '#3f3440'); scarf = material('Scarf', '#a8382f', .8)
    c = p.top(knit, .60, .93, trim=trim, flare=.034, off=.026, n=14, wrinkle=.006)
    p.add(lathe(p.body, 'Skirt', skirt, p.arm, 1.02, .40, .05, off=.008, pleat=.006))
    p.shoes(material('Shoes', '#2a211c', .5), material('Sole', '#17120f'), top=.085)
    p.buttons(trim, c, [.95, 1.04, 1.13, 1.22, 1.31]); p.strip(legs=False)
    H = p.J['Head']
    s = cut(p.body, 'Scarf', scarf, [((0, -.035, H.z + .10), (0, -1, -.42)), ((0, 0, H.z - .035), (0, 0, -1))], n=22, off=.024, wrinkle=.003, keep=False)
    p.add(s)
    for dx, r in ((0, .02), (-.022, .016), (.022, .016)):
        p.add(prim(bpy.ops.mesh.primitive_uv_sphere_add, 'Knot', scarf, p.arm, segments=12, ring_count=8, radius=r, location=(dx, H.y - .075, H.z - .02), scale=(1.2, .7, 1 if dx == 0 else 1.7)))
    p.export('bozsi')

def marika():
    p = Person('Female'); p.brows('#4a1a36'); p.shape(12, torso=.022, limbs=.008, belly=.05, hips=.015, face=.010)
    blue = material('Smock', '#3b6fa8'); dark = material('SmockTrim', '#274d78'); white = material('Plastic', '#ece8e0', .5)
    c = p.top(blue, .50, .93, trim=dark, flare=-.006, off=.024, n=12, wrinkle=.004, vneck=.75); p.add(lathe(p.body, 'SmockSkirt', blue, p.arm, 1.03, .46, .04, off=.036))
    p.buttons(white, c, [.97, 1.06, 1.15, 1.24, 1.33]); p.shoes(white, material('Sole', '#b9b2a4'))
    p.strip(legs=False); p.hair('Hair_Long', material('Hair', '#6e2350', .5))
    H = p.J['Head']; gold = material('Frame', '#3a2418', .4)
    for x in (-.033, .033): p.add(prim(bpy.ops.mesh.primitive_torus_add, 'Glasses', gold, p.arm, location=(x, -.102, H.z + .098), rotation=(math.pi / 2, 0, 0), major_radius=.025, minor_radius=.0022, major_segments=24, minor_segments=6))
    p.add(prim(bpy.ops.mesh.primitive_cylinder_add, 'Bridge', gold, p.arm, vertices=6, radius=.002, depth=.018, location=(0, -.103, H.z + .102), rotation=(0, math.pi / 2, 0)))
    for x in (-.06, .06): p.add(prim(bpy.ops.mesh.primitive_cylinder_add, 'Temple', gold, p.arm, vertices=6, radius=.002, depth=.11, location=(x * 1.12, -.05, H.z + .10), rotation=(math.pi / 2, 0, math.copysign(.1, x))))
    p.export('marika')

def zoli():
    p = Person('Male'); p.brows('#6b6258'); p.shape(18, torso=-.006, limbs=.002, belly=.03)
    c = p.top(material('Sweater', '#4a3a6a', .95), .66, .94, off=.02, n=10, wrinkle=.006); p.trousers(material('Trousers', '#3a3f4a'), off=.016, n=10, wrinkle=.006)
    p.shoes(material('Shoes', '#5a4030', .7), material('Sole', '#2a2018')); p.strip()
    g = material('Hair', '#6b6258'); p.hair('Hair_SimpleParted', g); p.hair('Hair_Beard', g)
    cape = material('CurtainCape', '#c9a23a', .8); stripe = material('CurtainStripe', '#8f3b2c', .8)
    N, R = 40, 24; vs = []; J = p.J
    for r in range(R + 1):
        t = r / R; z = J['neck_01'].z + .015 - t * (J['neck_01'].z - .28)
        for i in range(N + 1):
            u = i / N * 2 - 1; w = .10 + .09 * smooth01(0, .14, t) + .16 * t * t
            fold = .014 * smooth01(.05, .4, t) * math.sin(u * 15 + 2 * t)
            wrap = (1 - abs(u) ** 2.2) * .105 * (1 - .3 * t)
            vs.append((u * w, .075 + wrap + .03 * smooth01(0, .15, t) + .17 * t * t + fold, z))
    fs = [(r * (N + 1) + i, r * (N + 1) + i + 1, (r + 1) * (N + 1) + i + 1, (r + 1) * (N + 1) + i) for r in range(R) for i in range(N)]
    def w(v):
        if v.z > 1.2: k = smooth01(1.2, 1.35, v.z); return {'spine_03': k, 'spine_02': 1 - k}
        if v.z > .95: k = smooth01(.95, 1.2, v.z); return {'spine_02': k, 'pelvis': 1 - k}
        d = .35 * smooth01(.95, .4, v.z); l = smooth01(-.2, .2, v.x); return {'pelvis': 1 - d, 'thigh_l': d * l, 'thigh_r': d * (1 - l)}
    ta = coords(c); V = np.array(vs).reshape(R + 1, N + 1, 3)
    for r in range(R + 1):
        for i in range(N + 1):
            x, y, z = V[r, i]; n = ta[(abs(ta[:, 0] - x) < .04) & (abs(ta[:, 2] - z) < .05)]
            if len(n): V[r, i, 1] = max(y, n[:, 1].max() + .022)
        if r: V[r, :, 1] = np.maximum(V[r, :, 1], V[r - 1, :, 1] - .004)
    base = V[:, :, 1].copy()
    for _ in range(4): V[1:-1, 1:-1, 1] = np.maximum(base[1:-1, 1:-1] - .006, (V[:-2, 1:-1, 1] + V[2:, 1:-1, 1] + V[1:-1, :-2, 1] + V[1:-1, 2:, 1]) / 4)
    vs = [tuple(q) for q in V.reshape(-1, 3)]
    o = mesh('Cape', vs, fs, cape, p.arm, w); o.data.materials.append(stripe); cape.use_backface_culling = stripe.use_backface_culling = False
    for q in o.data.polygons:
        if (q.index // N) in (20, 21): q.material_index = 1
    p.add(o)
    H = J['Head']; hat = material('PartyHat', '#d8432f', .5); p.add(prim(bpy.ops.mesh.primitive_cone_add, 'Hat', hat, p.arm, vertices=24, radius1=.085, depth=.22, location=(0, .025, H.z + .29), rotation=(.12, .1, 0)))
    p.add(prim(bpy.ops.mesh.primitive_uv_sphere_add, 'Pompom', material('Pompom', '#f2d94a'), p.arm, segments=12, ring_count=8, radius=.024, location=(.01, .012, H.z + .40)))
    p.export('zoli')

def tracksuit():
    p = Person('Male'); p.brows('#2a2420'); p.shape(14, torso=.016, limbs=.002, belly=.10, face=.016)
    navy = material('Tracksuit', '#1f2f55', .6); white = material('Stripe', '#e8e6e0', .6)
    p.top(navy, .675, .94, off=.022, n=8, wrinkle=.006, neck=.015, vneck=.3, stripe=(white, .068, .014, lambda f: f.normal.z > .3 and abs(f.calc_center_median().x) > .2))
    p.trousers(navy, off=.020, n=8, wrinkle=.007, stripe=(white, .05, .014, lambda f: f.normal.x * f.calc_center_median().x > 0 and abs(f.normal.x) > .5 and abs(f.calc_center_median().x) > .12))
    p.shoes(white, material('Sole', '#3a3a3a')); p.strip(); p.hair('Hair_Buzzed', material('Hair', '#2a2420', .9))
    p.export('tracksuit')

if __name__ == '__main__':
    ids = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bozsi', 'marika', 'zoli', 'tracksuit']
    for i in ids: globals()[i](); print('## built', i)
