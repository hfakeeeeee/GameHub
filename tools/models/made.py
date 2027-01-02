# Places without a usable model, built here with real materials.
import bpy,bmesh,math,random
from mathutils import Vector,Matrix,noise
def mat(name,a,b=None,scale=12,kind="noise",lo=.35,hi=.65,c=None):
    m=bpy.data.materials.get(name)
    if m:return m
    lin=lambda h:tuple((int(h[i:i+2],16)/255)**2.2 for i in(1,3,5))+(1,)
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree;N=t.nodes;L=t.links;p=N["Principled BSDF"]
    if not b:p.inputs["Base Color"].default_value=lin(a);return m
    co=N.new("ShaderNodeTexCoord")
    if kind=="brick":
        x=N.new("ShaderNodeTexBrick");x.inputs["Scale"].default_value=scale;x.inputs["Color1"].default_value=lin(a);x.inputs["Color2"].default_value=lin(b);x.inputs["Mortar"].default_value=lin("#8d8273");x.inputs["Mortar Size"].default_value=.012;L.new(co.outputs["Object"],x.inputs[0]);L.new(x.outputs[0],p.inputs["Base Color"]);return m
    if kind in("tile","stripe"):
        x=N.new("ShaderNodeTexWave");x.bands_direction="X" if kind=="tile" else "Z";x.inputs["Scale"].default_value=scale;x.inputs["Distortion"].default_value=.6;L.new(co.outputs["Object"],x.inputs[0]);f=x.outputs["Fac"] if "Fac" in x.outputs else x.outputs[1]
    elif kind=="slope":
        g=N.new("ShaderNodeNewGeometry");s=N.new("ShaderNodeSeparateXYZ");L.new(g.outputs["Normal"],s.inputs[0]);n=N.new("ShaderNodeTexNoise");n.inputs["Scale"].default_value=scale;n.inputs["Detail"].default_value=6;L.new(co.outputs["Object"],n.inputs[0])
        q=N.new("ShaderNodeMath");q.operation="MULTIPLY_ADD";L.new(n.outputs[0],q.inputs[0]);q.inputs[1].default_value=.9;L.new(s.outputs[2],q.inputs[2]);q2=N.new("ShaderNodeMath");q2.operation="SUBTRACT";L.new(q.outputs[0],q2.inputs[0]);q2.inputs[1].default_value=.45;f=q2.outputs[0]
    else:
        x=N.new("ShaderNodeTexNoise");x.inputs["Scale"].default_value=scale;x.inputs["Detail"].default_value=7;L.new(co.outputs["Object"],x.inputs[0]);f=x.outputs[0]
    r=N.new("ShaderNodeValToRGB");e=r.color_ramp.elements;e[0].position=lo;e[1].position=hi;e[0].color=lin(a);e[1].color=lin(b);L.new(f,r.inputs[0]);L.new(r.outputs[0],p.inputs["Base Color"])
    if c:
        # A second colour in wide patches
        n2=N.new("ShaderNodeTexNoise");n2.inputs["Scale"].default_value=3.2;L.new(co.outputs["Object"],n2.inputs[0]);r2=N.new("ShaderNodeValToRGB");r2.color_ramp.elements[0].position=.47;r2.color_ramp.elements[1].position=.6;L.new(n2.outputs[0],r2.inputs[0])
        mu=N.new("ShaderNodeMath");mu.operation="MULTIPLY";L.new(r2.outputs[0],mu.inputs[0]);L.new(f,mu.inputs[1]);x2=N.new("ShaderNodeMix");x2.data_type="RGBA";L.new(mu.outputs[0],x2.inputs["Factor"]);L.new(r.outputs[0],x2.inputs[6]);x2.inputs[7].default_value=lin(c);L.new(x2.outputs[2],p.inputs["Base Color"])
    return m
