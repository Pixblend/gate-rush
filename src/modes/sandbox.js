// =============================================================================
// MODE BAC À SABLE (Sandbox) — un grand monde vide avec une grille. Le joueur choisit
//     n'importe quel modèle 3D de la bibliothèque (comme dans la 3D collection) et le pose
//     à la suite sur la grille : chute avec rebond, nuage de poussière, petit son synthétisé.
//     Mode créatif pur : pas d'argent, pas de passagers, aucune règle de simulation.
//     Il ne touche ni à la partie en cours ni à la sauvegarde du jeu (clé localStorage
//     à part : gateRush.sandbox.v1). Il réutilise le moteur de rendu du jeu, comme
//     render/collection.js. Contrôles : clic gauche poser, glisser = rangée, clic droit
//     glissé tourner la vue, Maj + clic droit ou bouton du milieu déplacer, molette zoom,
//     R pivoter, X gomme, Ctrl/Cmd+Z annuler, Échap retour au menu.
// =============================================================================
const Sandbox = (() => {
  const SAVE_KEY = 'gateRush.sandbox.v1', WORLD_HALF = 260, THUMB = 112;
  const FAMILIES = [
    ['PI', 'Airfield'], ['FA', 'Facades'], ['TO', 'Roofs'], ['PA', 'Gates & bridges'], ['AT', 'Tower'],
    ['IN', 'Services'], ['MO', 'Furniture'], ['SI', 'Signs'], ['VE', 'Vehicles'], ['UT', 'Utilities'], ['T1', 'Buildings'],
  ];
  const labels = AirportAssets.labels, boundsCache = new Map();
  /** Boîte du modèle en mètres, repère Blender : [xmin, ymin, zmin, xmax, ymax, zmax]. */
  const B = c => { if (!boundsCache.has(c)) boundsCache.set(c, AirportAssets.details(c).bounds.flat()); return boundsCache.get(c); };
  const codes = FAMILIES.flatMap(([f]) => Object.keys(labels).filter(c => c.slice(0, 2) === f).sort());
  const H = Math.PI / 2;

  // ---------------------------------------------------------------- DOM
  const panel = document.createElement('dialog');
  panel.id = 'sandbox'; panel.setAttribute('aria-label', 'Sandbox');
  panel.innerHTML = `
  <div class="sbx-surface" aria-label="Build area"></div>
  <div class="sbx-head">
    <div><small>GATE RUSH &nbsp;/&nbsp; SANDBOX</small><h2>Sandbox</h2><span class="sbx-count"></span></div>
    <button data-action="exit">Back to menu &nbsp;×</button>
  </div>
  <aside class="sbx-palette">
    <input type="search" placeholder="Search models…" aria-label="Search models">
    <div class="sbx-chips"></div>
    <div class="sbx-tiles"></div>
  </aside>
  <div class="sbx-bar">
    <button data-tool="build" aria-pressed="true" title="Build (B)">🧱 Build</button>
    <button data-tool="erase" aria-pressed="false" title="Erase (X)">🧽 Erase</button>
    <span class="sbx-sep"></span>
    <button data-action="rotate" title="Rotate the piece (R)">⟳ Rotate</button>
    <button data-action="undo" title="Undo (Ctrl/Cmd+Z)">↶ Undo</button>
    <button data-action="clear" title="Remove every piece">🗑 Clear all</button>
  </div>
  <div class="sbx-hint">Click to place · drag to build a row · R rotate · right-drag orbit · Shift + right-drag or middle-drag pan · wheel zoom · WASD move · Esc back</div>`;
  document.body.appendChild(panel);
  const $ = s => panel.querySelector(s), surface = $('.sbx-surface'), tilesEl = $('.sbx-tiles'), chipsEl = $('.sbx-chips'), search = $('input');

  // ---------------------------------------------------------------- scène
  let built = false, open = false, scn, cam, orbit, sun, ground, ghost, ghostMat, foot, footMat, hoverBox, thumbScene, thumbCam;
  let oldExposure, oldShadows, oldNight, oldQuiet;
  const items = [], anims = [], puffs = [], rings = [], undoStack = [], thumbQueue = [], tiles = new Map(), keys = new Set();
  let code = 'PI12', rot = 0, tool = 'build', family = 'PI', hover = null, valid = false, cursor = null, overUI = false;
  let stroke = null, saveTimer = 0, clearArmed = 0;

  function build() {
    built = true;
    scn = new THREE.Scene();
    const sky = new THREE.Color(0xcfe3ef); scn.background = sky; scn.fog = new THREE.Fog(sky, 140, 520);
    scn.environment = scene.environment;
    cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.3, 1400);
    cam.position.set(26, 30, 34);
    orbit = new OrbitControls(cam, surface); orbit.enabled = false;
    orbit.enableDamping = true; orbit.dampingFactor = 0.08; orbit.screenSpacePanning = false;
    orbit.minDistance = 4; orbit.maxDistance = 320; orbit.maxPolarAngle = Math.PI * 0.46; orbit.zoomSpeed = 1.2;
    orbit.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    orbit.target.set(0, 0, 0); orbit.update();

    scn.add(new THREE.HemisphereLight(0xf4f8ff, 0xd9c7a8, 1.05));
    sun = new THREE.DirectionalLight(0xffe2c0, 3.2); sun.position.set(30, 48, 22); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scn.add(sun, sun.target);

    // Sol : une seule grande dalle, la grille est dessinée dans le shader (1 m, renfort tous les 6 m,
    // le pas des façades et des toits) et s'efface au loin. Un seul appel de dessin.
    const gm = new THREE.MeshStandardMaterial({ color: 0xdfe6dc, roughness: 0.95, envMapIntensity: 0.4 });
    gm.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vGridPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vGridPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vGridPos;\nfloat gridLine(vec2 p, float s){ vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s); return 1.0 - min(min(g.x, g.y), 1.0); }\n' +
        sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float camD = length(vGridPos.xz - cameraPosition.xz);
          float minor = gridLine(vGridPos.xz, 1.0) * (1.0 - smoothstep(25.0, 90.0, camD));
          float major = gridLine(vGridPos.xz, 6.0) * (1.0 - smoothstep(120.0, 300.0, camD));
          vec2 axis = 1.0 - min(abs(vGridPos.xz) / fwidth(vGridPos.xz) / 1.5, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.55, 0.60), minor * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.40, 0.50), major * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.47, 0.84), max(axis.x, axis.y) * 0.7);
          float edge = smoothstep(${WORLD_HALF - 6}.0, ${WORLD_HALF}.0, max(abs(vGridPos.x), abs(vGridPos.z)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.80), edge);`);
    };
    ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), gm);
    ground.rotation.x = -H; ground.receiveShadow = true; scn.add(ground);

    // Fantôme (aperçu de la pièce sous la souris) et empreinte au sol verte / rouge
    ghostMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, depthWrite: false });
    footMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.32, depthWrite: false });
    foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), footMat); foot.rotation.x = -H; foot.renderOrder = 2; scn.add(foot);
    hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0xef4444); hoverBox.visible = false; scn.add(hoverBox);

    // Effets de pose : anneaux de poussière et petites bouffées (réservoir réutilisé, aucune création pendant le jeu)
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48); ringGeo.rotateX(-H);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.renderOrder = 3; scn.add(m); rings.push({ m, t: 1, s: 1 });
    }
    const puffGeo = new THREE.IcosahedronGeometry(0.28, 1);
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshLambertMaterial({ color: 0xf5efe6, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; scn.add(m); puffs.push({ m, t: 1, v: new THREE.Vector3(), life: 0.6 });
    }

    // Vignettes de la palette : rendues une à une dans un coin du canevas, puis copiées
    thumbScene = new THREE.Scene(); thumbScene.background = new THREE.Color(0xe3edf5); thumbScene.environment = scene.environment;
    thumbScene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8b0, 1.2));
    const tk = new THREE.DirectionalLight(0xffe7c8, 2.6); tk.position.set(4, 8, 6); thumbScene.add(tk);
    thumbCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

    buildPalette();
    surface.addEventListener('pointerdown', onDown);
    surface.addEventListener('pointermove', onMove);
    surface.addEventListener('pointerup', onUp);
    surface.addEventListener('pointercancel', onUp);
    surface.addEventListener('pointerleave', () => { cursor = null; });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---------------------------------------------------------------- palette
  function buildPalette() {
    for (const [f, title] of FAMILIES) {
      const b = document.createElement('button'); b.textContent = title; b.dataset.family = f;
      b.onclick = () => { family = f; search.value = ''; filterTiles(); }; chipsEl.appendChild(b);
    }
    for (const c of codes) {
      const t = document.createElement('button'); t.className = 'sbx-tile'; t.dataset.code = c; t.title = c + ' · ' + labels[c];
      const cv = document.createElement('canvas'); cv.width = cv.height = THUMB;
      const s = B(c); const size = `${(s[3] - s[0]).toFixed(1)} × ${(s[4] - s[1]).toFixed(1)} m`;
      t.append(cv); t.insertAdjacentHTML('beforeend', `<b>${labels[c]}</b><small>${c} · ${size}</small>`);
      t.onclick = () => select(c); tiles.set(c, { el: t, cv, done: false }); tilesEl.appendChild(t);
    }
    search.oninput = filterTiles;
    filterTiles();
  }
  function filterTiles() {
    const q = search.value.trim().toLowerCase();
    for (const b of chipsEl.children) b.setAttribute('aria-pressed', String(!q && b.dataset.family === family));
    for (const [c, t] of tiles) {
      const show = q ? (c + ' ' + labels[c]).toLowerCase().includes(q) : c.slice(0, 2) === family;
      t.el.hidden = !show;
      if (show && !t.done && !thumbQueue.includes(c)) thumbQueue.unshift(c);
    }
  }
  function renderThumb(c) {
    const t = tiles.get(c); if (!t || t.done) return;
    const g = AirportAssets.model(c); thumbScene.add(g);
    const box = new THREE.Box3().setFromObject(g), sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = sphere.radius * 0.92;
    Object.assign(thumbCam, { left: -r, right: r, top: r, bottom: -r }); thumbCam.updateProjectionMatrix();
    thumbCam.position.copy(sphere.center).add(new THREE.Vector3(-0.62, 0.55, 0.75).setLength(r * 4 + 2)); thumbCam.lookAt(sphere.center);
    const pr = renderer.getPixelRatio(), h = renderer.domElement.height, px = Math.round(THUMB / pr) || THUMB;
    renderer.setScissorTest(true); renderer.setViewport(0, 0, px, px); renderer.setScissor(0, 0, px, px);
    renderer.render(thumbScene, thumbCam);
    const w = Math.round(px * pr);
    t.cv.getContext('2d').drawImage(renderer.domElement, 0, h - w, w, w, 0, 0, THUMB, THUMB);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, renderer.domElement.width / pr, h / pr);
    thumbScene.remove(g); t.done = true;
  }

  // ---------------------------------------------------------------- géométrie des pièces
  /** Empreinte d'un modèle pour un quart de tour r : boîte locale (repère Three) tournée. */
  function footprint(c, r) {
    const b = B(c);   // Blender : x, y (avant = −y), z (haut)
    let x0 = b[0], x1 = b[3], z0 = -b[4], z1 = -b[1];
    for (let i = 0; i < (r & 3); i++) [x0, x1, z0, z1] = [z0, z1, -x1, -x0];   // rotation +90° autour de Y
    return { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0, h: b[5] };
  }
  const isFlat = c => B(c)[5] <= 0.45;   // dalles, pistes : couche « sol », on peut poser dessus
  function boxAt(c, r, x, z) { const f = footprint(c, r); return { x0: x + f.x0, x1: x + f.x1, z0: z + f.z0, z1: z + f.z1 }; }
  const overlaps = (a, b) => a.x0 < b.x1 - 0.02 && a.x1 > b.x0 + 0.02 && a.z0 < b.z1 - 0.02 && a.z1 > b.z0 + 0.02;
  /** Position alignée sur la grille : le bord de la pièce tombe sur une ligne de 1 m. */
  function snap(c, r, p) {
    const f = footprint(c, r);
    return { x: Math.round(p.x - f.w / 2) - f.x0, z: Math.round(p.z - f.d / 2) - f.z0 };
  }
  function blocked(c, r, x, z) {
    const b = boxAt(c, r, x, z), flat = isFlat(c);
    if (Math.max(Math.abs(b.x0), Math.abs(b.x1), Math.abs(b.z0), Math.abs(b.z1)) > WORLD_HALF) return true;
    return items.some(it => it.flat === flat && overlaps(b, it.box));
  }
  function floorHeight(box) {   // les objets se posent sur les dalles qu'ils recouvrent
    let y = 0; for (const it of items) if (it.flat && overlaps(box, it.box)) y = Math.max(y, B(it.code)[5]);
    return y;
  }

  // ---------------------------------------------------------------- pose, gomme, annulation
  function add(c, r, x, z, animate = true, i = 0) {
    const obj = AirportAssets.model(c); obj.rotation.y = r * H;
    const box = boxAt(c, r, x, z), flat = isFlat(c), y = flat ? 0 : floorHeight(box);
    obj.position.set(x, y, z); scn.add(obj);
    const it = { code: c, r, x, z, y, obj, box, flat }; items.push(it);
    if (flat) settleAll();
    if (animate) {
      const f = footprint(c, r), size = Math.max(f.w, f.d, f.h);
      anims.push({ it, kind: 'drop', t: 0, h: clamp(1.4 + size * 0.35, 1.6, 9), hit: false });
      obj.position.y = y + 9e3;   // caché jusqu'à la première image de l'animation
      Sound.place(i, size);
    }
    return it;
  }
  function remove(it, animate = true) {
    const k = items.indexOf(it); if (k < 0) return; items.splice(k, 1);
    for (let j = anims.length - 1; j >= 0; j--) if (anims[j].it === it) anims.splice(j, 1);
    if (animate) { anims.push({ it, kind: 'erase', t: 0, y: it.obj.position.y }); Sound.erase(); } else scn.remove(it.obj);
    if (it.flat) settleAll();
  }
  function settleAll() {
    for (const it of items) if (!it.flat) { it.y = floorHeight(it.box); if (!anims.some(a => a.it === it)) it.obj.position.y = it.y; }
  }
  const record = it => [it.code, it.r, it.x, it.z];
  function pushUndo(a) { undoStack.push(a); if (undoStack.length > 60) undoStack.shift(); changed(); }
  function undo() {
    const a = undoStack.pop(); if (!a) { Sound.nope(); return; }
    if (a.type === 'add') for (const it of a.items) remove(it);
    else a.items.forEach(([c, r, x, z], i) => add(c, r, x, z, true, i));
    Sound.undo(); changed(false);
  }
  function clearAll() {
    if (!items.length) return;
    const now = performance.now();
    if (now - clearArmed > 2500) { clearArmed = now; $('[data-action="clear"]').textContent = '🗑 Click again to clear'; return; }
    clearArmed = 0; $('[data-action="clear"]').textContent = '🗑 Clear all';
    const all = items.slice(); pushUndo({ type: 'remove', items: all.map(record) });
    all.forEach((it, i) => setTimeout(() => remove(it), Math.min(i * 18, 900)));
  }

  // ---------------------------------------------------------------- souris
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function pointAt(e) {
    const r = surface.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  function pickItem() {   // élément sous la souris (boîtes englobantes, bon marché même avec le terminal)
    let best = null, bd = Infinity; const v = new THREE.Vector3(), b = new THREE.Box3();
    for (const it of items) {
      const f = footprint(it.code, it.r);
      b.min.set(it.box.x0, it.y, it.box.z0); b.max.set(it.box.x1, it.y + f.h, it.box.z1);
      if (ray.ray.intersectBox(b, v)) { const d = v.distanceTo(ray.ray.origin) + (it.flat ? 1e3 : 0); if (d < bd) { bd = d; best = it; } }
    }
    return best;
  }
  function onDown(e) {
    surface.focus?.();
    if (e.button !== 0) return;
    const p = pointAt(e); if (!p) return;
    if (e.pointerType === 'touch') { stroke = { touch: true, sx: e.clientX, sy: e.clientY, p }; return; }
    stroke = { items: [], erased: [], start: null, axis: null, n: 0 };
    act(p, e);
  }
  function onMove(e) {
    const p = pointAt(e); cursor = p;
    if (!stroke || stroke.touch || !p) return;
    act(p, e);
  }
  function onUp(e) {
    if (stroke?.touch) {
      if (Math.hypot(e.clientX - stroke.sx, e.clientY - stroke.sy) < 10) { const s = stroke; stroke = { items: [], erased: [], start: null, axis: null, n: 0 }; act(s.p, e); }
      else stroke = null;
    }
    if (!stroke) return;
    if (stroke.items?.length) pushUndo({ type: 'add', items: stroke.items });
    if (stroke.erased?.length) pushUndo({ type: 'remove', items: stroke.erased });
    stroke = null;
  }
  /** Un clic pose une pièce ; en glissant, la rangée continue pièce après pièce, collées, sur un axe. */
  function act(p, e) {
    if (tool === 'erase') {
      const it = pickItem(); if (it) { stroke.erased.push(record(it)); remove(it); }
      return;
    }
    if (!stroke.start) {
      const s = snap(code, rot, p);
      if (blocked(code, rot, s.x, s.z)) { Sound.nope(); stroke.start = s; stroke.failed = true; return; }
      stroke.items.push(add(code, rot, s.x, s.z, true, stroke.n++)); stroke.start = s; stroke.done = new Set(['0']);
      return;
    }
    const f = footprint(code, rot), s = stroke.start;
    if (!stroke.axis) {
      const dx = p.x - (s.x + (f.x0 + f.x1) / 2), dz = p.z - (s.z + (f.z0 + f.z1) / 2);
      if (Math.max(Math.abs(dx) / f.w, Math.abs(dz) / f.d) < 0.6) return;
      stroke.axis = Math.abs(dx) / f.w > Math.abs(dz) / f.d ? 'x' : 'z';
    }
    const step = stroke.axis === 'x' ? f.w : f.d, cx = s.x + (f.x0 + f.x1) / 2, cz = s.z + (f.z0 + f.z1) / 2;
    const k = Math.round(((stroke.axis === 'x' ? p.x - cx : p.z - cz)) / step);
    const dir = Math.sign(k);
    for (let j = dir; Math.abs(j) <= Math.abs(k) && j !== 0; j += dir) {   // remplit les trous si la souris va vite
      if (stroke.done?.has(String(j))) continue;
      const x = stroke.axis === 'x' ? s.x + j * step : s.x, z = stroke.axis === 'z' ? s.z + j * step : s.z;
      if (blocked(code, rot, x, z)) continue;
      (stroke.done ||= new Set()).add(String(j));
      stroke.items.push(add(code, rot, x, z, true, stroke.n++));
    }
  }

  // ---------------------------------------------------------------- outils
  function select(c) {
    code = c; setTool('build'); makeGhost();
    for (const [k, t] of tiles) t.el.setAttribute('aria-pressed', String(k === c));
    Sound.pick();
  }
  function setTool(t) {
    tool = t; for (const b of panel.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
    surface.dataset.tool = t;
  }
  function rotate() { rot = (rot + 1) & 3; Sound.tick(); }
  function makeGhost() {
    if (ghost) scn.remove(ghost);
    ghost = AirportAssets.model(code); ghost.traverse(o => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 4; } });
    ghost.rotation.y = rot * H; ghost.userData.r = rot * H; scn.add(ghost);
  }

  // ---------------------------------------------------------------- son (Web Audio, synthétisé)
  const Sound = {
    notes: [0, 2, 4, 7, 9],   // gamme pentatonique : une rangée monte en petite mélodie
    place(i, size) {
      const base = 330 * Math.pow(2, -clamp((size - 2) / 14, 0, 1)), n = this.notes[i % 5] + 12 * Math.min(2, Math.floor(i / 5));
      const f = base * Math.pow(2, n / 12);
      SoundFX.tone({ type: 'triangle', f0: f, f1: f * 1.5, dur: 0.14, vol: 0.09 });
      SoundFX.tone({ type: 'sine', f0: f * 2, dur: 0.22, vol: 0.035, delay: 0.03 });
    },
    land(size) { SoundFX.noise({ dur: 0.18 + size * 0.01, vol: clamp(0.06 + size * 0.012, 0.06, 0.22), freq: clamp(900 - size * 40, 180, 900) }); SoundFX.tone({ f0: 140, f1: 70, dur: 0.12, vol: 0.05 }); },
    erase() { SoundFX.tone({ f0: 720, f1: 240, dur: 0.16, vol: 0.07 }); SoundFX.noise({ dur: 0.12, vol: 0.03, freq: 2400 }); },
    pick() { SoundFX.tone({ type: 'sine', f0: 880, f1: 1320, dur: 0.08, vol: 0.045 }); },
    tick() { SoundFX.tone({ type: 'square', f0: 1400, dur: 0.035, vol: 0.025 }); },
    undo() { SoundFX.tone({ type: 'triangle', f0: 660, f1: 440, dur: 0.14, vol: 0.06 }); },
    nope() { SoundFX.error(); },
  };

  // ---------------------------------------------------------------- effets
  function dust(it) {
    const f = footprint(it.code, it.r), cx = (it.box.x0 + it.box.x1) / 2, cz = (it.box.z0 + it.box.z1) / 2, rad = Math.max(f.w, f.d) * 0.55 + 0.3;
    const ring = rings.find(r => r.t >= 1) || rings[0];
    Object.assign(ring, { t: 0, s: rad }); ring.m.position.set(cx, it.y + 0.03, cz); ring.m.visible = true;
    const n = clamp(Math.round(6 + rad * 3), 6, 22);
    for (let i = 0; i < n; i++) {
      const p = puffs.find(q => q.t >= 1); if (!p) break;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      p.m.position.set(cx + Math.cos(a) * f.w * 0.5, it.y + 0.15, cz + Math.sin(a) * f.d * 0.5);
      p.v.set(Math.cos(a), 0.5 + Math.random() * 0.6, Math.sin(a)).multiplyScalar(1.2 + rad * 0.35);
      p.t = 0; p.life = 0.45 + Math.random() * 0.3; p.s = 0.6 + rad * 0.12; p.m.visible = true;
    }
  }
  function updateFx(dt) {
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], o = a.it.obj; a.t += dt;
      if (a.kind === 'drop') {
        const fall = 0.22;
        if (a.t < fall) {   // chute accélérée, un peu étirée
          const u = a.t / fall; o.position.y = a.it.y + a.h * (1 - u * u); o.scale.set(0.93, 1.1, 0.93);
        } else {
          if (!a.hit) { a.hit = true; dust(a.it); const f = footprint(a.it.code, a.it.r); Sound.land(Math.max(f.w, f.d)); }
          const u = a.t - fall, k = Math.exp(-u * 8) * Math.cos(u * 26);   // écrasement puis rebond amorti
          o.position.y = a.it.y; o.scale.set(1 + 0.1 * k, 1 - 0.2 * k, 1 + 0.1 * k);
          if (u > 0.55) { o.scale.set(1, 1, 1); anims.splice(i, 1); }
        }
      } else if (a.kind === 'erase') {   // petit saut, rotation, puis disparition
        const u = Math.min(1, a.t / 0.26), s = 1 - u * u * u;
        o.scale.setScalar(Math.max(0.001, s * (1 + 0.15 * Math.sin(u * Math.PI))));
        o.position.y = a.y + Math.sin(u * Math.PI) * 0.6; o.rotation.y += dt * 9;
        if (u >= 1) { scn.remove(o); anims.splice(i, 1); }
      }
    }
    for (const r of rings) if (r.t < 1) {
      r.t = Math.min(1, r.t + dt * 2.2); const e = 1 - Math.pow(1 - r.t, 3);
      r.m.scale.setScalar(r.s * (0.7 + 0.7 * e)); r.m.material.opacity = 0.55 * (1 - r.t); if (r.t >= 1) r.m.visible = false;
    }
    for (const p of puffs) if (p.t < 1) {
      p.t = Math.min(1, p.t + dt / p.life); p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 3.5);
      p.m.scale.setScalar(p.s * (0.5 + p.t)); p.m.material.opacity = 0.7 * (1 - p.t); if (p.t >= 1) p.m.visible = false;
    }
  }
  function updateGhost(dt, now) {
    const show = tool === 'build' && cursor && !overUI;
    ghost.visible = foot.visible = !!show; hoverBox.visible = false;
    if (tool === 'erase' && cursor) {
      hover = pickItem();
      if (hover) { const f = footprint(hover.code, hover.r); hoverBox.box.min.set(hover.box.x0, hover.y, hover.box.z0); hoverBox.box.max.set(hover.box.x1, hover.y + f.h, hover.box.z1); hoverBox.visible = true; }
    }
    if (!show) return;
    const tgt = snap(code, rot, cursor);
    valid = !blocked(code, rot, tgt.x, tgt.z);
    const box = boxAt(code, rot, tgt.x, tgt.z), y = isFlat(code) ? 0 : floorHeight(box);
    const k = Math.min(1, dt * 18);
    if (ghost.userData.fresh !== code) { ghost.userData.fresh = code; ghost.position.set(tgt.x, y, tgt.z); }
    ghost.position.x += (tgt.x - ghost.position.x) * k; ghost.position.z += (tgt.z - ghost.position.z) * k;
    ghost.position.y = y + 0.12 + Math.sin(now * 0.004) * 0.08;
    ghost.userData.r = lerpAngle(ghost.userData.r, rot * H, Math.min(1, dt * 16)); ghost.rotation.y = ghost.userData.r;
    ghostMat.color.set(valid ? 0x7dd3fc : 0xf87171);
    foot.position.set((box.x0 + box.x1) / 2, y + 0.04, (box.z0 + box.z1) / 2); foot.scale.set(box.x1 - box.x0, box.z1 - box.z0, 1);
    footMat.color.set(valid ? 0x22c55e : 0xef4444);
  }

  // ---------------------------------------------------------------- sauvegarde (séparée de celle du jeu)
  function changed(save = true) {
    $('.sbx-count').textContent = items.length ? `${items.length} piece${items.length > 1 ? 's' : ''}` : 'Empty world — pick a model on the left';
    if (save) { clearTimeout(saveTimer); saveTimer = setTimeout(store, 400); }
  }
  function store() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, items: items.map(record), cam: [cam.position.toArray(), orbit.target.toArray()] })); } catch (e) { console.warn('sandbox save', e); }
  }
  function restore() {
    let data = null; try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
    if (data?.v !== 1) return;
    for (const [c, r, x, z] of data.items || []) if (labels[c]) add(c, r & 3, +x, +z, false);
    settleAll();
    if (data.cam) { cam.position.fromArray(data.cam[0]); orbit.target.fromArray(data.cam[1]); }
  }

  // ---------------------------------------------------------------- entrée / sortie
  function enter() {
    if (open || !State.menu) return;
    if (!built) { build(); restore(); }
    open = orbit.enabled = true;
    oldNight = AirportAssets.night.value; AirportAssets.night.value = 0;
    oldExposure = renderer.toneMappingExposure; renderer.toneMappingExposure = 0.95;
    oldShadows = renderer.shadowMap.enabled; renderer.shadowMap.enabled = PERF.tier !== 'low'; sun.castShadow = renderer.shadowMap.enabled;
    oldQuiet = SoundFX.quiet; SoundFX.quiet = false;
    panel.showModal(); panel.prepend(renderer.domElement);
    if (!ghost) select(code);
    filterTiles(); changed(false); surface.tabIndex = 0; surface.focus();
  }
  function close() {
    if (!open) return;
    store(); open = orbit.enabled = false; keys.clear(); stroke = null;
    AirportAssets.night.value = oldNight; renderer.toneMappingExposure = oldExposure; renderer.shadowMap.enabled = oldShadows; SoundFX.quiet = oldQuiet;
    container.appendChild(renderer.domElement); panel.close(); document.getElementById('m-sandbox').focus();
  }
  function frame(dt, now) {
    if (cam.aspect !== innerWidth / innerHeight) { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
    for (let i = 0; i < 3 && thumbQueue.length; i++) renderThumb(thumbQueue.shift());
    // Déplacement au clavier (WASD / flèches), relatif à l'orientation de la caméra
    let mx = 0, mz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (mx || mz) {
      const yaw = Math.atan2(cam.position.x - orbit.target.x, cam.position.z - orbit.target.z), sp = dt * (8 + cam.position.distanceTo(orbit.target) * 0.9);
      const d = new THREE.Vector3(mx * Math.cos(yaw) + mz * Math.sin(yaw), 0, -mx * Math.sin(yaw) + mz * Math.cos(yaw)).multiplyScalar(sp);
      cam.position.add(d); orbit.target.add(d);
    }
    orbit.target.x = clamp(orbit.target.x, -WORLD_HALF, WORLD_HALF); orbit.target.z = clamp(orbit.target.z, -WORLD_HALF, WORLD_HALF); orbit.target.y = 0;
    orbit.update();
    // Le soleil suit la caméra pour garder des ombres nettes là où l'on construit
    sun.target.position.copy(orbit.target); sun.position.copy(orbit.target).add(new THREE.Vector3(30, 48, 22));
    updateGhost(dt, now); updateFx(dt);
    renderer.render(scn, cam);
  }

  // ---------------------------------------------------------------- liaisons
  document.getElementById('m-sandbox').onclick = enter;
  panel.oncancel = e => { e.preventDefault(); if (stroke) return; close(); };
  $('[data-action="exit"]').onclick = close;
  $('[data-action="rotate"]').onclick = rotate;
  $('[data-action="undo"]').onclick = undo;
  $('[data-action="clear"]').onclick = clearAll;
  for (const b of panel.querySelectorAll('[data-tool]')) b.onclick = () => setTool(b.dataset.tool);
  for (const el of [$('.sbx-palette'), $('.sbx-bar'), $('.sbx-head')]) { el.addEventListener('pointerenter', () => { overUI = true; }); el.addEventListener('pointerleave', () => { overUI = false; }); }
  panel.addEventListener('keydown', e => {
    if (e.target === search) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); return; }
    if (e.code === 'KeyR') rotate();
    else if (e.code === 'KeyX' || e.code === 'Delete' || e.code === 'Backspace') setTool('erase');
    else if (e.code === 'KeyB') setTool('build');
    else if (/^(Key[WASD]|Arrow)/.test(e.code)) { keys.add(e.code); e.preventDefault(); }
  });
  panel.addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  return {
    get active() { return open; }, enter, close, frame, undo,
    get items() { return items.map(record); },
    select, rotate, setTool,
    /** Pour les tests : pose une pièce comme un clic (coordonnées du monde). */
    placeAt(c, x, z, r = rot) { rot = r & 3; const s = snap(c, rot, { x, z }); if (blocked(c, rot, s.x, s.z)) return null; const it = add(c, rot, s.x, s.z); pushUndo({ type: 'add', items: [it] }); return record(it); },
  };
})();
