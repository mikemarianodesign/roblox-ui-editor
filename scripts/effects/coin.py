# Blender: a coin that turns once, and a piece of foil that tumbles, each in 64 frames.
import bpy, math, sys, os
kind, out = sys.argv[-2], sys.argv[-1]; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; new = bpy.data
def mat(name, color, metal, rough):
    m = new.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; return m
root = new.objects.new('root', None); S.collection.objects.link(root)
def link(o, m, bevel=0, seg=3):
    o.data.materials.append(m); o.parent = root
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
if kind == 'coin':
    gold, deep = mat('gold', (1, .60, .10), 1, .20), mat('deep', (.88, .40, .03), 1, .34)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1, depth=.24); link(bpy.context.object, deep, .03)
    for z in (.12, -.12): bpy.ops.mesh.primitive_torus_add(major_radius=.89, minor_radius=.095, major_segments=96, location=(0, 0, z)); link(bpy.context.object, gold)
    for z in (.13, -.13):
        pts = [(math.cos(math.pi / 2 + i * math.pi / 5) * (.60 if i % 2 == 0 else .29), math.sin(math.pi / 2 + i * math.pi / 5) * (.60 if i % 2 == 0 else .29)) for i in range(10)]
        me = new.meshes.new('star'); h = .075 * (1 if z > 0 else -1); me.from_pydata([(x, y, z - h) for x, y in pts] + [(0, 0, z + h * 1.5)] + [(x, y, z) for x, y in pts], [], [(i, (i + 1) % 10, 11 + (i + 1) % 10, 11 + i) for i in range(10)] + [(11 + i, 11 + (i + 1) % 10, 10) for i in range(10)]); me.validate(); o = new.objects.new('star', me); S.collection.objects.link(o); o.data.materials.append(gold); o.parent = root
else:
    import bmesh
    foil = mat('foil', (.93, .93, .93), .55, .22); me = new.meshes.new('f'); n = 12; v = [(-.55 + 1.1 * i / n, y, .16 * math.sin(i / n * math.pi * 1.3)) for i in range(n + 1) for y in (-.8, .8)]; me.from_pydata(v, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]); o = new.objects.new('foil', me); S.collection.objects.link(o); link(o, foil); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .02
w = new.worlds.new('w'); S.world = w; w.use_nodes = True; nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.55, .5, .5, 1) if kind == 'coin' else (.75, .75, .78, 1); bg.inputs[1].default_value = .55
for loc, e, size, c in (((-2.5, -3.2, 3), 520, 1.6, (1, .97, .9)), ((3.2, -2, -.6), 220, 1.2, (1, .85, .7)), ((0, -2.5, -3.5), 90, 3, (1, .7, .5)), ((.5, -5, 1), 160, 2.5, (1, 1, 1))):
    l = new.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = c; o = new.objects.new('l', l); o.location = loc; S.collection.objects.link(o); t = o.constraints.new('TRACK_TO'); t.target = root; t.track_axis = 'TRACK_NEGATIVE_Z'; t.up_axis = 'UP_Y'
cam = new.objects.new('c', new.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.25; cam.location = (0, -6, 0); cam.rotation_euler = (math.pi / 2, 0, 0); S.collection.objects.link(cam); S.camera = cam
R = S.render; R.resolution_x = R.resolution_y = 128; R.film_transparent = True; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; S.render.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = False; S.view_settings.view_transform = 'Standard'
root.rotation_mode = 'XYZ'
for f in range(64):
    t = f / 64 * 2 * math.pi
    if kind == 'coin': root.rotation_euler = (math.pi / 2 - .16, 0, t)
    else: root.rotation_euler = (t + .4, .5 * math.sin(t), .7 + .5 * math.sin(2 * t))
    R.filepath = f'{out}/{f:02d}.png'; bpy.ops.render.render(write_still=True)
