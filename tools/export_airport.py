"""Blender 5.2: blender -b --factory-startup --disable-autoexec -P tools/export_airport.py -- <Modules folder>"""
import sys,json,gzip,hashlib,base64,math,re
from pathlib import Path
import bpy,bmesh,numpy as np
from mathutils import Matrix

folder=Path(sys.argv[sys.argv.index('--')+1])
dest=Path(__file__).resolve().parents[1]/'assets'
dest.mkdir(exist_ok=True)
pack=dict(format=1,materials=[],meshes=[],models={})
report=dict(format=1,sources={},models={})
palette={}
geometry={}
# Keep simulation layer keys independent of Blender's Outliner names.
terminal_groups={
    "structure_and_floors": "01",
    "ground_floor_facades": "02",
    "upper_floor_facades": "03",
    "gallery_and_railings": "04",
    "roofs_and_skylights": "05",
    "boarding": "06",
    "terminal_interior": "07",
    "cameras": "cameras",
    "backdrop": "backdrop",
    "planters_and_signage": "planters",
    "ground_floor_check_in_and_arrivals": "N0",
    "upper_floor_departure_lounge": "N1",
    "studio_exclude_from_export": "STUDIO",
    "terminal_a_assembly": "TERMINAL",
    "lighting": "lights",
    "gate_a1_and_jet_bridge": "A1",
    "gate_a2_and_jet_bridge": "A2",
    "gate_a3_and_jet_bridge": "A3",
    "gate_a4_and_jet_bridge": "A4"
}
def b64(a):
    return base64.b64encode(a.tobytes()).decode('ascii')
def rnd(a):
    return np.round(np.array(a,dtype='float64'),6).tolist()
def material(m):
    if m.name in palette: return palette[m.name]
    n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    get=lambda k:n.inputs[k].default_value
    rec=[m.name,rnd(get('Base Color')[:3]),round(get('Roughness'),4),round(get('Metallic'),4),round(get('Alpha'),4),rnd(get('Emission Color')[:3]),round(get('Emission Strength'),4)]
    palette[m.name]=len(pack['materials'])
    pack['materials'].append(rec)
    return palette[m.name]
def encode(m):
    # Indexed vertices and one material slot per triangle. All local coordinates in metres.
    v=np.empty(len(m.vertices)*3,dtype='<f4')
    m.vertices.foreach_get('co',v)
    v=v.reshape((-1,3))
    assert 0<len(v)<65536
    lo=v.min(0); size=v.max(0)-lo
    q=np.round((v-lo)*65535/np.maximum(size,1e-8)).clip(0,65535).astype('<u2')
    m.calc_loop_triangles()
    a=np.empty(3*len(m.loop_triangles),dtype=np.int32)
    b=np.empty(len(m.loop_triangles),dtype=np.int32)
    m.loop_triangles.foreach_get('vertices',a)
    m.loop_triangles.foreach_get('material_index',b)
    assert b.max()<256 and b.min()>=0
    return [rnd(lo),rnd(size),b64(q),b64(a.astype('<u2')),b64(b.astype('u1'))]
def cluster(source):
    # Weld short bevel edges only in the gameplay LOD. Respect the shortest
    # dimension of thin panels so both faces survive. Keep the master untouched.
    lo,size,vb,ib,mb=source
    xyz=np.frombuffer(base64.b64decode(vb),'<u2').reshape(-1,3)
    idx=np.frombuffer(base64.b64decode(ib),'<u2').reshape(-1,3)
    if len(idx)<44: return source
    steps=np.clip(np.ceil(np.array(size)/.046),3,65535)
    cells=np.rint(xyz.astype('float64')*steps/65535).astype('int64')
    keys=(cells[:,0]*65536+cells[:,1])*65536+cells[:,2]
    unique,j,remap=np.unique(keys,return_index=True,return_inverse=True)
    faces=remap.reshape(-1)[idx]
    a,b,c=faces.T
    keep=(a!=b)&(a!=c)&(b!=c)
    if keep.sum()<12 or keep.mean()>.93:return source
    # Refit samples on the outside of each cluster so adjacent tiles stay flush.
    q=xyz[j].copy()
    for i in range(3):
        q[cells[j,i]==0,i]=0
        q[cells[j,i]==steps[i],i]=65535
    mats=np.frombuffer(base64.b64decode(mb),dtype='u1')
    if set(mats[keep])!=set(mats):return source
    return [lo,size,b64(q),b64(faces[keep].astype('<u2')),b64(mats[keep])]