class Kit:
    def __init__(s):s.o=[]
    def put(s,bm,m,at=(0,0,0),rot=(0,0,0),size=(1,1,1)):
        me=bpy.data.meshes.new("x");bm.to_mesh(me);bm.free();me.materials.append(m)
        from mathutils import Euler
        me.transform(Matrix.LocRotScale(Vector(at),Euler(rot),Vector(size)))
        o=bpy.data.objects.new("x",me);bpy.context.scene.collection.objects.link(o);s.o.append(o);return o
    def box(s,m,size,at,rot=(0,0,0),bev=0):
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,verts=bm.verts,vec=size)
        if bev:bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=3,profile=.5,affect="EDGES")
        return s.put(bm,m,at,rot)
    def rod(s,m,r1,r2,h,at,n=14,rot=(0,0,0),size=(1,1,1)):
        bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h);return s.put(bm,m,at,rot,size)
    def ball(s,m,r,at,size=(1,1,1),sub=3,rough=0,freq=3,seed=0):
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r)
        if rough:
            for v in bm.verts:v.co+=v.co.normalized()*r*rough*noise.fractal(v.co/r*freq+Vector((seed,seed,0)),1,2,5)
        return s.put(bm,m,at,(0,0,0),size)
    def hip(s,m,w,d,h,at,ridge=.5,eave=.012):
        # A tiled roof with four slopes
        bm=bmesh.new();r=w/2*ridge;z=0
        P=[bm.verts.new(v) for v in[(-w/2,-d/2,0),(w/2,-d/2,0),(w/2,d/2,0),(-w/2,d/2,0),(-r,0,h),(r,0,h),(-w/2,-d/2,-eave),(w/2,-d/2,-eave),(w/2,d/2,-eave),(-w/2,d/2,-eave)]]
        for f in[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4),(1,0,6,7),(2,1,7,8),(3,2,8,9),(0,3,9,6),(6,9,8,7)]:bm.faces.new([P[i] for i in f])
        return s.put(bm,m,at)
    def text(s,m,t,size,at,rot=(math.pi/2,0,0),deep=.004):
        c=bpy.data.curves.new("t","FONT");c.body=t;c.size=size;c.align_x="CENTER";c.align_y="CENTER";c.extrude=deep;c.resolution_u=2
        c.font=bpy.data.fonts.load("C:/Windows/Fonts/arialbd.ttf");o=bpy.data.objects.new("t",c);bpy.context.scene.collection.objects.link(o);bpy.context.view_layer.update()
        bm=bmesh.new();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bm.from_mesh(me);bpy.data.objects.remove(o);return s.put(bm,m,at,rot)
    def field(s,m,n,f,w=1):
        bm=bmesh.new();bmesh.ops.create_grid(bm,x_segments=n,y_segments=n,size=w/2)
        for v in bm.verts:v.co.z=f(v.co.x/w*2,v.co.y/w*2)
        return s.put(bm,m)
    def done(s):
        for o in s.o:
            if not o.data.uv_layers:o.data.uv_layers.new(name="old")
            else:o.data.uv_layers[0].name="old"
        bpy.ops.object.select_all(action="DESELECT")
        for o in s.o:o.select_set(True)
        bpy.context.view_layer.objects.active=s.o[0]
        if len(s.o)>1:bpy.ops.object.join()
        return bpy.context.view_layer.objects.active
def bridge(c):
    import bake
    k=Kit();h=bake.load("hand",{});bake.norm(h,{"by":"h"});me=h.data
    for x,s,mir in((-.25,.86,1),(.25,.86,-1)):
        d=me.copy();d.transform(Matrix.LocRotScale(Vector((x,.1,-.06)),Matrix.Rotation(math.radians(62 if mir>0 else 118),3,"Z"),Vector((s,s*mir,s))))
        if mir<0:d.flip_normals()
        o=bpy.data.objects.new("h",d);bpy.context.scene.collection.objects.link(o);k.o.append(o)
    bpy.data.objects.remove(h)
    gold=mat("gold","#e8a91c","#ffd75a",30);deck=mat("deck","#8a5a2c","#b57c42",60,"tile");g=mat("hill","#2f6b2b","#7fae45",14)
    P=[]
    for i in range(33):
        a=(i/32-.5);P.append(Vector((a*1.12,-.03-.13*math.cos(a*3.0),.47)))
    for a,b in zip(P,P[1:]):
        m=(a+b)/2;d=b-a;r=math.atan2(d.y,d.x);n=Vector((-d.y,d.x,0)).normalized();L=d.length*1.06
        k.box(deck,(L,.088,.014),m,(0,0,r))
        for e in(-1,1):
            k.box(gold,(L,.012,.022),m+n*.048*e,(0,0,r));k.box(gold,(L,.007,.007),m+n*.048*e+Vector((0,0,.058)),(0,0,r));k.box(gold,(.007,.007,.06),m+n*.048*e+Vector((0,0,.03)),(0,0,r))
    for x in(-.5,-.02,.5):k.rod(mat("stone","#b9b2a2","#8d8678",20),.022,.03,.46,(x,-.03-.13*math.cos(x/1.12*3.0),.235),10)
    for i,(x,y,r) in enumerate(((-.3,.16,.2),(.28,.16,.2),(0,.2,.2),(-.45,.0,.14),(.46,.02,.14),(0,-.1,.15))):k.ball(g,r,(x,y,0),(1,.8,.62),4,.35,2.5,i)
    return k.done()
