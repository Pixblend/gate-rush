// =============================================================================
// 3. RENDERER, CAMÉRA, LUMIÈRE BUCK, POST-PROCESS TILT-SHIFT
// =============================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
{ const _rm = scene.remove.bind(scene); scene.remove = (...objs) => { objs.forEach(o => o?.traverse?.(c => { if (c.userData?.baked) c.geometry.dispose(); })); return _rm(...objs); }; }   // libère les maillages fusionnés
const COLORS = {
  skyClear: new THREE.Color(0xf1cfa6), skyStorm: new THREE.Color(0x56667a),
  skyTop: new THREE.Color(0x5f93cc), skyMid: new THREE.Color(0xf2d3ae), skyBot: new THREE.Color(0xffb36e),
  skyTopS: new THREE.Color(0x3c4856), skyMidS: new THREE.Color(0x5d6b7a), skyBotS: new THREE.Color(0x707c88),
  fogClear: new THREE.Color(0xf2ccba), fogStorm: new THREE.Color(0x67788b),
  sunClear: new THREE.Color(0xffbf84), sunStorm: new THREE.Color(0xb8c7dc),
  waterClear: new THREE.Color(0xffffff), waterStorm: new THREE.Color(0x7d8d9a),
};
Object.assign(COLORS, {
  skyNight: new THREE.Color(0x0e1729), skyTopN: new THREE.Color(0x050b1c), skyMidN: new THREE.Color(0x13213d), skyBotN: new THREE.Color(0x2c2a48),
  fogNight: new THREE.Color(0x111a2e), moon: new THREE.Color(0x95baff), waterNight: new THREE.Color(0x3a4a66),
});
const LIGHT = { sun: 4.65, hemi: 0.56, fog: 0.00365, fogStorm: 0.011, fogNight: 0.0058 };
// Matériaux partagés allumés la nuit (phares, feux de navigation…) — intensité pilotée par WORLD.setNight
const NIGHT = {
  head: new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.3, emissive: 0xfff1b8, emissiveIntensity: 0 }),
  navR: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2020, emissiveIntensity: 0.3 }),
  navG: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x20ff60, emissiveIntensity: 0.3 }),
  navW: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3 }),
  wand: new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xff7a1a, emissiveIntensity: 1.6 }),
};
scene.background = COLORS.skyClear.clone();
scene.fog = new THREE.FogExp2(COLORS.fogClear.clone(), LIGHT.fog);

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.5, 760);
camera.position.set(-52, 104, 98);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.target.set(2, 0, -6);
controls.minDistance = 12; controls.maxDistance = 210;
controls.enableZoom = false;   // zoom maison : vitesse adaptée souris ET trackpad
renderer.domElement.addEventListener('wheel', e => {
  if (document.getElementById('modelLibrary')?.open) return;
  e.preventDefault();
  let d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  const pad = e.deltaMode === 0 && Math.abs(e.deltaY) < 40;
  const k = (e.ctrlKey ? 0.025 : pad ? 0.012 : 0.0025) * (Prefs.data.zoom ?? 1);   // pincement trackpad · défilement trackpad · molette
  d = clamp(d, -150, 150);
  const off = camera.position.clone().sub(controls.target), dist = clamp(off.length() * Math.exp(d * k), controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).add(off.setLength(dist));
}, { passive: false });
controls.maxPolarAngle = Math.PI * 0.42; controls.minPolarAngle = 0.25;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

// Lumière dorée de fin d'après-midi (soleil bas à l'ouest, ombres longues)
const hemi = new THREE.HemisphereLight(0xc3dbff, 0xb7a69b, LIGHT.hemi); scene.add(hemi);
const sun = new THREE.DirectionalLight(COLORS.sunClear.clone(), LIGHT.sun);
sun.position.set(68, 46, -63); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { near: 5, far: 260, left: -95, right: 95, top: 82, bottom: -82 });
sun.shadow.bias = -0.00014; sun.shadow.normalBias = 0.015;
sun.shadow.camera.updateProjectionMatrix();   // sans ça, les ombres ne couvrent qu'une petite zone
scene.add(sun);
const rim = new THREE.DirectionalLight(0xa9c4ff, 0.25); rim.position.set(-23, 35, 66); scene.add(rim);

