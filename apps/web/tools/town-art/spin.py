import bpy,sys,math
from mathutils import Vector
glb,out,N,pitch=sys.argv[-4:];N=int(N);e=math.radians(float(pitch))
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=glb)
ms=[o for o in bpy.data.objects if o.type=='MESH']
pts=[o.matrix_world@v.co for o in ms for v in o.data.vertices]
lo=Vector([min(p[i] for p in pts) for i in range(3)]);hi=Vector([max(p[i] for p in pts) for i in range(3)]);c=(lo+hi)/2
for o in ms:
    for p in o.data.polygons:p.use_smooth=True
for m in bpy.data.materials:
    b=m.node_tree.nodes.get("Principled BSDF")
    if b:b.inputs["Roughness"].default_value=.34;b.inputs["Metallic"].default_value=0
s=bpy.context.scene;cam=bpy.data.objects.new("c",bpy.data.cameras.new("c"));s.collection.objects.link(cam);s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=1.25
piv=bpy.data.objects.new("p",None);s.collection.objects.link(piv);piv.location=(c.x,c.y,0)
for o in ms:
    w=o.matrix_world.copy();o.parent=piv;o.matrix_parent_inverse=piv.matrix_world.inverted();o.matrix_world=w
bpy.context.view_layer.update()
d=Vector((0,-math.cos(e),math.sin(e)));cam.location=c+d*10;cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
def sun(x,y,z,p,col,ang=.4):
    l=bpy.data.lights.new("l",'SUN');l.energy=p;l.color=col;l.angle=ang;o=bpy.data.objects.new("l",l);s.collection.objects.link(o);o.rotation_euler=(-Vector((x,y,z))).to_track_quat('-Z','Y').to_euler()
sun(-.7,-.8,1.1,3.4,(1,.95,.86));sun(.9,-.5,.5,.9,(1,.85,.7))
w=bpy.data.worlds.new("w");s.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[0].default_value=(1,.97,.93,1);w.node_tree.nodes["Background"].inputs[1].default_value=.95
s.render.engine='CYCLES';s.cycles.samples=20;s.cycles.use_denoising=True;s.cycles.device='CPU';s.render.film_transparent=True;s.view_settings.view_transform='Standard'
s.render.resolution_x=s.render.resolution_y=288
for k in range(N):
    piv.rotation_euler=(0,0,2*math.pi*k/N);s.render.filepath=f"{out}/{k:03d}.png";bpy.ops.render.render(write_still=True)
