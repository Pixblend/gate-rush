// Inspect full-detail source meshes without touching simulation time or saves.
const CollectionView = (() => {
  const panel=document.createElement('dialog');
  panel.id='modelLibrary';panel.setAttribute('aria-label','Airport 3D collection');
  panel.innerHTML=`
  <div class="turntable" aria-label="Drag to orbit, scroll to zoom"></div>
  <div class="collectionHead">
    <div><small>GATE RUSH &nbsp; / &nbsp; 3D COLLECTION</small><h2></h2></div>
    <button data-action="exit">Back to menu &nbsp; ×</button>
  </div>
  <div class="collectionBar">
    <button data-action="prev" title="Previous model" aria-label="Previous model">‹</button>
    <select aria-label="Model"></select>
    <button data-action="next" title="Next model" aria-label="Next model">›</button>
    <button data-action="home">Reset view</button>
    <button data-action="open" aria-pressed="false">Open roof</button>
  </div>
  <div class="collectionMeta"><span></span><span>Drag to orbit &nbsp; · &nbsp; Scroll to zoom</span></div>`;
  document.body.appendChild(panel);
  const local=s=>panel.querySelector(s),surface=local('.turntable'), select=local('select');
  const families={T1:'Complete airport buildings',FA:'Facades',TO:'Roofs',PA:'Gates and jet bridges',AT:'Air traffic control',IN:'Passenger services',MO:'Furniture',SI:'Signs and displays',VE:'Ground vehicles',UT:'Utilities',PI:'Airfield'};
  for(const [family,title] of Object.entries(families)){
    const group=document.createElement('optgroup');group.label=title;
    for(const [code,label] of Object.entries(AirportAssets.labels)){
      if(code.slice(0,2)===family)group.appendChild(new Option(code+'  ·  '+label,code));
    }
    select.add(group);
  }
  const studio=new THREE.Scene(), cam=new THREE.OrthographicCamera(-1,1,1,-1,.01,600);
  const orbit=new OrbitControls(cam,surface);orbit.enabled=false;orbit.enablePan=false;
  orbit.minZoom=.42;orbit.maxZoom=9;orbit.maxPolarAngle=Math.PI*.499;
  studio.background=new THREE.Color(0xb6ccde);studio.environment=scene.environment;
  studio.add(new THREE.HemisphereLight(0xf7f8ff,0xeccba9,1.015));
  const key=new THREE.DirectionalLight(0xffdeba,3.56);key.position.set(6,9,5.25);studio.add(key);
  const rim=new THREE.DirectionalLight(0xcaddff,1.45);rim.position.set(-3,3,-7);studio.add(rim);
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0xb9c6d1,roughness:.82,envMapIntensity:.35}));
  plane.rotation.x=-Math.PI/2;plane.position.y=-.002;plane.receiveShadow=true;studio.add(plane);
  key.castShadow=true;Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:28});
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.00035;key.shadow.bias=-.000015;
  // A soft studio sweep, kept in world space while the camera orbits.
  plane.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 studioPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n studioPos=position.xy;');
    // Use a broader shadow kernel only on the sweep. The model stays sharp.
    const softFloor=THREE.ShaderChunk.shadowmap_pars_fragment.replace('if ( frustumTest ) {',`
      if(frustumTest){
        vec2 axis=vec2(1.,0.);
        float sum=0.;
        for(int i=0;i<24;i++){
          axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
          vec2 off=axis*(10.5*sqrt((float(i)+.5)/24.))/shadowMapSize;
          sum+=texture2DCompare(shadowMap,shadowCoord.xy+off,shadowCoord.z);
        }
        return .2+.8*sum/24.;
      }
      if ( frustumTest ) {`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',softFloor);
    shader.fragmentShader='varying vec2 studioPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(1.13,1.18,1.22),vec3(.55,.65,.79),smoothstep(.42,2.48,length(studioPos-vec2(.35,.25))));');
  };
  const contact=contactPass(cam,.071,1.08), pixels=new THREE.Vector2();
  contact.renderToScreen=true;
  let target=null,oldExposure;
  function paint(){
    if(!renderer.capabilities.isWebGL2 || PERF.tier==='low')return renderer.render(studio,cam);
    renderer.getDrawingBufferSize(pixels);
    if(!target) {
      target=new THREE.WebGLRenderTarget(pixels.x,pixels.y,{type:THREE.HalfFloatType,samples:PERF.tier==='high'?4:2});
      attachDepth(target);
    }
    target.setSize(pixels.x,pixels.y);
    renderer.setRenderTarget(target);renderer.render(studio,cam);renderer.setRenderTarget(null);
    contact.render(renderer,null,target);
  }
  let code,object,upper,size,open=false,dirty=true,oldNight=0,previousShadows=false,aspect=1;
  addEventListener('resize',()=>{if(open)home();});
  const mark=()=>{dirty=true;};orbit.addEventListener('change',mark);
  function fit(){
    aspect=innerWidth/innerHeight;
    const h=Math.max(1.37,2.52/aspect);
    cam.left=-h*aspect/2;cam.right=-cam.left;cam.top=h/2;cam.bottom=-h/2;
    cam.updateProjectionMatrix();mark();
  }
  function home(){
    cam.zoom=1;
    orbit.target.set(0,size.y*.49,0);
    const high=code.startsWith('PI')&&Number(code.slice(2))<13;
    cam.position.copy(orbit.target).add(V3(-3.9,high?13:2.72,5.89));
    orbit.update();fit();
    // Fit tall masts, long vehicles and flat pavement between the controls.
    cam.updateMatrixWorld(true);
    const extent=new THREE.Box3().setFromObject(object).applyMatrix4(cam.matrixWorldInverse).getSize(V3(0,0,0));
    cam.zoom=Math.min(1.18,cam.top*1.29/extent.y,cam.right*1.68/extent.x);
    if(code==='T1')cam.zoom=Math.min(cam.zoom*1.13,1.05);
    cam.updateProjectionMatrix();mark();
  }
  function release(){
    if(object){studio.remove(object);AirportAssets.releasePreview(code);object=null;upper=null;}
  }
  function show(next){
    release();code=select.value=next;
    object=new THREE.Group();
    const top=(n,c)=>['03','04','05','planters'].includes(c)|| (c==='01'&&!/^level_00|interior_stairs/.test(n))||
      c==='N1';
    if(code==='T1'){
      upper=AirportAssets.model(code,'displayTop',top,true);
      object.add(upper,AirportAssets.model(code,'display',(n,c)=>!top(n,c),true));
    }else object.add(AirportAssets.model(code,'display',null,true));
    const box=new THREE.Box3().setFromObject(object), center=box.getCenter(V3(0,0,0));
    size=box.getSize(V3(0,0,0));const scale=1.79/Math.max(size.x,size.y*1.72,size.z);
    const meta=AirportAssets.details(code);
    local('h2').textContent=AirportAssets.labels[code];
    local('.collectionMeta span').textContent=(select.selectedIndex+1)+' / '+select.length+'   ·   '+size.x.toFixed(1)+' × '+size.z.toFixed(1)+' × '+size.y.toFixed(1)+' m   ·   '+meta.parts.toLocaleString('en-US')+' parts';
    const button=local('[data-action="open"]');button.hidden=!upper;button.textContent='Open roof';button.setAttribute('aria-pressed','false');
    object.scale.setScalar(scale);size.multiplyScalar(scale);object.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    studio.add(object);home();
  }
  function close(){
    if(!open)return;
    open=false;orbit.enabled=false;AirportAssets.night.value=oldNight;
    renderer.shadowMap.enabled=previousShadows;renderer.toneMappingExposure=oldExposure;
    target?.dispose();target=null;
    container.appendChild(renderer.domElement);panel.close();release();document.getElementById('m-collection').focus();
  }
  function enter(){
    if(open||!State.menu)return;
    open=orbit.enabled=true;oldNight=AirportAssets.night.value;AirportAssets.night.value=0;
    oldExposure=renderer.toneMappingExposure;renderer.toneMappingExposure=.88;
    previousShadows=renderer.shadowMap.enabled;renderer.shadowMap.enabled=true;
    panel.showModal();panel.prepend(renderer.domElement);show(select.value||'T1');
  }
  function step(delta){show(select.options[(select.selectedIndex+delta+select.length)%select.length].value);}
  document.getElementById('m-collection').onclick=enter;
  panel.oncancel=e=>{e.preventDefault();close();};
  select.onchange=()=>show(select.value);
  local('[data-action="exit"]').onclick=close;
  local('[data-action="prev"]').onclick=()=>step(-1);
  local('[data-action="next"]').onclick=()=>step(1);
  local('[data-action="home"]').onclick=home;
  local('[data-action="open"]').onclick=e=>{
    if(!upper)return;
    upper.visible=!upper.visible;e.currentTarget.textContent=upper.visible?'Open roof':'Close roof';
    e.currentTarget.setAttribute('aria-pressed',String(!upper.visible));mark();
  };
  panel.addEventListener('keydown',e=>{if(e.target!==select&&['ArrowLeft','ArrowRight'].includes(e.key))step(e.key==='ArrowRight'?1:-1);});
  return {get active(){return open;},enter,close,show,
    draw(){if(aspect!==innerWidth/innerHeight)fit();if(dirty){paint();dirty=false;}}};
})();
