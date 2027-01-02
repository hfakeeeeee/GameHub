# Turns one downloaded model into one clean mesh with one baked picture.
import bpy,sys,os,math,re,time,bmesh
from mathutils import Vector,Matrix
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from assets import A
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=12;s.cycles.use_denoising=False
    s.render.threads_mode="FIXED";s.render.threads=5;s.view_settings.view_transform="Standard"
    return s
def only(o):
    bpy.ops.object.select_all(action="DESELECT");o.select_set(True);bpy.context.view_layer.objects.active=o
def box(o):
    P=[v.co for v in o.data.vertices];return Vector(map(min,zip(*P))),Vector(map(max,zip(*P)))
def load(n,c):
    bpy.ops.import_scene.gltf(filepath=f"{c.get('src',n)}/model.glb");bpy.context.view_layer.update()
    ms=[]
    for o in list(bpy.context.scene.objects):
        if o.type!="MESH" or not len(o.data.polygons):continue
        label=o.name+"|"+"|".join(m.name for m in o.data.materials if m)
        if c.get("keep") and not re.search(c["keep"],label):continue
        if c.get("drop") and re.search(c["drop"],label):continue
        ms.append(o)
    dg=bpy.context.evaluated_depsgraph_get();new=[]
    for o in ms:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant()<0:me.flip_normals()
        uv=me.uv_layers
        # Every part needs the same name for its picture coordinates.
        if uv:
            a=[l for l in uv if l.active_render] or [uv[0]]
            keep=a[0].name
            for l in [l.name for l in uv if l.name!=keep]:uv.remove(uv[l])
            uv[0].name="old"
        else:uv.new(name="old")
        p=bpy.data.objects.new("p",me);bpy.context.scene.collection.objects.link(p);new.append(p)
    for o in list(bpy.context.scene.objects):
        if o not in new:bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in new:o.select_set(True)
    bpy.context.view_layer.objects.active=new[0]
    if len(new)>1:bpy.ops.object.join()
    return bpy.context.view_layer.objects.active
def norm(o,c):
    o.data.transform(Matrix.Rotation(math.radians(c.get("rot",0)),4,"Z"))
    if "crop" in c:
        lo,hi=box(o);a,b,cc,d=c["crop"];s=hi-lo;bm=bmesh.new();bm.from_mesh(o.data)
        bad=[f for f in bm.faces if not(lo.x+a*s.x<=f.calc_center_median().x<=lo.x+b*s.x and lo.y+cc*s.y<=f.calc_center_median().y<=lo.y+d*s.y)]
        bmesh.ops.delete(bm,geom=bad,context="FACES");bm.to_mesh(o.data);bm.free()
    if "cutz" in c:
        lo,hi=box(o);z=lo.z+(hi.z-lo.z)*c["cutz"];bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,z),plane_no=(0,0,1),clear_inner=True);bm.to_mesh(o.data);bm.free()
    lo,hi=box(o);s=hi-lo;k=1/max(s.x,s.y) if c.get("by")!="h" else 1/s.z
    m=(lo+hi)/2;o.data.transform(Matrix.Scale(k,4)@Matrix.Translation((-m.x,-m.y,-lo.z)))
def slim(o,c):
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4)
    bm.to_mesh(o.data);bm.free()
    n=sum(len(p.vertices)-2 for p in o.data.polygons);want=c.get("tris",6000)
    if n>want:
        d=o.modifiers.new("d","DECIMATE");d.ratio=want/n;d.use_collapse_triangulate=True
        only(o);bpy.ops.object.modifier_apply(modifier="d")
    me=o.data
    if "custom_normal" in me.attributes:me.attributes.remove(me.attributes["custom_normal"])
    me.shade_smooth();me.set_sharp_from_angle(angle=math.radians(c.get("angle",38)))
    return n,sum(len(p.vertices)-2 for p in me.polygons)