def market(c):
    k=Kit();cream=mat("cream","#f3dfae","#e6c98a",9);tile=mat("tiles","#9c3b22","#d0603a",42,"tile");dark=mat("dark","#3a2b22");white=mat("white","#fff8e6");trim=mat("trim","#c9a765")
    k.box(mat("pave","#b7ada0","#94897c",30),(1.06,.78,.02),(0,0,.01))
    k.box(cream,(.98,.56,.17),(0,.06,.105));k.hip(tile,1.05,.64,.17,(0,.06,.2),.7)
    k.box(cream,(.62,.16,.08),(0,.06,.36));k.hip(tile,.7,.24,.08,(0,.06,.4),.75)
    for x in[i*.075-.4875 for i in range(14)]:
        if abs(x)>.16:
            k.box(dark,(.046,.012,.105),(x,-.222,.075));k.box(trim,(.012,.03,.18),(x+.0375,-.225,.1))
    k.box(mat("awn","#c8402f","#f5e8cf",36,"tile",.48,.52),(.34,.1,.008),(-.33,-.26,.15),(.35,0,0));k.box(mat("awn","#c8402f"),(.34,.1,.008),(.33,-.26,.15),(.35,0,0))
    k.box(cream,(.3,.14,.3),(0,-.24,.16));k.box(trim,(.32,.16,.014),(0,-.24,.235));k.box(trim,(.32,.16,.016),(0,-.24,.315))
    for x in(-.095,0,.095):
        k.box(dark,(.062,.012,.12),(x,-.311,.08));k.rod(dark,.031,.031,.012,(x,-.311,.14),16,(math.pi/2,0,0))
    k.text(mat("red","#b3201c"),"CHỢ BẾN THÀNH",.033,(0,-.314,.275))
    k.box(cream,(.19,.14,.22),(0,-.24,.42))
    for s in(-1,1):k.box(trim,(.018,.15,.22),(s*.092,-.24,.42))
    for r,a in((0,(0,-.316,.45)),(math.pi/2,(.1,-.24,.45)),(-math.pi/2,(-.1,-.24,.45))):
        k.rod(dark,.062,.062,.012,a,28,(math.pi/2,0,r));b=Vector(a)*1;q=Vector((math.sin(r),-math.cos(r),0))*.005;k.rod(white,.052,.052,.012,b+q,28,(math.pi/2,0,r))
        k.box(dark,(.006,.008,.04),b+q*1.8+Vector((0,0,.016)),(0,0,r));k.box(dark,(.03 if r==0 else .006,.008 if r==0 else .03,.006),b+q*1.8+Vector((.012 if r==0 else 0,.012 if r else 0,0)))
    k.box(trim,(.23,.18,.016),(0,-.24,.535));k.hip(tile,.27,.22,.09,(0,-.24,.55),.25);k.rod(trim,.008,.002,.06,(0,-.24,.66),8)
    return k.done()
def camau(c):
    k=Kit();st=mat("stone","#c9c2b4","#9f9789",22);hull=mat("hull","#8e4b25","#b96a35",18,"stripe");sail=mat("sail","#fff9ea","#f0e2c4",5);red=mat("red","#c4241f");blue=mat("blue","#1f5fa8")
    k.rod(st,.46,.48,.05,(0,0,.025),40);k.rod(mat("step","#dcd5c6"),.38,.4,.035,(0,0,.065),40)
    # Hull: a long bowl with raised ends
    bm=bmesh.new();R=[]
    for i in range(17):
        t=i/16*2-1;w=.13*(1-abs(t)**2.4)+.004;z=.1+.15*abs(t)**2.5;R.append([bm.verts.new((t*.4,w*y,zz)) for y,zz in((-1,z+.1),(-.62,z+.02),(0,z-.005),(.62,z+.02),(1,z+.1))])
    for a,b in zip(R,R[1:]):
        for j in range(4):bm.faces.new((a[j],b[j],b[j+1],a[j+1]))
        bm.faces.new((a[4],b[4],b[0],a[0]))
    k.put(bm,hull)
    k.rod(mat("mast","#6d4526"),.011,.008,.92,(-.02,0,.6),10)
    def cloth(x0,w,h,z0,m):
        bm=bmesh.new();G=[]
        for i in range(13):
            v=i/12;ww=w*(1-v)**.75+.004;G.append([bm.verts.new((x0+ww*(j/10),-.06*math.sin(math.pi*j/10)*(1-v*.5),z0+h*v)) for j in range(11)])
        for a,b in zip(G,G[1:]):
            for j in range(10):bm.faces.new((a[j],a[j+1],b[j+1],b[j]))
        bmesh.ops.solidify(bm,geom=bm.faces[:],thickness=.008);return k.put(bm,m)
    cloth(0,.4,.74,.28,sail);cloth(-.05,-.3,.55,.28,sail)
    k.text(red,"MŨI",.085,(.14,-.062,.5));k.text(red,"CÀ MAU",.07,(.17,-.07,.41));k.box(red,(.13,.006,.08),(.05,0,1.0));k.ball(mat("star","#ffd93b"),.02,(.05,-.004,1.0),(1,.3,1),1)
    return k.done()