def add_mesh(m):
    if m.name in geometry:return geometry[m.name]
    key=len(pack['meshes'])
    geometry[m.name]=key
    full=encode(m)
    low=None
    # Collapse coplanar details and small bevels, but never dissolve a material boundary.
    if len(m.polygons)>16:
        bm=bmesh.new()
        bm.from_mesh(m)
        bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(42),verts=list(bm.verts),edges=list(bm.edges),delimit={'MATERIAL'})
        reduced=bpy.data.meshes.new('airport_lod')
        bm.to_mesh(reduced);bm.free();reduced.update()
        if len(reduced.polygons)>0 and 0<len(reduced.loop_triangles)<.84*len(m.loop_triangles):
            candidate=encode(reduced)
            if np.allclose(candidate[:2],full[:2],atol=.008):low=candidate
        bpy.data.meshes.remove(reduced)
    if not re.search(r'(letter|number|digit|logo|icon|title|schedule|graphic|label)',m.name):
        reduced_lod=cluster(low or full)
        if reduced_lod is not full:low=reduced_lod
    pack['meshes'].append([m.name,full,low])
    return key
def local(o):
    return local(o.parent)@o.matrix_basis if o.parent else o.matrix_basis
def emit(code,title,objects,base):
    pieces=[]; points=[]; count=0
    for o in sorted(objects,key=lambda x:x.name):
        if o.type!='MESH':continue
        mat=base@local(o)
        pts=np.array([mat@v.co for v in o.data.vertices])
        points.extend((pts.min(0),pts.max(0)))
        key=add_mesh(o.data)
        count+=len(o.data.loop_triangles)
        palette_ids=[material(slot.material) for slot in o.material_slots]
        part=[o.name,key,rnd(np.array(mat)[:3].flatten()),palette_ids]
        if code=='T1':
            group=o.users_collection[0].name
            part.append(terminal_groups[group])
        pieces.append(part)
    bounds=[rnd(np.min(points,0)),rnd(np.max(points,0))]
    pack['models'][code]=dict(title=title,bounds=bounds,parts=pieces)
    report['models'][code]=dict(name=title,objects=len(pieces),triangles=count,bounds=bounds)
for project in ('Modules','Terminal'):
    path=folder/('gate_rush_'+project.lower()+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
    report['sources'][path.name]=hashlib.sha256(path.read_bytes()).hexdigest()
    d=bpy.data
    assert not d.images and not d.libraries, 'Pack supports the local, solid-color Principled library only'
    if project=='Modules':
        labels=json.loads((Path(__file__).parent/'model_names.json').read_text('utf8'))
        for c in sorted((c for c in d.collections if c.get('module')),key=lambda c:c['module']):
            code=c['module']
            emit(code,labels[code],c.objects,Matrix.Translation(-c.instance_offset))
        assert set(labels)==set(pack['models']) and len(labels)==89
    else:
        emit('T1','Terminal A',d.collections['terminal_a_assembly'].all_objects,Matrix.Identity(4))
assert len(pack['models']['T1']['parts'])==2977
binary=gzip.compress(json.dumps(pack,ensure_ascii=False,separators=(',',':')).encode('utf-8'),compresslevel=7,mtime=0)
(dest/'airport.grpack').write_bytes(binary)
report.update(sha256=hashlib.sha256(binary).hexdigest(),meshCount=len(geometry),materialCount=len(palette))
(dest/'manifest.json').write_bytes((json.dumps(report,indent=2,ensure_ascii=False)+'\n').encode('utf-8'))
print('EXPORT',len(binary),'bytes',len(geometry),'geometries',len(palette),'materials',len(pack['models']),'models',flush=True)