def shade(c):
    # Base colour, darkened in the corners, as light: baking light copies it exactly.
    for m in bpy.data.materials:
        if not m.use_nodes:
            m.use_nodes=True
        t=m.node_tree;N=t.nodes;L=t.links
        out=next((x for x in N if x.type=="OUTPUT_MATERIAL" and x.is_active_output),None) or N.new("ShaderNodeOutputMaterial")
        src=None;val=(0.6,0.6,0.6,1)
        p=next((x for x in N if x.type=="BSDF_PRINCIPLED"),None) or next((x for x in N if x.type in("BSDF_DIFFUSE","EMISSION","BACKGROUND")),None)
        if p:
            i=p.inputs["Base Color"] if "Base Color" in p.inputs else p.inputs["Color"]
            if i.links:src=i.links[0].from_socket
            else:val=tuple(i.default_value)
        if src is None:
            r=N.new("ShaderNodeRGB");r.outputs[0].default_value=val;src=r.outputs[0]
        if re.search(c.get("bricks","^$"),m.name):
            co=N.new("ShaderNodeTexCoord");q=N.new("ShaderNodeVectorMath");q.operation="DOT_PRODUCT";q.inputs[1].default_value=(1,1,0);L.new(co.outputs["Object"],q.inputs[0]);sp=N.new("ShaderNodeSeparateXYZ");L.new(co.outputs["Object"],sp.inputs[0]);cm=N.new("ShaderNodeCombineXYZ");L.new(q.outputs["Value"],cm.inputs[0]);L.new(sp.outputs[2],cm.inputs[1])
            bk=N.new("ShaderNodeTexBrick");bk.inputs["Scale"].default_value=c.get("bs",13);bk.inputs["Color1"].default_value=(.50,.17,.075,1);bk.inputs["Color2"].default_value=(.33,.1,.05,1);bk.inputs["Mortar"].default_value=(.55,.3,.17,1);bk.inputs["Mortar Size"].default_value=.012;L.new(cm.outputs[0],bk.inputs[0]);nz=N.new("ShaderNodeTexNoise");nz.inputs["Scale"].default_value=6;nz.inputs["Detail"].default_value=6;L.new(co.outputs["Object"],nz.inputs[0]);mm=N.new("ShaderNodeMix");mm.data_type="RGBA";mm.blend_type="OVERLAY";mm.inputs["Factor"].default_value=.7;L.new(bk.outputs[0],mm.inputs[6]);L.new(nz.outputs[0],mm.inputs[7]);src=mm.outputs[2]
        g=N.new("ShaderNodeGamma");g.inputs[1].default_value=c.get("gamma",1);L.new(src,g.inputs[0])
        h=N.new("ShaderNodeHueSaturation");h.inputs["Hue"].default_value=.5+c.get("hue",0);h.inputs["Saturation"].default_value=c.get("sat",1.1);h.inputs["Value"].default_value=c.get("gain",1);L.new(g.outputs[0],h.inputs["Color"])
        col=h.outputs[0]
        for key,tint in c.get("tint",{}).items():
            if re.search(key,m.name):
                x=N.new("ShaderNodeMix");x.data_type="RGBA";x.blend_type="COLOR";x.inputs["Factor"].default_value=.85
                x.inputs[6].default_value=col.node.inputs["Color"].default_value;L.new(col,x.inputs[6]);x.inputs[7].default_value=(*tint,1);col=x.outputs[2]
        ao=N.new("ShaderNodeAmbientOcclusion");ao.inputs["Distance"].default_value=c.get("reach",.18);ao.samples=8
        mp=N.new("ShaderNodeMapRange");mp.inputs["To Min"].default_value=c.get("dark",.42);L.new(ao.outputs["AO"],mp.inputs["Value"])
        mu=N.new("ShaderNodeVectorMath");mu.operation="SCALE";L.new(col,mu.inputs[0]);L.new(mp.outputs[0],mu.inputs["Scale"])
        al=p.inputs["Alpha"].links if p and "Alpha" in p.inputs else None
        av=N.new("ShaderNodeEmission");av.name="ALPHA";av.inputs[0].default_value=(1,1,1,1)
        if al:L.new(al[0].from_socket,av.inputs[0])
        e=N.new("ShaderNodeEmission");e.name="COLOUR";L.new(mu.outputs[0],e.inputs[0]);L.new(e.outputs[0],out.inputs["Surface"])
