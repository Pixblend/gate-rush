// Gate Rush 0.12 • Blender library. Distances are in metres until placement.
// A mesh is stored once. Each placement carries its own local matrix and material overrides.
const AirportAssets = await (async () => {
  const unpack = s => {
    const data = atob(s), dst = new Uint8Array(data.length);
    for(let i=0;i<dst.length;++i) dst[i] = data.charCodeAt(i);
    return dst;
  };
  const compressed = unpack('/*__AIRPORT_DATA__*/');
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const pack = await new Response(stream).json();
  if (pack.format !== 1 || !pack.models.T1) throw Error('Unsupported airport pack');
  const cache = new Map(), decoded = new Map(), placed = new Set(), night = { value:0 };
  const labels = Object.fromEntries(Object.entries(pack.models).map(([k,v])=>[k,v.title]));
  function raw(id, full) {
    const record = pack.meshes[id], level = !full && record[2] ? 2 : 1, k = 2*id+level;
    if (decoded.has(k)) return decoded.get(k);
    const [min,range,v,t,s] = record[level];
    const q = new Uint16Array(unpack(v).buffer), positions = new Float32Array(q.length);
    for(let i=0;i<q.length;i++) positions[i] = min[i%3]+range[i%3]*q[i]/65535;
    const geo = {positions,faces:new Uint16Array(unpack(t).buffer), slots:unpack(s)};
    decoded.set(k, geo);
    return geo;
  }
  // Two draw calls at most per batch: opaque and translucent. Keep the actual
  // Principled color, roughness, metalness, alpha and emission per vertex.
  // One seamless data texture, sampled in model space. Mipmaps keep the
  // finish on metal panels steady while zooming and orbiting the camera.
  const grain=(()=>{
    const size=128, bytes=new Uint8Array(size*size*4);
    let seed=910759;
    for(let i=0;i<bytes.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      bytes[i]=seed>>>24;
    }
    const t=new THREE.DataTexture(bytes,size,size);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
    t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
    return t;
  })();
  function surface(glass) {
    const m = new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,
      transparent:glass,depthWrite:!glass,envMapIntensity:glass?1.32:.78,roughness:1,metalness:1});
    m.forceSinglePass=true;
    m.onBeforeCompile = shader => {
      shader.uniforms.airportNight=night;
      shader.uniforms.grainMap={value:grain};
      const channels='varying vec3 vSurface, vGlow, vPart, vCurve;\n';
      shader.vertexShader = channels+'attribute vec3 surfaceData; attribute vec3 radiance;\n'+
        shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vSurface=surfaceData;vGlow=radiance;vPart=position;vCurve=transformedNormal;`);
      shader.fragmentShader=channels+'uniform float airportNight; uniform sampler2D grainMap;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          vec2 uvPart=vPart.xy+vPart.z*vec2(.651,-.842);
          vec3 grain=texture2D(grainMap,uvPart*vec2(.068,.231)).rgb-.5;
          float satin=smoothstep(.22,.62,vSurface.y);
          float detail=grain.r*.029+grain.b*.012;
          diffuseColor.rgb*=1.+detail*(.52+satin);
          float roughnessFactor=clamp(vSurface.x+detail+grain.g*.045*satin,.085,1.);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          // Use interpolated normals only on shallow curves. Preserve sharp
          // construction edges, cabinet faces and window corners.
          vec3 curve=vCurve*inversesqrt(max(dot(vCurve,vCurve),.00001))*faceDirection;
          float curved=(abs(vSurface.y-.38)<.006 && abs(vSurface.x-.29)<.006)?smoothstep(.88,.96,dot(curve,normal)):0.;
          normal=normalize(mix(normal,curve,curved));`)
        .replace('#include <emissivemap_fragment>',`
          totalEmissiveRadiance+=vGlow*(.78+.54*airportNight);
          if(vSurface.z<.99){
            float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
            diffuseColor.a*=mix(vSurface.z,.83,edge);
            if(vSurface.z<.4){
              // Warm practical lights alternate with cooler sections of the hall.
              float bay=.5+.5*cos(vPart.x*1.0472);
              float light=.48+.44*bay+.08*cos(vPart.y*3.);
              totalEmissiveRadiance+=vec3(1.,.409,.09)*light*(.41+airportNight*.64)*(1.-edge);
            }
          }`);
    };
    return m;
  }
  const materials = [surface(false),surface(true)];
  function merge(parts,full) {
    const batches = [[],[]], sizes = [0,0], result = [];
    for (const [name,id,matrix,ids] of parts) {
      const geo = raw(id,full);
      const classes = new Set(ids.map(i=>+(pack.materials[i][4]<.999)));
      for(const c of classes) {
        batches[c].push({geo,matrix,ids,name});
        sizes[c]+=geo.faces.length;
      }
    }
    for (let layer=0;layer<2;layer++) {
      if(!sizes[layer])continue;
      const limit=sizes[layer], pos=new Float32Array(3*limit), rgb=new Uint16Array(3*limit),
        pbr=new Uint8Array(3*limit), glow=new Float32Array(3*limit), idx=new Uint32Array(limit);
      const tanks=[];
      let nv=0,ni=0;
      for(const {geo:{positions:v,faces,slots},matrix:a,ids,name} of batches[layer]){
        const first=nv;
        const last=new Int32Array(v.length/3).fill(-1), indices=new Uint32Array(last.length);
        const reverse = a[0]*(a[5]*a[10]-a[6]*a[9])-a[1]*(a[4]*a[10]-a[6]*a[8])+a[2]*(a[4]*a[9]-a[5]*a[8])<0;
        for(let f=0;f<slots.length;f++){
          const id=ids[slots[f]], m=pack.materials[id];
          if (+(m[4]<.999)!==layer) continue;
          for(let j=0;j<3;j++){
            const vertex=faces[3*f+(reverse?2-j:j)];
            if(last[vertex]!==id){
              last[vertex]=id; indices[vertex]=nv;
              const x=v[vertex*3],y=v[vertex*3+1],z=v[vertex*3+2], i=3*nv++;
              // Blender +Z up, -Y front to Three +Y up, +Z front.
              pos[i]=a[0]*x+a[1]*y+a[2]*z+a[3];
              pos[i+1]=a[8]*x+a[9]*y+a[10]*z+a[11];
              pos[i+2]=-(a[4]*x+a[5]*y+a[6]*z+a[7]);
              for(let k=0;k<3;k++){
                rgb[i+k]=Math.round(65535*m[1][k]); pbr[i+k]=Math.round(255*m[k+2]);
                glow[i+k]=m[5][k]*m[6];
              }
            }
            idx[ni++]=indices[vertex];
          }
        }
        if(name==='fuel_truck_tank')tanks.push([first,nv]);
      }
      if(!nv)continue;
      const geo=new THREE.BufferGeometry();
      const attr=(name,data,normalized=false)=>geo.setAttribute(name,new THREE.BufferAttribute(data.slice(0,nv*3),3,normalized));
      attr('position',pos);attr('color',rgb,true);attr('surfaceData',pbr,true);attr('radiance',glow);
      geo.setIndex(new THREE.BufferAttribute(nv>65535?idx.slice(0,ni):new Uint16Array(idx.subarray(0,ni)),1));
      geo.computeVertexNormals();geo.computeBoundingSphere();
      // The tanker has two elliptical heads on a straight barrel. Use the
      // analytic normal even at duplicated cap vertices and UV seams.
      const normal=geo.attributes.normal, axis=new THREE.Vector3();
      for(const [start,end] of tanks)for(let i=start;i<end;i++){
        const x=pos[3*i];
        axis.set((x-THREE.MathUtils.clamp(x,-1.289,3.321))*(1.122/.744)**2,pos[3*i+1]-2.386,pos[3*i+2]).normalize();
        normal.setXYZ(i,axis.x,axis.y,axis.z);
      }
      result.push({geo,layer});
    }
    return result;
  }
  function model(code,variant='all',filter=null,full=false) {
    const source=pack.models[code], key=code+':'+variant+':'+full;
    if(!source)throw Error('Missing airport model '+code);
    if(!full)placed.add(code);
    if(!cache.has(key)){
      const parts=filter?source.parts.filter(([n,id,t,ids,c])=>filter(n,c,t)):source.parts;
      if(!parts.length)throw Error('Empty airport model '+key);
      if(code==='T1'&&!full)for(const part of parts){
        const ref=origins.get(part[1]); if(ref)placed.add(ref);
      }
      cache.set(key,merge(parts,full));
    }
    const group=new THREE.Group();
    group.name=code+'_'+variant; group.userData.airportAsset=code;
    for(const {geo,layer} of cache.get(key)){
      const mesh=new THREE.Mesh(geo,materials[layer]);
      mesh.name=key+(layer?'_glass':'_solid'); mesh.castShadow=!layer;mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  const origins=new Map();
  for(const [code,m] of Object.entries(pack.models))if(code!=='T1')for(const p of m.parts)origins.set(p[1],code);
  function put(parent,obj,x,y,z,scale=1,yaw=0) {
    const g=typeof obj==='string'?model(obj):obj;
    g.position.set(x,y,z);g.rotation.y=yaw;
    if(Array.isArray(scale))g.scale.set(...scale);else g.scale.setScalar(scale);
    parent.add(g);return g;
  }
  function localMaterial(m){
    const c=m.clone(); c.onBeforeCompile=m.onBeforeCompile; c.forceSinglePass=m.forceSinglePass;return c;
  }
  const fallbackModels={"checkin":["IN01","IN03"],"security":["IN04","IN06"],"infodesk":["SI11","IN01"],"bench":["MO01"],"plant":["MO05"],"trash":["MO06"],"staff_baggage":["VE01","VE03","VE04"],"staff_fuel":["VE09"]}; // A development server can still be serving an earlier JSON table.
  function furniture(type) {
    const [first,second]=CATALOG[type]?.BrowserModels||fallbackModels[type]||[];
    const g=new THREE.Group(), item=(...args)=>put(g,...args);
    switch(type){
      case 'checkin':
        item(first,-.47,0,0,1.03); item(second,.91,0,.03,.87);break;
      case 'security':
        item(first,-.69,0,0,.94); item(second,.69,0,0,[.394,.83,.88],Math.PI/2);break;
      case 'bench': item(first,0,0,0,[1.42,1.03,1.12]);break;
      case 'plant': item(first,0,0,0,.91);break;
      case 'trash': item(first,0,0,0,.98);break;
      case 'infodesk': item(first,-.95,0,0,.94);item(second,.48,0,0,1.06);break;
      default:return null;
    }
    g.traverse(o=>{if(o.isMesh)o.material=localMaterial(o.material);});
    return g;
  }
  function ground(type){
    const g=new THREE.Group();
    const [main,trailerA,trailerB]=CATALOG[type].BrowserModels||fallbackModels[type];
    if(type==='staff_fuel')put(g,main,0,0,0,.345,Math.PI);
    else {
      put(g,main,.19,0,0,.238,Math.PI);
      for(let j=0;j<2;j++){
        const code=j?trailerB:trailerA, x=-1.14-j*1.04;
        put(g,model(code,'empty',n=>!n.includes('suitcase')),x,0,0,.355,Math.PI);
        for(let k=0;k<3;k++){
          const b=put(g,model(code,'load'+k,n=>n.includes('suitcase')&& (Number(n.slice(-2))-1)%3===k),x,0,0,.355,Math.PI);
          b.name='bag'+(3*j+k); b.visible=false;
        }
      }
    }
    return g;
  }
  // Only for fixed placements sharing one parent. Keep glass individually
  // sortable and leave all moving vehicles, bridges and cutaways alone.
  function instanceFixed(parent){
    const groups=new Map();
    for(const g of parent.children){
      if(!g.userData.airportAsset)continue;
      for(const mesh of g.children){
        if(!mesh.isMesh||mesh.material!==materials[0])continue;
        if(!groups.has(mesh.geometry))groups.set(mesh.geometry,[]);
        groups.get(mesh.geometry).push(mesh);
      }
    }
    for(const [geo,list] of groups){
      if(list.length<2)continue;
      const batch=new THREE.InstancedMesh(geo,materials[0],list.length);
      batch.castShadow=batch.receiveShadow=true;
      batch.name=list[0].parent.name+'_instances';
      list.forEach((mesh,i)=>{
        const g=mesh.parent;
        g.updateMatrix();mesh.updateMatrix();
        batch.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(g.matrix,mesh.matrix));
        g.remove(mesh);
        if(!g.children.length)parent.remove(g);
      });
      batch.computeBoundingSphere();parent.add(batch);
    }
  }
  return {model,put,instanceFixed,labels,furniture,ground,night,placed,localMaterial,
    details:code=>({parts:pack.models[code].parts.length,bounds:pack.models[code].bounds}),
    releasePreview(code){ for(const key of [code+':display:true',code+':displayTop:true']){for(const b of cache.get(key)||[]) b.geo.dispose();cache.delete(key);} }
  };
})();
