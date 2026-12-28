def dump(me):
    me.calc_loop_triangles()
    palette=[]
    for m in me.materials:
        code,typ=m.name.split('_')
        palette.append([*bytes.fromhex(code),int(typ)])
    pool={}
    vs=[]
    ix=[]
    for tri in me.loop_triangles:
        for vi in tri.vertices:
            v=me.vertices[vi]
            n=v.normal if tri.use_smooth else tri.normal
            key=(vi,*(round(a*127) for a in n),tri.material_index)
            if key not in pool:
                pool[key]=len(vs)
                vs.append([*[round(a,5) for a in v.co],*key[1:4],*palette[tri.material_index]])
            ix.append(pool[key])
    return [vs,ix]
counts={}
raw={}
for name,me in models.items():
    if name=='meadow':
        np.array([v.co.z for v in me.vertices],dtype='<f4').tofile(out/'height.bin')
        continue
    ob=bpy.data.objects.new('simplifier',me)
    S.collection.objects.link(ob)
    mod=ob.modifiers.new('Adaptive collapse','DECIMATE')
    mod.use_collapse_triangulate=True
    me.calc_loop_triangles()
    hi=len(me.loop_triangles)
    sizes={'rock0':132,'rock1':128,'rock2':118,'tuft':62,'dock':188,'fern':330,'cap':422,'clover':70,'sprig':120,'daisy':222}
    raw[name]=[]
    for target in ([sizes[name],max(12,int(sizes[name]*.21))] if name in sizes else [hi]):
        mod.ratio=min(1,target/hi)
        dep=bpy.context.evaluated_depsgraph_get()
        mesh=ob.evaluated_get(dep).data
        raw[name].append(dump(mesh))
    counts[name]=[hi]+[len(x[1])//3 for x in raw[name]]
    bpy.data.objects.remove(ob,do_unlink=True)
(art/'meshes.json').write_text(json.dumps(raw,separators=(',',':')))
(out/'world.json').write_text(json.dumps(instances,separators=(',',':')))
(art/'triangle-counts.json').write_text(json.dumps(counts,indent=2))
print('Exported',counts,flush=True)