def bake(o,c,n):
    me=o.data
    if not me.uv_layers:me.uv_layers.new(name="old")
    for v in me.uv_layers:v.active_render=v.name=="old"
    new=me.uv_layers.new(name="new",do_init=False);me.uv_layers.active=new
    only(o);bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(c.get("uva",60)),island_margin=.0015,area_weight=.6,scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for l in me.uv_layers["new"].uv:l.vector=(min(1,max(0,l.vector.x)),min(1,max(0,l.vector.y)))
    px=c.get("tex",512);im=bpy.data.images.new(n,px,px,alpha=bool(c.get("alpha")));im.alpha_mode="CHANNEL_PACKED"
    if not me.materials:me.materials.append(bpy.data.materials.new("x"))
    for m in {m for m in me.materials if m}|set():
        t=m.node_tree.nodes.new("ShaderNodeTexImage");t.image=im;m.node_tree.nodes.active=t
        # Pictures without a mapping must keep reading the old coordinates.
        for x in [x for x in m.node_tree.nodes if x.type=="TEX_IMAGE" and x is not t and not x.inputs[0].links]:
            u=m.node_tree.nodes.new("ShaderNodeUVMap");u.uv_map="old";m.node_tree.links.new(u.outputs[0],x.inputs[0])
        for x in [x for x in m.node_tree.nodes if x.type=="UVMAP"]:x.uv_map="old"
    cut=None
    if c.get("alpha"):
        def way(k):
            for m in {m for m in me.materials if m}:
                t=m.node_tree;out=next(x for x in t.nodes if x.type=="OUTPUT_MATERIAL" and x.is_active_output)
                if k in t.nodes:t.links.new(t.nodes[k].outputs[0],out.inputs["Surface"])
        import numpy as np
        way("ALPHA");bpy.ops.object.bake(type="EMIT",margin=1,margin_type="EXTEND");cut=np.array(im.pixels[:]).reshape(-1,4)[:,0].copy();way("COLOUR")
    bpy.ops.object.bake(type="EMIT",margin=6,margin_type="EXTEND")
    if cut is not None:
        q=np.array(im.pixels[:]).reshape(-1,4);on=cut>.4;q[~on,:3]=q[on,:3][q[on,:3].sum(1)>1.2].mean(0);q[:,3]=np.where(on,1,.02);im.pixels=q.ravel().tolist();im.update()
    me.uv_layers.remove(me.uv_layers["old"]);me.uv_layers[0].name="UVMap"
    for a in [a.name for a in me.color_attributes]:me.color_attributes.remove(me.color_attributes[a])
    m=bpy.data.materials.new(n);m.use_nodes=True;p=m.node_tree.nodes["Principled BSDF"]
    t=m.node_tree.nodes.new("ShaderNodeTexImage");t.image=im;m.node_tree.links.new(t.outputs[0],p.inputs["Base Color"])
    p.inputs["Roughness"].default_value=c.get("rough",.75);p.inputs["Metallic"].default_value=c.get("metal",0)
    if c.get("alpha"):
        rr=m.node_tree.nodes.new("ShaderNodeMath");rr.operation="ROUND";m.node_tree.links.new(t.outputs[1],rr.inputs[0]);m.node_tree.links.new(rr.outputs[0],p.inputs["Alpha"])
    me.materials.clear();me.materials.append(m)
    for f in me.polygons:f.material_index=0
def save(o,n):
    o.name=o.data.name=n;im=bpy.data.images.get(n)
    only(o);bpy.ops.export_scene.gltf(filepath=f"out/{n}.glb",export_format="GLB",use_selection=True,export_tangents=False,export_animations=False,export_image_format="AUTO")
def photo(o,n):
    s=bpy.context.scene;w=bpy.data.worlds.new("w");s.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[0].default_value=(.8,.85,.95,1);w.node_tree.nodes["Background"].inputs[1].default_value=.7
    l=bpy.data.lights.new("s","SUN");l.energy=3.2;l.angle=.05;lo=bpy.data.objects.new("s",l);lo.rotation_euler=(.7,.1,-.7);s.collection.objects.link(lo)
    a,b=box(o);c=(a+b)/2;r=(b-a).length/2;cam=bpy.data.cameras.new("c");co=bpy.data.objects.new("c",cam);s.collection.objects.link(co)
    cam.type="ORTHO";cam.ortho_scale=r*1.95;d=Vector((.3,-1,.75)).normalized();co.location=c+d*r*5;co.rotation_euler=(-d).to_track_quat("-Z","Y").to_euler();cam.clip_end=r*30
    s.camera=co;s.render.resolution_x=s.render.resolution_y=320;s.cycles.samples=24;s.cycles.use_denoising=True;s.render.film_transparent=True
    s.render.filepath=os.path.abspath(f"prev/{n}.png");bpy.ops.render.render(write_still=True)
def run(n):
    c=A[n];t=time.time();fresh()
    if "make" in c:
        import made;o=getattr(made,c["make"])(c)
        for v in o.data.uv_layers:v.name="old"
    else:o=load(n,c)
    norm(o,c);k=slim(o,c);shade(c);bake(o,c,n);save(o,n);photo(o,n)
    a,b=box(o);print("DONE",n,k,[round(v,2) for v in b-a],os.path.getsize(f"out/{n}.glb")//1024,"KB",round(time.time()-t,1),"s",flush=True)
if __name__=="__main__":
    import traceback
    for n in sys.argv[sys.argv.index("--")+1:]:
        try:run(n)
        except Exception:print("FAIL",n,traceback.format_exc(),flush=True)
