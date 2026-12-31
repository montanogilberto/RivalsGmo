"""Turns the bare robot statue into a fighter: fewer triangles, colours, skeleton and skin.
blender -b -P tools/rig_robot.py -- <in.3mf> <out.glb> [preview prefix]
Same 15 bones, +X facing and 'Team' material as the characters that come from fightGMO."""
import bpy, sys, re, zipfile, math, random
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
src, out, *rest = sys.argv[sys.argv.index('--') + 1:]
TRIS = 13000
z = zipfile.ZipFile(src); s = z.read(next(n for n in z.namelist() if n.lower().endswith('3dmodel.model'))).decode()
v = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', s), dtype=np.float32)
f = np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', s), dtype=np.int32)
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('Robot'); me.from_pydata(v.tolist(), [], f.tolist())
ob = bpy.data.objects.new('Robot', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
def thin(n):
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(ob.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
thin(90000); fine = BVHTree.FromPolygons([x.co.copy() for x in ob.data.vertices], [tuple(p.vertices) for p in ob.data.polygons])
thin(TRIS); me = ob.data; print('TRIS', len(me.polygons))

# Joints in millimetres of the statue, which looks to -Y and is 150 tall.
J = dict(Hips=(0, -1, 78), Spine=(0, 0, 88), Head=(0, -2.5, 129))
TIPS = dict(Head=(0, -4, 146))
for d, k in (('Right', -1), ('Left', 1)):
    J |= {d + 'Arm': (k * 19.5, 1.3, 120), d + 'ForeArm': (k * 25.8, 3.6, 97.5), d + 'Hand': (k * 26.3, -2, 74.5), d + 'UpLeg': (k * 10, -1, 78), d + 'Leg': (k * 14.2, -1.6, 46.4), d + 'Foot': (k * 18, 3, 12.4)}
    TIPS |= {d + 'Hand': (k * 25, -4, 62), d + 'Foot': (k * 22, -13, 3)}
J = {k: V(p) for k, p in J.items()}
PARENT = dict(Spine='Hips', Head='Spine')
for d in ('Left', 'Right'): PARENT |= {d + 'Arm': 'Spine', d + 'ForeArm': d + 'Arm', d + 'Hand': d + 'ForeArm', d + 'UpLeg': 'Hips', d + 'Leg': d + 'UpLeg', d + 'Foot': d + 'Leg'}
NEXT = dict(Hips=J['Spine'], Spine=J['Head']) | {k: V(p) for k, p in TIPS.items()}
for d in ('Left', 'Right'): NEXT |= {d + 'Arm': J[d + 'ForeArm'], d + 'ForeArm': J[d + 'Hand'], d + 'UpLeg': J[d + 'Leg'], d + 'Leg': J[d + 'Foot']}
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
def chain(parts, t):  # parts: bones from top to bottom; t: joints between them as (height, half blend).
    w = {}; left = 1.0
    for b, (h, r) in zip(parts, t): k = smooth(h - r, h + r, -1e9 if False else Z[0]); w[b] = left * k; left *= 1 - k
    w[parts[-1]] = left; return w
Z = [0.0]
def is_arm(p):
    # The arms hang apart from the body: the gap runs from under the shoulder plate down to the hand.
    x = abs(p.x)
    if p.z > 126 or p.z < 56: return False
    return x > (15.5 if p.z > 108 else 17.5 if p.z > 84 else 19.5)
def weights(p):
    Z[0] = p.z; side = 'Left' if p.x > 0 else 'Right'
    if is_arm(p): return chain([side + b for b in ('Arm', 'ForeArm', 'Hand')], [(97.5, 2.2), (75, 1.6)])
    # A rigid machine: every plate follows one bone and only the joints blend.
    if p.z > 126 and abs(p.x) < 13: return {'Head': 1} if p.z > 130 or p.y < -6 else {'Spine': 1}
    if p.z > 86: k = smooth(84, 94, p.z); return {'Spine': k, 'Hips': 1 - k}
    legs = chain([side + b for b in ('UpLeg', 'Leg', 'Foot')], [(46.4, 2.6), (13, 1.8)])
    hip = max(smooth(74, 84, p.z), smooth(64, 72, p.z) * (1 - smooth(4, 7.5, abs(p.x))))
    return {'Hips': hip} | {b: x * (1 - hip) for b, x in legs.items()}

TEAM, STEEL, DARK, BRASS, HORN, GLOW = 'team', '#8d97a6', '#2b2f3a', '#c08a3a', '#efe2c0', '#ffe07a'
def near(p, x, y, z, r): return (abs(p.x) - x) ** 2 + (p.z - z) ** 2 < r * r and (y is None or (p.y < 0) == (y < 0))
def paint(p, n):
    x = abs(p.x)
    if p.z > 126:
        if p.z > 139 and x > 5.5 and not (p.z < 141 and x < 6.5): return HORN
        if near(p, 3.8, -1, 137.3, 1.7) and p.y < -7: return GLOW
        if p.z < 130.5 and p.y > -7: return DARK
        return DARK if p.z < 134 and p.y < -6 else BRASS if x > 7.2 else STEEL
    if is_arm(p):
        if p.z > 104.5: return TEAM
        if 93 < p.z < 101 or p.z < 74: return DARK if p.z < 74 or p.y > 0 else BRASS
        return STEEL
    if p.z > 86:
        if near(p, 0, -1, 111.5, 4.6): return GLOW if near(p, 0, -1, 111.5, 2.6) else BRASS
        if p.y > 0 and near(p, 0, 1, 117.5, 6.4): return GLOW if near(p, 0, 1, 117.5, 3.2) else BRASS
        if p.z > 101.5: return TEAM
        return DARK
    if p.z > 73 and x < 13.5 and not (p.z < 80 and x > 7): return BRASS if near(p, 0, -1, 78.5, 2.4) else STEEL
    if p.z > 53: return TEAM if p.z > 56 and x > 8 and p.z < 79 and n.y < .35 and p.z > 60 else STEEL if p.z > 56 else DARK
    if p.z > 42: return BRASS if n.y < -.2 or abs(n.x) > .8 else DARK
    if p.z > 15: return STEEL
    return BRASS if near(p, 17.5, None, 11.5, 3.2) and abs(n.x) > .8 else DARK

SCALE = 1.8 / 146
turn = lambda p: V((-p.y, p.x, p.z)) * SCALE  # They look to +X.
random.seed(5); lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
dirs = []
for i in range(40):
    h = 1 - 2 * (i + .5) / 40; a = i * 2.39996; r = math.sqrt(1 - h * h); dirs.append(V((r * math.cos(a), r * math.sin(a), h)))
def light(p, n):  # Darkens the grooves, so the plates read without a texture.
    hit = tot = 0
    for d in dirs:
        c = d.dot(n)
        if c > .1: tot += c; hit += c * (fine.ray_cast(p + n * .35, d, 9)[0] is not None)
    return 1 - .72 * (hit / tot if tot else 0)
shade = [light(x.co, x.normal) for x in me.vertices]
for n in ('Body', 'Team'): me.materials.append(bpy.data.materials.new(n))
col = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
for p in me.polygons:
    c = paint(p.center, p.normal); p.material_index = int(c == TEAM); h = '#f2f2f2' if c == TEAM else c; rgb = [lin(int(h[k:k + 2], 16) / 255) for k in (1, 3, 5)]
    for l in p.loop_indices: a = 1 if c == GLOW else shade[me.loops[l].vertex_index]; col.data[l].color = (*[x * a for x in rgb], 1)
    p.use_smooth = False
W = [weights(x.co) for x in me.vertices]
for x in me.vertices: x.co = turn(x.co)
arm = bpy.data.armatures.new('Rig'); rig = bpy.data.objects.new('Rig', arm); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for b in ('Hips', *PARENT):
    e = arm.edit_bones.new(b); e.head = turn(J[b]); e.tail = turn(NEXT[b])
    if b in PARENT: e.parent = arm.edit_bones[PARENT[b]]
bpy.ops.object.mode_set(mode='OBJECT'); vg = {b: ob.vertex_groups.new(name=b) for b in J}
for i, w in enumerate(W):
    for b, k in w.items():
        if k > .001: vg[b].add([i], k, 'REPLACE')
ob.parent = rig; ob.modifiers.new('Armature', 'ARMATURE').object = rig
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_vertex_color='ACTIVE', export_yup=True, export_normals=False)
if rest:
    for l in (l for p in me.polygons if p.material_index == 1 for l in p.loop_indices): c = col.data[l].color; col.data[l].color = (c[0] * .02, c[1] * .6, c[2] * .42, 1)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'VERTEX'; sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; sc.render.resolution_x = 460; sc.render.resolution_y = 640
    def shoot(name, a):
        r = math.radians(a); d = V((math.cos(r), math.sin(r), 0)); cam.location = d * 6 + V((0, 0, .92)); cam.rotation_euler = (math.pi / 2, 0, r + math.pi / 2); sc.render.filepath = f'{rest[0]}_{name}.png'; bpy.ops.render.render(write_still=True)
    shoot('front', 20); shoot('back', 200)
    for b, a in (('LeftArm', -70), ('LeftForeArm', -60), ('RightUpLeg', 45), ('RightLeg', -60)):
        pb = rig.pose.bones[b]; pb.rotation_mode = 'QUATERNION'; from mathutils import Matrix
        m = rig.data.bones[b].matrix_local.to_3x3(); pb.rotation_quaternion = (m.inverted() @ Matrix.Rotation(math.radians(a), 3, 'Y') @ m).to_quaternion()
    shoot('pose', 40)
