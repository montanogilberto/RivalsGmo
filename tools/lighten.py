"""Copies a rigged character with fewer triangles: up to ten of them share the arena.
blender -b -P tools/lighten.py -- <in.glb> <out.glb> <triangles> [noback]
'noback' removes what is carried on the back (the axe of the trol): it would show over cover and nobody could hit it."""
import bpy, bmesh, sys
src, out, n, *more = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
bodies = [o for o in bpy.data.objects if o.type == 'MESH' and o.vertex_groups]
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.vertex_groups]: bpy.data.objects.remove(o)  # the importer's bone shapes
for o in bodies:
    me = o.data; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if me.color_attributes: me.color_attributes.active_color_index = 0; me.color_attributes[0].domain == 'CORNER' or bpy.ops.geometry.color_attribute_convert(domain='CORNER', data_type='BYTE_COLOR')
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    if more:
        b = bmesh.new(); b.from_mesh(me); w = b.verts.layers.deform.active; spine = o.vertex_groups['Spine'].index; left = set(b.verts)
        while left:
            isle = {left.pop()}; edge = list(isle)
            while edge:
                for e in edge.pop().link_edges:
                    for v in e.verts:
                        if v in left: left.remove(v); isle.add(v); edge.append(v)
            size = max(max(v.co[k] for v in isle) - min(v.co[k] for v in isle) for k in range(3))
            if all(v[w].get(spine, 0) > .99 for v in isle) and (size > .3 or sum(v.co.x for v in isle) / len(isle) < -.2): print('GONE', len(isle), round(size, 2)); bmesh.ops.delete(b, geom=list(isle), context='VERTS')
        b.to_mesh(me); b.free()
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, int(n) / sum(len(b.data.polygons) for b in bodies)) if len(bodies) == 1 else int(n) / 1e9 or 1
    bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d'); print('TRIS', o.name, len(me.polygons), 'colors', [a.name for a in me.color_attributes], 'uv', len(me.uv_layers))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_vertex_color='ACTIVE', export_yup=True, export_normals=not any(b.data.color_attributes for b in bodies), export_image_format='AUTO')