// IBL : environnement préfiltré (PMREM) généré à partir d'un ciel procédural — reflets métal/verre/peinture.
// Trois variantes (jour doré, orage, nuit) ; WORLD.updateStorm choisit la plus proche.
const ENV = (() => {
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  const u = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, gnd: { value: new THREE.Color() },
              sunDir: { value: sun.position.clone().normalize() }, sunCol: { value: new THREE.Color() } };
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, mid, bot, gnd, sunCol; uniform vec3 sunDir; varying vec3 vP;
      void main(){ float h = vP.y;
        vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.05, 0.7, h)) : mix(bot, gnd, smoothstep(0.0, 0.25, -h));
        c = mix(c, bot, (1.0 - smoothstep(0.0, 0.18, abs(h))) * 0.6);
        float s = max(dot(normalize(vP), normalize(sunDir)), 0.0);
        // Broad sky and narrow luminous horizon for specular highlights.
        c += sunCol * (pow(s, 490.0) * 27.0 + pow(s, 14.0) * .64);
        c += mid*1.35*exp(-abs(h-.103)*45.)*(.65+.35*cos(vP.z*16.));
        c *= .72+.28*smoothstep(-.05,.14,h);
        gl_FragColor = vec4(c, 1.0); }` })));
  const make = (t, m, b, g, sc) => { u.top.value.set(t); u.mid.value.set(m); u.bot.value.set(b); u.gnd.value.set(g); u.sunCol.value.set(sc); return pm.fromScene(es, 0.03).texture; };
  const E = { day: make(0x739fd2, 0xd7d6d5, 0xffcc98, 0x454451, 0xffbc82), storm: make(0x4a5868, 0x6b7a88, 0x7a8792, 0x2e3a36, 0x202428),
              night: make(0x050b1c, 0x13213d, 0x2c2a48, 0x080c14, 0x101828) };
  pm.dispose(); scene.environment = E.day; return E;
})();

const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uFocus: { value: 0.5 }, uBand: { value: 0.17 },
    uMax: { value: 6.0 }, uSat: { value: 1.026 }, uVig: { value: 0.5 }, uOn: { value: 1 }, uN: { value: 16 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uFocus, uBand, uMax, uSat, uVig, uOn, uN; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float amt = smoothstep(uBand, uBand + 0.32, abs(vUv.y - uFocus)) * uMax * uOn;
      if (amt > 0.05) {
        vec2 px = amt / uRes; vec4 acc = c; float tot = 1.0;
        for (int i = 0; i < 16; i++) {
          if (float(i) >= uN) break;
          float a = float(i) * 2.39996; float r = sqrt(float(i) + 0.5) / sqrt(uN);
          acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * px); tot += 1.0;
        }
        c = acc / tot;
      }
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, mix(1.0, uSat, uOn));
      // étalonnage « golden hour » : ombres légèrement bleutées, hautes lumières chaudes
      float k = smoothstep(0.05, 0.9, l) * uOn;
      c.rgb *= mix(vec3(0.983, 1.0, 1.049), vec3(1.042, 1.005, 0.964), k);
      { vec3 cl = clamp(c.rgb, 0.0, 1.0); c.rgb = mix(c.rgb, cl * cl * (3.0 - 2.0 * cl) + max(c.rgb - 1.0, 0.0), 0.11 * uOn); }   // léger contraste en S (HDR préservé)
      vec2 v = vUv - 0.5; c.rgb *= 1.0 - dot(v, v) * uVig * uOn;
      gl_FragColor = c;
    }`,
};
/*__LIGHT_JS__*/
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const contact=contactPass(camera,1.08,.92);
if(renderer.capabilities.isWebGL2) {
  attachDepth(composer.renderTarget1);attachDepth(composer.renderTarget2);
  composer.addPass(contact);
}
// Bloom sélectif par seuil : seules les sources très lumineuses (feux, vitrages éclairés, reflets du soleil) diffusent.
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.6, 0.86);
composer.addPass(bloomPass);
const tiltPass = new ShaderPass(TiltShiftShader);
composer.addPass(tiltPass);
composer.addPass(new OutputPass());
function resize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  bloomPass.resolution.set(innerWidth, innerHeight);
  tiltPass.uniforms.uRes.value.set(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());
}
addEventListener('resize', resize); resize();

// ---------- materials
// IBL : reflets d'environnement modérés sur les matériaux mats, pleins sur les métaux
const mat = (color, rough = 0.72, metal = 0.04, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: metal > 0.3 ? 1 : 0.5, ...extra });
const _matCache = new Map();
const smat = (color, rough = 0.7) => { const k = color + '_' + rough; if (!_matCache.has(k)) _matCache.set(k, mat(color, rough)); return _matCache.get(k); };
const shadowed = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };

