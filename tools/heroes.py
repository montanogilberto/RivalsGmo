"""The whole character, large, for the menu. blender -b -P tools/heroes.py -- <in.glb> <out.webp>"""
import bpy, sys, math
from mathutils import Vector as V
src, out = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); neck = rig.matrix_world @ rig.data.bones['Head'].head_local; bodies = [o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups]
top = max((o.matrix_world @ x.co).z for o in bodies for x in o.data.vertices if (o.matrix_world @ x.co - neck).length < .6 and abs((o.matrix_world @ x.co).y - neck.y) < .16)
for o in bpy.data.objects:
    if o.type == 'MESH' and not o.vertex_groups: o.hide_render = True
painted = any(o.data.color_attributes for o in bodies)
for o in bodies:
    for p in o.data.polygons:
        if painted and o.material_slots[p.material_index].material.name.startswith('Team'):
            for l in p.loop_indices:
                a = o.data.color_attributes[0]; e = a.data[l if a.domain == 'CORNER' else o.data.loops[l].vertex_index]; k = e.color; e.color = (k[0] * .08, k[1] * .5, k[2] * .4, 1)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.color_type = 'VERTEX' if painted else 'TEXTURE'; sh.show_cavity = True; sc.display.render_aa = '16'
sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 640, 800; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.quality = 86
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
r = math.radians(22); d = V((math.cos(r), math.sin(r), 0)); side = V((-math.sin(r), math.cos(r), 0))
at = [o.matrix_world @ x.co for o in bodies for x in o.data.vertices]; across = [p.dot(side) for p in at]; up = [p.z for p in at]
# The longer side of the picture is its height: the scale has to fit the width too.
cam.data.ortho_scale = max(max(up) - min(up), (max(across) - min(across)) * 800 / 640) * 1.03
cam.location = d * 6 + side * ((max(across) + min(across)) / 2) + V((0, 0, (max(up) + min(up)) / 2)); cam.rotation_euler = (math.pi / 2, 0, r + math.pi / 2); sc.render.filepath = out; bpy.ops.render.render(write_still=True)