def terraces(c):
    k=Kit();st=8
    def f(x,y):
        h=.62*math.exp(-((x-.25)**2*1.1+(y-.75)**2*.9))+.3*math.exp(-((x+.75)**2*2+(y-.5)**2*1.2))+.05*math.sin(x*4+y*2)+.05*noise.noise(Vector((x*1.6,y*1.6,3)))
        h=max(0,h)*10;a=math.floor(h);t=h-a;return(a+max(0,(t-.86)/.14))*.058+.02
    m=mat("rice","#7a5a2e","#7fbf3a",10,"slope",.5,.72,c="#e8c544");k.field(m,110,f);return k.done()
def karst(c):
    k=Kit();m=mat("lime","#8f8a7c","#4f8f3c",7,"slope",.34,.52)
    for i,(x,y,r,h) in enumerate(((0,0,.3,1),(.34,.05,.2,.62),(-.3,.1,.17,.45))):
        o=k.ball(m,r,(x,y,r*h*1.1),(1,.9,1.9*h if h<1 else 1.9),5,.3,1.1,i*5+2)
        for v in o.data.vertices:
            if v.co.z<0:v.co.z=0
    return k.done()
def dunes(c):
    k=Kit();m=mat("sand","#d98b45","#f3b973",7)
    def f(x,y):
        e=max(0,1-max(abs(x),abs(y))**6);u=y+.35*math.sin(x*2.2+.5)
        def r(p,w):
            return (1-(-p)/w if p<0 else 1-p/(w*.38)) if -w<p<w*.38 else 0
        h=max(r(u-.55,.9)*.42*(.7+.3*math.sin(x*1.7+2)),r(u+.15,.7)*.26*(.7+.3*math.cos(x*2.3)),r(u+.75,.5)*.16);return e*(max(0,h)+.012*math.sin(u*46+x*5)*(h>.02))+.012
    k.field(m,120,f);return k.done()
def chung(c):
    k=Kit();m=mat("leaf","#1f5a26","#5b9a3a",15,"tile");w=mat("string","#f6ecd0")
    k.box(m,(1,1,.44),(0,0,.22),bev=.09)
    for p in(-.2,.2):
        k.box(w,(1.02,.05,.46),(0,p,.22),bev=.01);k.box(w,(.05,1.02,.46),(p,0,.22),bev=.01)
    k.box(mat("red","#d3261f"),(.3,.3,.02),(0,0,.46),(0,0,math.pi/4));k.text(mat("gold","#ffd75a"),"TẾT",.13,(0,0,.475),(0,0,0));return k.done()
def hotel(c):
    k=Kit();cream=mat("cream","#fbf1dc","#ead9b8",6);glass=mat("glass","#1d5870","#5fb3c9",5);trim=mat("trim","#c9952f");red=mat("red","#c4241f");dark=mat("dark","#31343c");green=mat("green","#2e7a35","#6bb04a",40)
    k.box(mat("pave","#c2b8a6","#9d9484",20),(.66,.6,.02),(0,0,.01))
    k.box(cream,(.56,.44,.13),(0,.02,.085));k.box(glass,(.48,.02,.085),(0,-.2,.07));k.box(red,(.22,.13,.016),(0,-.25,.125))
    for x in(-.095,.095):k.rod(trim,.009,.009,.11,(x,-.3,.065),10)
    for n in range(7):
        z=.165+n*.108;k.box(glass,(.49,.37,.1),(0,.02,z+.045));k.box(cream,(.53,.41,.022),(0,.02,z))
        for x in(-.25,-.125,0,.125,.25):
            k.box(cream,(.022,.41,.108),(x,.02,z+.05))
        for x in(-.1875,-.0625,.0625,.1875):
            k.box(cream,(.1,.06,.01),(x,-.21,z+.012));k.box(trim,(.1,.006,.006),(x,-.238,z+.045));[k.box(trim,(.004,.004,.035),(x+d,-.238,z+.03)) for d in(-.046,-.015,.015,.046)]
            if (n+int(x*100))%3==0:k.ball(green,.016,(x+.03,-.215,z+.03),sub=1)
    k.box(cream,(.57,.45,.03),(0,.02,.935));k.box(cream,(.22,.2,.07),(.12,.08,.98));k.box(mat("pool","#39c6e6","#9beaf5",18),(.2,.16,.01),(-.13,.05,.955))
    for x in(-.2,.2):k.box(dark,(.008,.008,.07),(x,-.17,.98))
    k.box(red,(.52,.016,.115),(0,-.17,1.05));k.text(mat("lit","#ffe58a"),"KHÁCH SẠN",.076,(0,-.181,1.048));return k.done()
