"""Blender 4.5 LTS. Z up, +Y forward. Build linked miniatures, render, bake and export."""
import bpy,bmesh,sys,json,random,os,struct
from pathlib import Path
from math import *
from mathutils import Vector,Matrix,Euler
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from ground import np,path,creek,elev,out
art=ROOT/'art'
random.seed(403)
U=random.uniform
pick=random.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES'
S.render.use_stamp_filename=False
S.cycles.samples=20
S.cycles.max_bounces=4
S.cycles.use_denoising=True
S.render.resolution_x=1440
S.render.resolution_y=900
S.render.resolution_percentage=100
S.world=bpy.data.worlds.new('Skylight')
S.world.use_nodes=True
S.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.73,.96,1)
S.world.node_tree.nodes['Background'].inputs[1].default_value=.56
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
bpy.ops.object.light_add(type='SUN',location=(6,-4,10))
sun=bpy.context.object
sun.rotation_euler=Vector((-.55,.42,-.79)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=6
sun.data.color=(1,.86,.63)
sun.data.angle=.105
bpy.ops.object.camera_add()
cam=S.camera=bpy.context.object
def camera(p,t):
    cam.location=p
    cam.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=34
    cam.data.dof.use_dof=True
    cam.data.dof.focus_distance=(Vector(t)-Vector(p)).length-.9
    cam.data.dof.aperture_fstop=.18
mats={}
def material(c,k=0):
    if (c,k) in mats:return mats[c,k]
    m=bpy.data.materials.new(c+'_'+str(k))
    m.use_nodes=True
    col=[(v/255)**2.2 for v in bytes.fromhex(c)]
    m.diffuse_color=(*col,1)
    b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=m.diffuse_color
    b.inputs['Roughness'].default_value={1:.29,2:.16,5:.11,7:.36}.get(k,.74)
    if k in (2,5,7):b.inputs['Metallic'].default_value=.52
    if k==6:
        b.inputs['Emission Color'].default_value=m.diffuse_color
        b.inputs['Emission Strength'].default_value=1.5
    if k==3:
        b.inputs['Subsurface Weight'].default_value=.055
        b.inputs['Subsurface Scale'].default_value=.05
    mats[c,k]=m
    return m
models={}
instances=[]
vehicles=[]
def make(name):
    global bm,ms
    bm=bmesh.new()
    ms=[]
    models[name]=None
def paint(f,c,k):
    m=material(c,k)
    if m not in ms:ms.append(m)
    f.material_index=ms.index(m)
def close(name):
    bm.normal_update()
    me=bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in ms:me.materials.append(m)
    models[name]=me
def place(name,p,yaw=0,scale=1,dyn=False,rot=None):
    o=bpy.data.objects.new(name,models[name])
    S.collection.objects.link(o)
    o.location=p
    o.rotation_euler=rot or (0,0,yaw)
    o.scale=(scale,)*3
    if dyn:vehicles.append(o)
    else:instances.append([name,*[round(float(a),4) for a in (*p,yaw,scale)]])
    return o
def shape(typ,p,d,c,k=0,rot=(0,0,0),r=0,n=16):
    temp=bmesh.new()
    if typ=='box':
        bmesh.ops.create_cube(temp,size=1)
        for v in temp.verts:v.co=Vector([a*b for a,b in zip(v.co,d)])
        if r:bmesh.ops.bevel(temp,geom=list(temp.edges),offset=r,segments=3,affect='EDGES')
    elif typ=='ell':
        bmesh.ops.create_icosphere(temp,subdivisions=n,radius=1)
        for v in temp.verts:v.co=Vector([a*b for a,b in zip(v.co,d)])
    else:
        bmesh.ops.create_cone(temp,cap_ends=True,segments=n,radius1=d[0],radius2=d[1],depth=d[2])
    mat=rot if isinstance(rot,Matrix) else Euler(rot).to_matrix()
    vs={v:bm.verts.new(Vector(p)+mat@v.co) for v in temp.verts}
    for f in temp.faces:
        face=bm.faces.new([vs[v] for v in f.verts])
        face.smooth=typ=='ell' or (typ=='cone' and len(f.verts)==4)
        paint(face,c,k)
    temp.free()
def box(p,d,c,r=.0,k=0,rot=(0,0,0)):shape('box',p,d,c,k,rot,r)
def ell(p,d,c,k=0,n=2,rot=(0,0,0)):shape('ell',p,d,c,k,rot,n=n)
def rod(a,b,r,c,k=0,n=12,r2=None):
    v=Vector(b)-Vector(a)
    shape('cone',(Vector(a)+Vector(b))*.5,(r,r if r2==None else r2,v.length),c,k,v.to_track_quat('Z','Y').to_matrix(),n=n)
cream='fff1cb'
gold='ffab19'
red='d6371c'
ink='20282a'
steel='9da3a0'
blue='214350'
wood='96522a'
teal='14736b'
make('cab')
box((0,0,.33),(1.16,2.09,.2),ink,.075)
box((0,.45,.66),(1.29,1.24,.65),gold,.145,1)
box((0,.42,1.125),(1.21,1.05,.64),cream,.13,1)
box((0,.404,1.128),(1.227,.87,.455),blue,.083,2)
box((0,.93,1.14),(1.075,.094,.452),blue,.046,2,(-.12,0,0))
box((0,-.112,1.126),(.97,.068,.397),ink,.032)
box((0,-.13,1.126),(.91,.065,.34),blue,.031,2)
box((0,.435,1.476),(1.33,1.18,.157),cream,.077,1)
box((0,.435,1.404),(1.312,1.168,.035),gold,.017,1)
box((0,1.064,.612),(.63,.05,.235),ink,.02)
for i in range(3):box((0,1.095,.55+.06*i),(.61,.019,.018),steel)
for s in [-1,1]:
    box((0,s*1.086,.37),(1.39,.151,.151),cream,.06,1)
    box((s*.632,.079,.811),(.052,.192,.04),steel,.016,7)
    rod((s*.6,.76,.935),(s*.79,.74,1.023),.022,ink)
    box((s*.79,.74,1.08),(.14,.08,.19),ink,.039)
    box((s*.79,.702,1.08),(.11,.02,.157),steel,.009,2)
    rod((s*.463,1.02,.65),(s*.463,1.094,.65),.134,steel,7,24)
    rod((s*.463,1.095,.65),(s*.463,1.108,.65),.101,'ffe497',6,24)
    box((s*.49,-1.108,.474),(.22,.058,.085),red,.024,6)
    for yy in [-.673,.66]:box((s*.625,yy,.558),(.19,.71,.115),gold,.048,1)
box((0,-.615,.526),(1.311,1.026,.172),gold,.041,1)
for i in range(2):
    z=.667+i*.154
    for s in [-1,1]:
        box((.618*s,-.642,z),(.077,1.01,.135),'c77c37',.014,4)
        box((.544*s,-1.156,.739),(.075,.036,.398),ink,.012)
        for h in [.65,.83]:rod((s*.544,-1.173,h),(s*.544,-1.19,h),.018,cream,n=8)
    box((0,-1.112,z),(1.28,.078,.135),'c37a34',.014,4)
box((0,-1.16,.747),(.44,.026,.225),teal,.01)
box((0,-1.178,.747),(.243,.012,.137),cream)
for s in [-1,1]:rod((s*.115,-1.19,.809),(0,-1.19,.737),.01,teal,n=6)
# Roof rack and amber beacon
for s in [-1,1]:rod((s*.45,.031,1.57),(s*.45,.84,1.57),.023,ink)
for y in [.08,.76]:rod((-.48,y,1.6),(.48,y,1.6),.02,ink)
rod((0,.46,1.535),(0,.46,1.59),.114,ink)
ell((0,.46,1.609),(.089,.089,.086),'ff6817',6)
close('cab')
make('load')
for x,y,z,w,d,h,c in [(-.22,-.649,.839,.613,.733,.45,'dba354'),(.311,-.594,.934,.408,.656,.64,'369087'),(-.2,-.649,1.14,.5,.51,.15,'ef6331')]:
    box((x,y,z),(w,d,h),c,.032)
    box((x,y,z),(.048,d+.012,h+.012),cream,.005)
    box((x,y,z),(w+.012,.048,h+.015),cream,.005)
    box((x+w*.244,y-d*.25,z+h*.5+.004),(.099,.093,.011),cream)
close('load')
make('tire')
rod((-.136,0,0),(.136,0,0),.269,ink,n=32)
for i in range(20):
    t=i*pi/10
    box((0,.27*cos(t),.27*sin(t)),(.273,.038,.056),'303034',.009,0,(t,0,.1*(-1)**i))
for s in [-1,1]:
    for r,x,c in [(.19,.14,'101112'),(.156,.15,cream),(.106,.16,steel),(.066,.17,gold)]:
        rod((0,0,0),(s*x,0,0),r,c,1,20)
close('tire')
# Curved leaves with central folds and tapered tips
def leaf(o,t,L,W,H,c,arch=.28,n=7):
    prev=None
    for j in range(n+1):
        a=j/n
        w=W*(sin(pi*a)**.78+.015)
        p=Vector(o)+Vector((L*a*cos(t),L*a*sin(t),H*a+arch*L*sin(pi*a)))
        row=[bm.verts.new(p+Vector((-sin(t)*w*i,cos(t)*w*i,w*(.23*abs(i)+.09*i)))) for i in (-1,0,1)]
        if prev:
            for i in range(2):
                f=bm.faces.new([prev[i],row[i],row[i+1],prev[i+1]])
                f.smooth=True
                paint(f,c,3)
        prev=row
for kind in ['tuft','dock','clover','daisy','fern','sprig']:
    make(kind)
    if kind in ('dock','tuft'):
        for i in range(11 if kind=='dock' else 8):
            t=i*2.4
            l=U(.36,.86) if kind=='dock' else U(.1,.31)
            leaf((0,0,-.043),t,l,U(.12,.211) if kind=='dock' else .027,U(.1,.75) if kind=='dock' else U(.12,.38),pick(['458135','749c22','94b444','377641','659423']),.41,9 if kind=='dock' else 4)
    if kind in ('daisy','clover'):
        for i in range(3):
            x,y=U(-.2,.2),U(-.22,.22)
            z=U(.38,.74) if kind=='daisy' else U(.16,.349)
            rod((0,0,-.033),(x,y,z),.012,'80a334',3,6)
            if kind=='daisy':
                for j in range(10):leaf((x,y,z),j*pi/5,.151,.041,U(-.05,.05),cream,.17,4)
                ell((x,y,z+.019),(.066,.066,.045),'ffb315',3)
            else:
                for j in range(3):leaf((x,y,z),i+j*pi*2/3,.191,.097,.052,pick(['53832b','66a339','97b435']),.26,5)
    if kind=='fern':
        for b in range(5):
            t=b*1.257
            def fr(a):return (cos(t)*a,sin(t)*a,1.9*a-1.36*a*a)
            for i in range(10):
                a=(i+1)/11
                rod(fr(i/11),fr(a),.012,'779330',3,5)
                for s in [-1,1]:leaf(fr(a),t+s*1.02,.28*sin(a*pi)**.55,.052,.075,pick(['579631','82aa39','468537']),.14,4)
    if kind=='sprig':
        rod((0,0,-.12),(.23,.03,2.3),.048,'5e8425',3,8,.026)
        for i in range(7):leaf((.1+i*.02,0,.67+i*.24),2.4*i,1.04-i*.044,.26,.42,'44863c',.38)
    close(kind)
for j in range(3):
    name='rock'+str(j)
    make(name)
    ell((0,0,.044),(.87,.71,.49+j*.17),['77756e','565451','a59a84'][j],8,4)
    for v in bm.verts:
        x,y,z=v.co
        v.co*=1+.082*sin(6*x+3*y)*cos(6*z)+.051*sin(7*y+9*z)+.025*cos(16*x-13*y)
        if v.co.z>.34:v.co.z=.34+(v.co.z-.34)*.63
    close(name)
make('cap')
rod((0,0,-.07),(.02,0,.62),.106,cream,n=16,r2=.064)
ell((0,0,.58),(.338,.338,.113),'ffdda4',n=3)
ell((0,0,.645),(.361,.361,.24),'d73b16',1,4)
for i in range(17):
    t=i*2.4
    a=.28*sqrt(i/16)
    ell((cos(t)*a,sin(t)*a,.64+.24*sqrt(1-(a/.361)**2)),(.032,.032,.023),cream,n=2)
close('cap')
make('mail')
box((0,0,.49),(.125,.14,1.22),wood,.02,4)
box((0,0,1.14),(.56,.45,.515),red,.101,1)
box((0,-.222,1.2),(.381,.021,.062),ink,.01)
box((0,-.233,1.056),(.228,.014,.128),cream)
for s in [-1,1]:rod((s*.109,-.25,1.115),(0,-.25,1.052),.012,red,n=6)
box((.29,0,1.38),(.038,.054,.437),gold,.008)
box((.29,-.104,1.553),(.042,.193,.131),red,.01)
close('mail')
make('cottage')
box((0,0,1.2),(3.3,2.52,2.8),teal,.05)
for i in range(19):
    x=(i-9)*.176
    box((x,-1.264,1.3),(.163,.081,2.59),pick(['35786a','397f74','398777']),.009,4)
for s in [-1,1]:
    box((.938*s,0,2.802),(2.36,3.216,.18),'a7351e',.047,4,(0,s*.49,0))
    for i in range(15):
        box((.938*s,(i-7)*.218,2.886),(2.34,.204,.108),pick(['c74623','de542c','bc391c']),.047,1,(0,s*.49,0))
    box((.938*s,-1.654,2.8),(2.36,.12,.203),cream,.025,0,(0,s*.49,0))
    box((s*1.602,-1.31,1.15),(.145,.145,2.48),cream)
for i in range(9):box((0,-1.281,2.49+i*.089),(3.21-.345*i,.093,.111),wood,.01,4)
box((-.65,-1.36,.94),(1.02,.154,2.03),cream,.024)
box((-.65,-1.441,.91),(.857,.081,1.91),gold,.021,1)
ell((-.364,-1.522,.81),(.071,.071,.071),ink)
for x,z,w in [(.738,1.302,1.02),(-.64,1.404,.532)]:
    box((x,-1.49,z),(w,.084,w*.871),cream,.027)
    for s in [-1,1]:
        for e in [-1,1]:box((x+s*w*.225,-1.536,z+e*w*.196),(w*.397,.026,w*.334),'ffbe60',.01,6)
box((.9,.536,3.113),(.426,.472,1.412),wood,.04,4)
box((.9,.536,3.786),(.516,.562,.171),cream,.02)
close('cottage')
make('bridge')
for i in range(30):
    y=(i-14.5)*.217
    h=.24*cos(y*.48)
    box((0,y,h-.085),(3.24,.207,.17),pick(['ae7140','975630','b77d46','c68a53']),.019,4,(-.115*sin(y*.48),0,0))
    for s in [-1,1]:rod((s*1.27,y,h),(s*1.27,y,h+.012),.034,ink,n=8)
for s in [-1,1]:
    for i in range(7):
        y=i-3
        h=.24*cos(y*.48)
        box((s*1.502,y,h+.125),(.147,.157,.932),wood,.021,4)
        box((s*1.502,y,h+.597),(.172,.18,.081),cream,.013)
        if i<6:rod((s*1.502,y,h+.42),(s*1.502,y+1,.24*cos((y+1)*.48)+.42),.051,'cb985e',4,8)
close('bridge')
make('water')
box((0,5,-.432),(28,8,.034),'3f9687',k=5)
close('water')
exec((ROOT/'tools/world.py').read_text(encoding='utf8'))
