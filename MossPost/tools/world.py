# Executed in studio.py namespace.
def meadow():
    w,h=168,336
    y,x=np.mgrid[-16:40:complex(h+1),-14:14:complex(w+1)]
    z=elev(x,y)
    verts=list(zip(x.ravel(),y.ravel(),z.ravel()))
    faces=[(a,a+1,a+w+2,a+w+1) for j in range(h) for a in range(j*(w+1),j*(w+1)+w)]
    me=bpy.data.meshes.new('meadow')
    me.from_pydata(verts,[],faces)
    me.update()
    uv=me.uv_layers.new(name='Ground')
    for loop in me.loops:
        a,b,c=verts[loop.vertex_index]
        uv.data[loop.index].uv=((a+14)/28,(b+16)/56)
    me.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    m=material('ffffff',9)
    ns=m.node_tree.nodes
    bs=ns.get('Principled BSDF')
    def tex(name):
        t=ns.new('ShaderNodeTexImage')
        t.image=bpy.data.images.load(str(out/(name+'.jpg')))
        return t
    m.node_tree.links.new(tex('soil').outputs[0],bs.inputs[0])
    t=tex('relief')
    t.image.colorspace_settings.name='Non-Color'
    normal=ns.new('ShaderNodeNormalMap')
    normal.inputs['Strength'].default_value=.83
    m.node_tree.links.new(t.outputs[0],normal.inputs[1])
    m.node_tree.links.new(normal.outputs[0],bs.inputs['Normal'])
    me.materials.append(m)
    models['meadow']=me
    return place('meadow',(0,0,0))
ground=meadow()
place('bridge',(0,5,0))
water=place('water',(0,0,0))
for y,s in [(-8.7,-1),(15.5,1),(27,-1)]:
    x=float(path(y))
    place('mail',(x+1.69*s,y,float(elev(x+1.69*s,y))-.065),s*.45,1.08)
    place('cottage',(x+4.53*s,y+.82,float(elev(x+4.53*s,y))-.51),s*1.18,1)
def scatter(name,x,y,scale,offset=0):
    place(name,(x,y,float(elev(x,y))+offset),U(-pi,pi),scale)
for i in range(5300):
    y=U(-14,37)
    d=U(1.55,8.6) if i>2300 else U(1.55,3.69)
    x=float(path(y))+pick([-1,1])*d
    r=abs(y-creek(x))
    if r<2.35:continue
    if i<1150:scatter('tuft',x,y,U(.47,1.27))
    elif i<2300:scatter(pick(['clover','tuft','tuft','rock1','rock2']),x,y,U(.2,.89))
    elif i<3370:scatter(pick(['rock0','rock1','rock2']),x,y,U(.24,1.2)*min(2.3,(d-1.35)*.52),-.065)
    elif i<3540:scatter('fern',x,y,U(.48,1.32))
    elif i<3790:scatter('sprig',x,y,U(1,3.88) if d>5 else U(.45,1.32))
    elif i<3950:scatter('daisy',x,y,U(.44,1.05))
    else:scatter('dock',x,y,U(.36,1.9)*min(1.35,(d-1.4)*.69))
for i in range(52):
    y=U(-12,33)
    if abs(y-5)<3.1:continue
    x=float(path(y))+pick([-1,1])*U(2.14,5.6)
    for j in range(3):scatter('cap',x+j*.345,y+U(-.31,.31),U(.52,1.55)/(j*.42+1))
for i in range(410):
    x=U(-13,13)
    if abs(x)<1.58:continue
    y=creek(x)+U(-2.7,2.7)
    scatter(pick(['rock1','rock0','rock2']),x,y,U(.12,.83))
for i in range(1380):
    y=U(-13,36)
    if abs(y-5)<3.3:continue
    x=path(y)+pick([-1,1])*U(.78,1.85)
    scatter(pick(['rock0','rock1','rock2']),x,y,U(.018,.093))
# Slightly out-of-focus giant leaves cast mottled light
for i in range(42):
    y=U(-14,34)
    o=place('dock',(path(y)+U(1.8,9.5),y,8),U(-3,3),U(1.3,3.8))
    o.visible_camera=False
    instances.pop()
start=-8.5
x0=float(path(start))
a0=-.48
z0=float(elev(x0,start))
for name in ('cab','load'):place(name,(x0,start,z0),a0,dyn=True)
for i in [-.56,.56]:
    for j in [-.672,.672]:
        x=x0+i*cos(a0)-j*sin(a0)
        y=start+j*cos(a0)+i*sin(a0)
        place('tire',(x,y,float(elev(x,y))+.29),a0,dyn=True)
ac=-.334
camera((x0+sin(ac)*6.42,start-cos(ac)*6.42,z0+4.88),(x0-sin(ac)*2.27,start+cos(ac)*2.27,z0+.4))
cam.data.lens=31
cam.data.dof.aperture_fstop=.36
cam.data.dof.focus_distance=7.66
S.view_settings.exposure=.86
def render(name):
    S.render.filepath=str(art/(name+'.png'))
    bpy.ops.render.render(write_still=True)
if 'export' not in sys.argv:
    bpy.context.view_layer.update()
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(art/'MossPost.blend'))
    render('reference')
    for o in vehicles:o.hide_render=True
    S.render.resolution_x=512
    S.render.resolution_y=256
    S.cycles.samples=5
    cam.data.dof.use_dof=False
    cam.data.type='PANO'
    cam.data.panorama_type='EQUIRECTANGULAR'
    cam.location=(0,4.8,1.45)
    cam.rotation_euler=(pi/2,0,0)
    S.render.filepath=str(out/'probe.png')
    bpy.ops.render.render(write_still=True)
    bpy.ops.object.select_all(action='DESELECT')
    ground.select_set(True)
    bpy.context.view_layer.objects.active=ground
    m=ground.data.materials[0]
    n=m.node_tree.nodes.new('ShaderNodeTexImage')
    m.node_tree.nodes.active=n
    S.cycles.samples=6
    S.render.bake.margin=3
    for name,typ,size in [('light','DIFFUSE',512),('ao','AO',384)]:
        im=n.image=bpy.data.images.new(name,width=size,height=size*2)
        im.colorspace_settings.name='Non-Color'
        if typ=='DIFFUSE':
            bpy.ops.object.bake(type=typ,pass_filter={'DIRECT','INDIRECT'})
        else:bpy.ops.object.bake(type=typ)
        px=np.array(im.pixels[:],dtype='f')
        print(name,np.percentile(px[::4],[0,25,50,75,97,100]),flush=True)
        if typ=='DIFFUSE':im.pixels.foreach_set((px*.39).clip(0,1))
        im.filepath_raw=str(out/(name+'.png'))
        im.file_format='PNG'
        im.save()
exec((ROOT/'tools/export.py').read_text(encoding='utf8'))