def fruit(c):
    # Baskets of the floating market in a row
    import bake,re
    bpy.ops.import_scene.gltf(filepath="marketprops/model.glb");bpy.context.view_layer.update();src={o.name:o for o in bpy.context.scene.objects if o.type=="MESH"};k=Kit()
    def take(rx,at,rot=0,s=1):
        got=[o for n,o in src.items() if re.match(rx,n)];P=[o.matrix_world@Vector(v) for o in got for v in o.bound_box];lo=Vector(map(min,zip(*P)));hi=Vector(map(max,zip(*P)));m=(lo+hi)/2
        for o in got:
            me=o.data.copy();me.transform(Matrix.LocRotScale(Vector(at),Matrix.Rotation(rot,3,"Z"),Vector((s,s,s)))@Matrix.Translation((-m.x,-m.y,-lo.z))@o.matrix_world);p=bpy.data.objects.new("x",me);bpy.context.scene.collection.objects.link(p);k.o.append(p)
    for i,n in enumerate(["Basket_WithCoconuts","GreenCocount_Group","FlatBasket_004","Basket_02_","GreenCocount_Group","Basket_WithCoconuts"]):take(n,(i*.026,(i%2-.5)*.006,0),i)
    for o in src.values():bpy.data.objects.remove(o)
    return k.done()
def plate(c):
    a,b,s=c["col"];k=Kit();m=mat("g",a,b,s,c.get("kind","noise"))
    o=k.box(m,(1,1,.07),(0,0,.035),bev=.02);return k.done()
def coach(c):
    k=Kit();red=mat("cred","#c52a2a");blue=mat("cblue","#1f5fae");cr=mat("ccream","#f2ead8");dark=mat("cdark","#20262e");gl=mat("cglass","#24485c","#6fb2cc",4);gr=mat("croof","#8e959c","#b9bfc4",14)
    k.box(blue,(1,.24,.1),(0,0,.12),bev=.008);k.box(cr,(1,.24,.1),(0,0,.21));k.box(red,(1,.242,.03),(0,0,.275));k.box(gr,(.985,.2,.04),(0,0,.3),bev=.015)
    for x in[i*.1-.35 for i in range(8)]:
        k.box(gl,(.07,.246,.062),(x,0,.212))
    for x in(-.455,.455):k.box(dark,(.05,.246,.14),(x,0,.17))
    for x in(-.34,-.24,.24,.34):k.rod(dark,.038,.038,.2,(x,0,.04),14,(math.pi/2,0,0))
    k.box(dark,(.8,.14,.04),(0,0,.06));k.box(dark,(1.06,.05,.02),(0,0,.06));return k.done()
def xam(c):
    import bake
    k=Kit();h=bake.load("cup",{});bake.norm(h,{"by":"h"});k.o.append(h);w=mat("bamboo","#e0b66a","#f3d699",20);r=mat("tip","#c4241f");random.seed(4)
    for i in range(13):
        a=i*2.4;q=.04+.13*((i%5)/4);tx,ty=math.cos(a)*q,math.sin(a)*q;tilt=(-ty*1.6,tx*1.6,a)
        from mathutils import Euler
        up=Euler((-ty*1.5,tx*1.5,0)).to_matrix()@Vector((0,0,1));b=Vector((tx,ty,.35));L=1.0+random.random()*.18
        k.box(w,(.045,.014,L),b+up*L/2,(-ty*1.5,tx*1.5,0));k.box(r,(.047,.016,.16),b+up*(L-.07),(-ty*1.5,tx*1.5,0))
    return k.done()

def house(c):
    import bake
    k=Kit();h=bake.load("houseurban",{});bake.norm(h,{});k.o.append(h)
    t=mat("rooftile","#8f3219","#d8683c",34,"stripe");k.hip(t,.43,.86,.2,(0,.1,1.02),.25,.02);k.box(mat("ridge","#e9d6b8"),(.03,.34,.025),(0,.1,1.215));return k.done()
