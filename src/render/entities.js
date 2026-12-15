// =============================================================================
// 4. ENTITY FACTORY — chaque entité = THREE.Group (pivot y=0) + enfant "model"
//    swapModel(root, gltf.scene) remplace la primitive par un modèle Blender baké.
// =============================================================================
// Personnages, véhicules et avions : les pièces fixes (même matériau mat, sans texture ni émissif) sont fusionnées
// en un seul maillage à couleurs par sommet → 1 appel de dessin au lieu de 10-30 par entité (perf vieux Mac).
const BAKE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.43, metalness: 0.08, envMapIntensity: 0.61 });
const BAKE_KINDS = new Set(['passenger', 'car', 'airplane', 'staff_baggage', 'staff_fuel', 'staff_catering', 'staff_bus', 'staff_tug']);
const BAKE_SKIP = new Set(['legL', 'legR', 'armL', 'armR', 'gem', 'tool', 'wandL', 'wandR']);
function bakeColors(g) {
  const list = g.children.filter(m => m.isMesh && !m.isInstancedMesh && !BAKE_SKIP.has(m.name) && !/^bag\d/.test(m.name) && !m.children.length && m.visible
    && m.material && !Array.isArray(m.material) && m.material.isMeshStandardMaterial && !m.material.transparent && !m.material.map
    && !(m.material.emissiveIntensity > 0 && (m.material.emissive.r + m.material.emissive.g + m.material.emissive.b) > 0)
    && m.geometry.attributes.normal);
  if (list.length < 2) return;
  let nv = 0, ni = 0; list.forEach(m => { const ge = m.geometry; nv += ge.attributes.position.count; ni += ge.index ? ge.index.count : ge.attributes.position.count; });
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of list) {
    m.updateMatrix(); nm.getNormalMatrix(m.matrix); const ge = m.geometry, pa = ge.attributes.position, na = ge.attributes.normal, col = m.material.color;
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m.matrix); P[(vo + i) * 3] = v.x; P[(vo + i) * 3 + 1] = v.y; P[(vo + i) * 3 + 2] = v.z;
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N[(vo + i) * 3] = v.x; N[(vo + i) * 3 + 1] = v.y; N[(vo + i) * 3 + 2] = v.z;
      C[(vo + i) * 3] = col.r; C[(vo + i) * 3 + 1] = col.g; C[(vo + i) * 3 + 2] = col.b;
    }
    if (ge.index) for (let i = 0; i < ge.index.count; i++) I[io++] = ge.index.getX(i) + vo; else for (let i = 0; i < pa.count; i++) I[io++] = i + vo;
    vo += pa.count;
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(N, 3)); bg.setAttribute('color', new THREE.BufferAttribute(C, 3)); bg.setIndex(new THREE.BufferAttribute(I, 1));
  bg.computeBoundingSphere();
  const baked = new THREE.Mesh(bg, BAKE_MAT); baked.castShadow = true; baked.receiveShadow = true; baked.userData.baked = true;
  list.forEach(m => g.remove(m)); g.add(baked);
}
function wrapEntity(kind, model) {
  if (BAKE_KINDS.has(kind) || STAFF_LOOK?.[kind]) { try { bakeColors(model); } catch (e) { console.warn('bake', kind, e); } }
  const root = new THREE.Group();
  const def = CATALOG[kind];
  root.name = kind;
  root.userData = { kind, swapAsset: def?.SwapAsset ?? null, dioramaScale: def?.DioramaScale ?? 1 };
  model.name = 'model';
  root.add(model);
  return root;
}
/** Remplace la primitive d'une entité par un modèle importé à l'échelle métrique réelle. */
function swapModel(root, importedScene) {
  const old = root.getObjectByName('model'); if (old) root.remove(old);
  importedScene.name = 'model';
  importedScene.scale.setScalar(root.userData.dioramaScale);
  importedScene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.add(importedScene);
}

const GEO = {
  legs: new THREE.CapsuleGeometry(0.07, 0.22, 4, 8),
  torso: new THREE.CapsuleGeometry(0.21, 0.34, 6, 12),
  head: new THREE.SphereGeometry(0.22, 16, 12),
  eye: new THREE.SphereGeometry(0.035, 6, 6),
  bag: new THREE.BoxGeometry(0.22, 0.32, 0.14),
  gem: new THREE.OctahedronGeometry(0.1, 0),
  crown: new THREE.CylinderGeometry(0.13, 0.11, 0.12, 6),
  arm: new THREE.CapsuleGeometry(0.06, 0.34, 4, 6),
  carBody: new THREE.BoxGeometry(1.5, 0.45, 0.85),
  carCab: new THREE.BoxGeometry(0.85, 0.38, 0.74),
  wheel: new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10),
  lamp: new THREE.BoxGeometry(0.05, 0.1, 0.16),
  puff: new THREE.SphereGeometry(0.2, 8, 6),
};
const SHIRTS = [0x3b82f6, 0xe85d4a, 0xf2c94c, 0x3fb57a, 0x8b5cf6, 0xf28b3c, 0x5b9bd5];
// Teintes de peau (référence « Skin tones & diversity ») et cheveux
const SKINS = [0xf6d3b9, 0xeab68e, 0xd59868, 0xb0754d, 0x845036, 0x5a3624];
const HAIRS = [0x1d1915, 0x3a271c, 0x6a4527, 0xa8743f, 0xd8b06a, 0x2b2b2b];
GEO.headC = new THREE.SphereGeometry(0.29, 20, 14);                                 // tête « figurine » (≈1,4× l'ancienne)
GEO.hair = new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.4);
GEO.eyeC = new THREE.SphereGeometry(0.045, 8, 6);
GEO.armC = new THREE.CapsuleGeometry(0.065, 0.3, 4, 8);
GEO.shoe = new THREE.BoxGeometry(0.13, 0.07, 0.2);
GEO.torsoC = new THREE.CapsuleGeometry(0.22, 0.26, 6, 12);
GEO.case = new THREE.BoxGeometry(0.34, 0.46, 0.2);
GEO.handle = new THREE.BoxGeometry(0.03, 0.3, 0.03);
GEO.cap = new THREE.SphereGeometry(0.33, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
GEO.brim = new THREE.CylinderGeometry(0.2, 0.2, 0.025, 14, 1, false, -Math.PI / 2, Math.PI);
GEO.wideBrim = new THREE.CylinderGeometry(0.48, 0.48, 0.03, 18);
const HEAD_Y = 1.2;
/** Gabarit commun passagers/personnel : grosse tête, bras, chaussures (noms legL/legR/armL/armR conservés). */
function makeFigure(o) {
  const g = new THREE.Group();
  const legL = shadowed(new THREE.Mesh(GEO.legs, smat(o.legs, 0.7))); legL.position.set(-0.1, 0.2, 0); legL.name = 'legL';
  const shoeL = new THREE.Mesh(GEO.shoe, smat(o.shoes ?? 0x1f2937, 0.5)); shoeL.position.set(0, -0.16, 0.04); legL.add(shoeL);
  const legR = legL.clone(); legR.position.x = 0.1; legR.name = 'legR';
  const torso = shadowed(new THREE.Mesh(GEO.torsoC, o.torsoMat ?? smat(o.body, 0.65))); torso.position.y = 0.6; torso.scale.set(1, 1, 0.85);
  const armL = shadowed(new THREE.Mesh(GEO.armC, smat(o.sleeve ?? o.body, 0.65))); armL.position.set(-0.27, 0.62, 0); armL.rotation.z = 0.12; armL.name = 'armL';
  const armR = armL.clone(); armR.position.x = 0.27; armR.rotation.z = -0.12; armR.name = 'armR';
  const skin = smat(o.skin ?? pick(SKINS), 0.55);
  [armL, armR].forEach(ar => { const hand = new THREE.Mesh(GEO.eyeC, skin); hand.scale.setScalar(1.6); hand.position.y = -0.22; ar.add(hand); });
  const head = shadowed(new THREE.Mesh(GEO.headC, skin)); head.position.y = HEAD_Y; head.name = 'head';
  const eyeL = new THREE.Mesh(GEO.eyeC, smat(0x15181f, 0.25)); eyeL.position.set(-0.1, HEAD_Y + 0.02, 0.28); eyeL.scale.set(1, 1.25, 0.6);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.1;
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.02), smat(0x7a2e2e, 0.5)); mouth.position.set(0, HEAD_Y - 0.1, 0.275);
  g.add(legL, legR, torso, armL, armR, head, eyeL, eyeR, mouth);
  if (o.hair !== null) { const hr = new THREE.Mesh(GEO.hair, smat(o.hair ?? pick(HAIRS), 0.75)); hr.position.set(0, HEAD_Y + 0.02, -0.04); hr.rotation.x = -0.45; g.add(hr); }
  if (o.long) { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.12), smat(o.hair ?? HAIRS[0], 0.75)); bk.position.set(0, HEAD_Y - 0.12, -0.22); g.add(bk); }
  if (o.cap != null) { const c = new THREE.Mesh(GEO.cap, smat(o.cap, 0.55)); c.position.y = HEAD_Y + 0.05; g.add(c);
    const br = new THREE.Mesh(GEO.brim, smat(o.cap, 0.55)); br.position.set(0, HEAD_Y + 0.12, 0.26); br.scale.set(1, 1, 1.3); g.add(br); }
  if (o.sunhat) { const c = new THREE.Mesh(GEO.cap, smat(o.sunhat, 0.8)); c.position.y = HEAD_Y + 0.06; c.scale.y = 1.15; g.add(c);
    const br = new THREE.Mesh(GEO.wideBrim, smat(o.sunhat, 0.8)); br.position.y = HEAD_Y + 0.12; g.add(br); }
  if (o.shades) { const sg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.04), smat(0x0b0d12, 0.15)); sg.position.set(0, HEAD_Y + 0.03, 0.29); g.add(sg); }
  if (o.vest) {   // gilet haute visibilité + bandes réfléchissantes
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.235, 0.36, 14), smat(0xe9e02a, 0.45)); v.position.y = 0.64; v.scale.z = 0.88; g.add(v);
    [0.56, 0.72].forEach(y => { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.035, 14), mat(0xe5e7eb, 0.2, 0.5)); st.position.y = y; st.scale.z = 0.89; g.add(st); });
  }
  if (o.muffs) [-1, 1].forEach(sd => { const m = new THREE.Mesh(GEO.eyeC, smat(0xf2c21b, 0.4)); m.scale.setScalar(2.3); m.position.set(sd * 0.31, HEAD_Y, 0); g.add(m); });
  if (o.tie) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.03), smat(o.tie, 0.5)); t.position.set(0, 0.68, 0.2); g.add(t); }
  return g;
}
function addRoller(g, color) {   // valise à roulettes tenue à droite
  const c = shadowed(new THREE.Mesh(GEO.case, smat(color, 0.45))); c.position.set(0.44, 0.27, -0.08); g.add(c);
  const h = new THREE.Mesh(GEO.handle, smat(0x9ca3af, 0.3)); h.position.set(0.44, 0.63, -0.08); g.add(h);
  return c;
}
const PAX_TYPES = [
  { w: 2, body: 0xd8b98c, legs: 0x2f4a73, roller: 0x1f2937 },                                     // casual (trench)
  { w: 3, body: 'bright', legs: 0x2f4a73, roller: 'bright' },                                       // casual (couleurs vives)
  { w: 2, body: 0x1f2937, legs: 0x1f2937, tie: 0x9f1d2a, brief: true, shoes: 0x3a2618 },           // business
  { w: 2, body: 'bright', legs: 0xc9b48a, sunhat: 0xe6c983, roller: 0x0e7490 },                    // tourist
  { w: 1, body: 0x8e5b8a, legs: 0x5b4636, hair: 0xd4d4d8, roller: 0x991b1b },                      // elderly
  { w: 2, body: 'bright', legs: 0x334155, backpack: true },                                        // backpacker
  { w: 1, body: 'bright', legs: 0x2f4a73, child: true },                                           // child
];
const PAX_W = PAX_TYPES.reduce((a, t) => a + t.w, 0);
function makePassenger(vip) {
  let t = PAX_TYPES[0], r = Math.random() * PAX_W; for (const x of PAX_TYPES) { if ((r -= x.w) < 0) { t = x; break; } }
  const body = vip ? 0xe7d3b0 : t.body === 'bright' ? pick(SHIRTS) : t.body;
  const g = makeFigure({ body, legs: vip ? 0xe7d3b0 : t.legs, tie: t.tie, shoes: t.shoes, hair: t.hair, long: Math.random() < 0.4 && !t.tie,
                         sunhat: t.sunhat, shades: vip || (t.tie && Math.random() < 0.5), torsoMat: vip ? mat(0xe7d3b0, 0.4, 0.1) : null });
  if (vip) addRoller(g, 0x7c2d12);
  else if (t.roller) addRoller(g, t.roller === 'bright' ? pick([0xe85d4a, 0x3b82f6, 0xf2c94c, 0x1f2937, 0x8b5cf6]) : t.roller);
  else if (t.brief) { const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.09), smat(0x5b3a1e, 0.45))); b.position.set(0.36, 0.3, 0); g.add(b); }
  if (t.backpack) { const bp = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.2), smat(pick([0x2563eb, 0xb45309, 0x15803d]), 0.6))); bp.position.set(0, 0.68, -0.26); g.add(bp); }
  if (t.child && !vip) g.scale.setScalar(0.72);
  const gem = new THREE.Mesh(GEO.gem, new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.45, roughness: 0.3 }));
  gem.position.y = 1.85; gem.scale.set(1, 1.6, 1); gem.name = 'gem';
  g.add(gem);
  if (vip) { const crown = new THREE.Mesh(GEO.crown, mat(0xfacc15, 0.25, 0.6)); crown.position.y = HEAD_Y + 0.36; g.add(crown); }
  return wrapEntity('passenger', g);
}

// Personnel : même gabarit figurine, tenue par métier (UE5 : SK_Staff*)
const STAFF_LOOK = {
  staff_checkin: { body: 0x1e3a6e, legs: 0x1e293b, scarf: 0xe85d4a },
  staff_vip: { body: 0x111827, legs: 0x111827, scarf: 0xd4a537, tie: 0xd4a537 },
  staff_manager: { body: 0x334155, legs: 0x1e293b, tie: 0x0ea5e9 },
  staff_marshal: { body: 0x1f2937, legs: 0x1e293b, vest: true, muffs: true, cap: 0x1e3a6e },
  staff_mechanic: { body: 0x1e3a6e, legs: 0x1e3a6e, vest: true, cap: 0x1e3a6e },
  staff_parking: { body: 0x166534, legs: 0x1e293b, vest: true, cap: 0x166534 },
  staff_controller: { body: 0xf3f4f6, legs: 0x1e293b, tie: 0x1e3a6e },
  wh_worker: { body: 0x1f2937, legs: 0x1e293b, vest: true, muffs: true },
  staff_boarding: { body: 0x1e3a6e, legs: 0x1e293b, scarf: 0xe85d4a, long: true },
  staff_security: { body: 0x3b5ea8, legs: 0x0f172a, cap: 0x1e2f5c, tie: 0x0f172a },
  staff_info: { body: 0xf8fafc, legs: 0x334155, scarf: 0x0ea5e9 },
  staff_janitor: { body: 0x3b6fc0, legs: 0x1e3a6e, cap: 0x3b6fc0 },
};
function makeStaff(type) {
  const L = STAFF_LOOK[type];
  const g = makeFigure({ body: L.body, legs: L.legs, cap: L.cap, vest: L.vest, muffs: L.muffs, tie: L.tie, long: L.long, hair: L.cap != null ? undefined : undefined });
  if (L.scarf != null) { const sc = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 14), smat(L.scarf, 0.5)); sc.rotation.x = Math.PI / 2; sc.position.y = 0.88; g.add(sc); }
  if (type === 'staff_janitor') {
    const mop = new THREE.Group(); mop.name = 'tool';
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6), smat(0x92400e)); stick.position.y = 0.6;
    const head2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.14), smat(0xe2e8f0)); head2.position.y = 0.04;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.2, 10), smat(0xf2c21b, 0.5)); bucket.position.set(0.2, 0.1, 0.1);
    mop.add(stick, head2, bucket); mop.position.set(0.36, 0, 0.12); mop.rotation.z = -0.15; g.add(mop);
  }
  if (type === 'staff_security') { const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), smat(0xfacc15, 0.3)); badge.position.set(0.1, 0.74, 0.2); g.add(badge); }
  if (type === 'staff_info' || type === 'staff_manager') { const tab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.03), smat(0x111827, 0.3)); tab.position.set(0.3, 0.55, 0.14); tab.rotation.x = -0.6; g.add(tab); }
  return wrapEntity(type, g);
}
const LITTER = { paper: new THREE.IcosahedronGeometry(0.09, 0), cup: new THREE.CylinderGeometry(0.055, 0.04, 0.13, 8), mPaper: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }), mCup: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }) };
function makeLitter() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(LITTER.paper, LITTER.mPaper); a.position.set(rand(-0.1, 0.1), 0.07, rand(-0.1, 0.1)); a.scale.y = 0.7;
  const b = new THREE.Mesh(LITTER.cup, LITTER.mCup); b.rotation.z = Math.PI / 2; b.position.set(rand(-0.15, 0.15), 0.05, rand(-0.15, 0.15));
  g.add(a); if (Math.random() < 0.6) g.add(b);
  return g;
}

// Véhicules et tenues des équipes au sol (UE5 : SK_BaggageTug, SK_FuelTruck…). Avant du véhicule = +X.
/*__AIRPORT_JS__*/
function makeGroundUnit(type) {
  let g;
  const PUT = (m, x, y, z, sc) => { m.position.set(x, y, z); if (sc) m.scale.setScalar(sc); g.add(m); return m; };
  if (type === 'staff_marshal' || type === 'staff_mechanic' || type === 'staff_parking') {
    const root = makeStaff(type); g = root.children[0];
    if (type === 'staff_marshal') {   // gilet réfléchissant + bâtons lumineux
      [-1, 1].forEach(sd => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), NIGHT.wand); w.position.set(sd * 0.36, 0.78, 0.12); w.rotation.z = sd * 0.5; w.name = sd < 0 ? 'wandL' : 'wandR'; g.add(w); });
    }
    if (type === 'staff_mechanic') { const tb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.16), smat(0xdc2626, 0.4)); tb.position.set(0.42, 0.32, 0); g.add(tb); }
    return root;
  }
  g = AirportAssets.ground(type);
  return wrapEntity(type, g);
}

function makeZombie() {
  const g = new THREE.Group();
  const skin = mat(0x86efac, 0.7), cloth = smat(0x7c3aed, 0.75);
  const legL = shadowed(new THREE.Mesh(GEO.legs, smat(0x475569))); legL.position.set(-0.09, 0.18, 0); legL.name = 'legL';
  const legR = legL.clone(); legR.position.x = 0.09; legR.name = 'legR';
  const torso = shadowed(new THREE.Mesh(GEO.torso, cloth)); torso.position.y = 0.55;
  const head = shadowed(new THREE.Mesh(GEO.head, skin)); head.position.y = 1.08; head.scale.set(1.08, 1, 1);
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 0.4 });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeW); eL.position.set(-0.08, 1.12, 0.18);
  const eR = eL.clone(); eR.position.set(0.09, 1.09, 0.18); eR.scale.setScalar(0.75);
  const armL = shadowed(new THREE.Mesh(GEO.arm, skin)); armL.rotation.x = Math.PI / 2; armL.position.set(-0.26, 0.78, 0.22); armL.name = 'armL';
  const armR = armL.clone(); armR.position.x = 0.26; armR.name = 'armR';
  const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.02), smat(0x14532d)); stitch.position.set(0, 0.98, 0.21);
  g.add(legL, legR, torso, head, eL, eR, armL, armR, stitch);
  return wrapEntity('zombie', g);
}

function makeCar(color = pick([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xf8fafc, 0xf472b6])) {
  const g = new THREE.Group();
  const body = shadowed(new THREE.Mesh(GEO.carBody, smat(color, 0.45))); body.position.y = 0.35;
  const cab = shadowed(new THREE.Mesh(GEO.carCab, smat(0xe0f2fe, 0.25))); cab.position.set(-0.08, 0.72, 0);
  g.add(body, cab);
  [[-0.48, 0.42], [0.48, 0.42], [-0.48, -0.42], [0.48, -0.42]].forEach(([x, z]) => {
    const w = new THREE.Mesh(GEO.wheel, smat(0x1e293b, 0.8)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.2, z); g.add(w);
  });
  [-0.25, 0.25].forEach(z => { const l = new THREE.Mesh(GEO.lamp, NIGHT.head); l.position.set(0.76, 0.4, z); g.add(l); });
  return wrapEntity('car', g);
}

// Rangée de hublots (texture partagée) — UE5 : decal M_Windows
const PLANE_WIN = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 16; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) { x.fillStyle = '#1b2433'; x.beginPath(); x.roundRect(8 + i * 19.4, 2, 10, 12, 4); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { geo: new THREE.PlaneGeometry(3.0, 0.1), mat: new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.2, metalness: 0.3 }) }; })();
function makeAirplane(livery = 0x38bdf8, express = false) {
  const p = new THREE.Group();
  const white = mat(0xf8fafc, 0.3, 0.05), liv = mat(livery, 0.38), dark = mat(0x1e293b, 0.2), grey = mat(0xd1d5db, 0.35, 0.2);
  const ext = (pts, depth, m) => {
    const s = new THREE.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
    g.translate(0, 0, -depth / 2); return shadowed(new THREE.Mesh(g, m));
  };
  const at = (o, x, y, z) => { o.position.set(x, y, z); p.add(o); return o; };
  // Fuselage + cheatlines + hublots
  const body = shadowed(new THREE.Mesh(new THREE.LatheGeometry(
    [[0,-2.68],[.065,-2.61],[.135,-2.49],[.245,-2.24],[.364,-1.94],[.43,-1.73],[.465,-1.52],[.47,-1.35],[.47,1.58],[.45,1.83],[.4,2.01],[.32,2.17],[.22,2.29],[.12,2.36],[0,2.39]].map(([r,a]) => new THREE.Vector2(r,a)), 32), white)); body.rotation.z = -Math.PI / 2; at(body, 0, 1.0, 0);
  [-1, 1].forEach(s => {
    at(new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.05, 0.02), liv), 0.05, 0.89, s * 0.457);
    at(new THREE.Mesh(PLANE_WIN.geo, PLANE_WIN.mat), 0, 1.105, s * 0.461).rotation.y = s < 0 ? Math.PI : 0;
  });
  const cockpit = at(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.095, 0.55), dark), 2.095, 1.175, 0); cockpit.rotation.z = -0.5;
  // Porte avant gauche (côté passerelle)
  at(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.66, 0.03), mat(0xcbd5e1, 0.4)), 1.5, 1, 0.47);
  at(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.6, 0.035), mat(0xf1f5f9, 0.5)), 1.5, 1, 0.47);
  // Service doors, registration marks and polished window belt.
  for(const s of [-1,1]){
    for(const x of [-1.4,1.47]){
      at(new THREE.Mesh(new THREE.BoxGeometry(.222,.488,.024),grey),x,1.02,s*.469);
      at(new THREE.Mesh(new THREE.BoxGeometry(.19,.453,.028),white),x,1.02,s*.47);
      at(new THREE.Mesh(new THREE.BoxGeometry(.07,.09,.033),dark),x,1.115,s*.472);
      at(new THREE.Mesh(new THREE.BoxGeometry(.071,.018,.036),liv),x,1.01,s*.472);
    }
    for(let j=0;j<4;j++) at(new THREE.Mesh(new THREE.BoxGeometry(.045,.065,.023),dark),-1.21+.068*j,1.225,s*.417);
  }
  // Ailes en flèche (extrusions)
  const wingPts = [[0.85, 0], [-0.35, 0], [-1.3, 2.6], [-0.9, 2.6]];
  [1, -1].forEach(s => {
    const w = ext(wingPts, 0.08, white); w.rotation.x = s * Math.PI / 2; at(w, 0, 0.8, 0);
    const wl = at(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.05), liv), -1.12, 0.98, s * 2.6); wl.rotation.z = 0.35;
    const eng = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.9, 16), grey)); eng.rotation.z = Math.PI / 2; at(eng, 0.45, 0.55, s * 1.25);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.14, 16), liv); ring.rotation.z = Math.PI / 2; at(ring, 0.78, 0.55, s * 1.25);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.047,.06,.065,12), grey); hub.rotation.z = Math.PI/2; at(hub,.91,.55,s*1.25);
    for(let n=0;n<3;n++) at(new THREE.Mesh(new THREE.BoxGeometry(.35,.052,.075), grey),-.47-n*.23,.764,s*(1.08+n*.47));
    for(const x of [.85,.054]){
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.247,.247,.043,20),white);
      band.rotation.z=Math.PI/2;at(band,x,.55,s*1.25);
    }
    const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.158,.194,.164,16),dark);
    exhaust.rotation.z=Math.PI/2;at(exhaust,-.073,.55,s*1.25);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 14), dark); intake.rotation.z = Math.PI / 2; at(intake, 0.89, 0.55, s * 1.25);
    at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.06), grey), 0.35, 0.72, s * 1.25);
    const hs = ext([[-1.75, 0], [-2.3, 0], [-2.62, 1.05], [-2.38, 1.05]], 0.05, white); hs.rotation.x = s * Math.PI / 2; at(hs, 0, 1.1, 0);
  });
  // Feux de navigation (rouge à gauche, vert à droite, blanc en queue) — visibles la nuit
  const navGeo = new THREE.SphereGeometry(0.07, 8, 6);
  at(new THREE.Mesh(navGeo, NIGHT.navR), -1.15, 0.86, 2.66); at(new THREE.Mesh(navGeo, NIGHT.navG), -1.15, 0.86, -2.66); at(new THREE.Mesh(navGeo, NIGHT.navW), -2.7, 1.05, 0);
  // Dérive aux couleurs de la compagnie
  at(ext([[-1.28, 0], [-2.28, 0], [-2.67, 1.23], [-2.34, 1.23]], 0.08, express ? mat(0xf97316, 0.38) : liv), 0, 1.13, 0);
  at(ext([[-1.39,.03],[-2.29,.03],[-2.56,.86],[-2.02,.58]], .095, smat(0x123574)),0,1.13,0);
  at(ext([[-1.45,.04],[-2.36,.25],[-2.41,.4],[-1.63,.24]], .108, white),0,1.13,0);
  if (express) { const b = at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.12), mat(0xfde047, 0.3)), -2.15, 2.05, 0); b.rotation.z = 0.9; }
  // Train d'atterrissage
  [[1.6, 0], [-0.15, 0.45], [-0.15, -0.45]].forEach(([x, z]) => {
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), grey), x, 0.39, z);
    for(const side of [-1,1]){
      const hub=at(new THREE.Mesh(new THREE.CylinderGeometry(.078,.078,.016,12),grey),x,.15,z+side*.06);
      hub.rotation.x=Math.PI/2;
    }
    const wh = at(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), dark), x, 0.15, z); wh.rotation.x = Math.PI / 2;
  });
  p.scale.setScalar(CONFIG.plane.scale);
  return wrapEntity('airplane', p);
}

function makeUfo() {
  const g = new THREE.Group();
  const disc = shadowed(new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16), mat(0xf9a8d4, 0.35, 0.15)), true, false); disc.scale.set(1, 0.26, 1);
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.16, 10, 40), mat(0xc4b5fd, 0.3)); rimRing.rotation.x = Math.PI / 2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x99f6e4, roughness: 0.1, transparent: true, opacity: 0.75 })); dome.position.y = 0.35;
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), mat(0xa3e635, 0.5)); pilot.position.y = 0.6;
  const lights = new THREE.Group(); lights.name = 'lights';
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: [0xfde047, 0x67e8f9, 0xf0abfc][i % 3], emissiveIntensity: 1.2 }));
    l.position.set(Math.cos(a) * 1.85, -0.12, Math.sin(a) * 1.85); lights.add(l);
  }
  g.add(disc, rimRing, dome, pilot, lights);
  const root = wrapEntity('ufo', g);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 2.0, 1, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.name = 'beam'; beam.visible = false; root.add(beam);
  return root;
}

function makeFurniture(type) {
  const g = new THREE.Group();
  const add = (geo, m, x, y, z, cast = true) => { const o = shadowed(new THREE.Mesh(geo, m), cast); o.position.set(x, y, z); g.add(o); return o; };
  const asset = AirportAssets.furniture(type);
  if (asset) return wrapEntity(type,asset);
  if (type === 'cafe') {
    add(new THREE.BoxGeometry(2.7, 1.1, 1.1), mat(0xfff7ed, 0.6), 0, 0.55, -0.75);
    const aw = add(new THREE.BoxGeometry(2.85, 0.35, 1.45), mat(0xf97316, 0.55), 0, 1.85, -0.65); aw.rotation.x = 0.18;
    [-1.2, 1.2].forEach(x => add(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 8), mat(0x9a3412, 0.5), x, 0.9, -1.15));
    add(new THREE.BoxGeometry(0.7, 0.55, 0.5), mat(0xef4444, 0.35), -0.5, 1.35, -0.75);
    [-0.75, 0.75].forEach(x => { add(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), mat(0xffffff, 0.45), x, 0.72, 0.6); add(new THREE.CylinderGeometry(0.06, 0.16, 0.72, 8), mat(0x475569, 0.5), x, 0.36, 0.6); });
  } else if (type === 'dutyfree') {
    add(new THREE.BoxGeometry(2.8, 1.95, 0.7), mat(0xffe4e6, 0.6), 0, 0.975, -0.95);
    add(new THREE.BoxGeometry(2.9, 0.45, 0.8), mat(0xf43f5e, 0.5), 0, 2.05, -0.92);
    const pc = [0x38bdf8, 0xfacc15, 0xa855f7, 0x34d399];
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.32, 0.32, 0.32), mat(pc[i % 4], 0.4), -1.0 + i * 0.4, 1.25, -0.6, false);
    add(new THREE.BoxGeometry(1.7, 0.75, 0.8), mat(0xffffff, 0.55), 0, 0.375, 0.45);
  } else if (type === 'restaurant') {
    // Cuisine ouverte au fond, auvent sarcelle, 3 tables rondes en terrasse
    add(new THREE.BoxGeometry(4.3, 1.1, 0.9), mat(0xf0fdfa, 0.6), 0, 0.55, -1.0);
    add(new THREE.BoxGeometry(4.3, 0.12, 0.95), mat(0x0f766e, 0.5), 0, 1.12, -1.0);
    add(new THREE.BoxGeometry(4.4, 1.7, 0.18), mat(0xccfbf1, 0.6), 0, 1.2, -1.45);
    const aw = add(new THREE.BoxGeometry(4.5, 0.18, 1.2), mat(0x14b8a6, 0.55), 0, 2.15, -0.95); aw.rotation.x = 0.22;
    for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.25, 0.2, 0.05), mat(i % 2 ? 0xffffff : 0x0d9488, 0.5), -2.0 + i * 0.5, 1.97, -0.38, false);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 12), mat(0x94a3b8, 0.3, 0.6), 1.4, 1.4, -1.05);
    [-1.45, 0, 1.45].forEach(x => {
      add(new THREE.CylinderGeometry(0.45, 0.45, 0.07, 18), mat(0xffffff, 0.45), x, 0.74, 0.65);
      add(new THREE.CylinderGeometry(0.05, 0.14, 0.72, 8), mat(0x334155, 0.5), x, 0.36, 0.65);
      [-0.62, 0.62].forEach(dx => { add(new THREE.BoxGeometry(0.34, 0.08, 0.34), mat(0xfb923c, 0.6), x + dx, 0.45, 0.65); add(new THREE.BoxGeometry(0.06, 0.45, 0.34), mat(0xfb923c, 0.6), x + dx * 1.25, 0.68, 0.65); });
    });
  } else if (type === 'viplounge') {
    // Salon VIP : moquette sombre, cloisons dorées, fauteuils club, bar, comptoir d'accueil
    add(new THREE.BoxGeometry(4.5, 0.04, 2.95), mat(0x1f2937, 0.9), 0, 0.02, 0, false);
    add(new THREE.BoxGeometry(4.5, 1.6, 0.1), mat(0x0f172a, 0.5), 0, 0.8, -1.45); add(new THREE.BoxGeometry(4.5, 0.08, 0.14), mat(0xfbbf24, 0.3, 0.7), 0, 1.62, -1.45);
    [-2.2, 2.2].forEach(x => { add(new THREE.BoxGeometry(0.1, 1.1, 2.9), mat(0x0f172a, 0.5), x, 0.55, 0); add(new THREE.BoxGeometry(0.14, 0.08, 2.9), mat(0xfbbf24, 0.3, 0.7), x, 1.12, 0); });
    add(new THREE.BoxGeometry(1.6, 0.95, 0.45), mat(0x78350f, 0.4), 1.2, 0.48, -1.05); add(new THREE.BoxGeometry(1.7, 0.06, 0.55), mat(0xfbbf24, 0.3, 0.7), 1.2, 0.98, -1.05);
    for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 8), mat([0x16a34a, 0xdc2626, 0xfbbf24, 0x60a5fa][i], 0.2), 0.75 + i * 0.3, 1.13, -1.1, false);
    [[-1.4, -0.5], [-0.4, -0.5], [-1.4, 0.55], [-0.4, 0.55]].forEach(([x, z]) => {
      add(new THREE.BoxGeometry(0.62, 0.32, 0.6), mat(0x7c2d12, 0.6), x, 0.28, z); add(new THREE.BoxGeometry(0.62, 0.45, 0.14), mat(0x7c2d12, 0.6), x, 0.55, z - 0.27);
    });
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), mat(0xfbbf24, 0.3, 0.7), -0.9, 0.45, 0.02); add(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), mat(0x111827, 0.4), -0.9, 0.21, 0.02);
    add(new THREE.BoxGeometry(0.9, 0.9, 0.4), mat(0x111827, 0.4), 1.4, 0.45, 1.1); add(new THREE.BoxGeometry(0.95, 0.06, 0.45), mat(0xfbbf24, 0.3, 0.7), 1.4, 0.92, 1.1);
    const crown = add(new THREE.CylinderGeometry(0.2, 0.16, 0.18, 6), mat(0xfacc15, 0.25, 0.7), 1.4, 1.75, 1.1, false); void crown;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), mat(0x94a3b8, 0.4, 0.5), 1.4, 1.3, 1.1, false);
  } else if (type === 'kidsplay') {
    // Aire de jeux : sol souple, toboggan, piscine à balles, cubes
    add(new THREE.BoxGeometry(2.9, 0.06, 2.9), mat(0x86efac, 0.9), 0, 0.03, 0, false);
    [[-1.42, 0, 0.08, 2.9], [1.42, 0, 0.08, 2.9], [0, -1.42, 2.9, 0.08]].forEach(([x, z, w, d]) => add(new THREE.BoxGeometry(w, 0.45, d), mat(0xf472b6, 0.6), x, 0.25, z));
    add(new THREE.BoxGeometry(0.7, 1.1, 0.7), mat(0x60a5fa, 0.6), -0.8, 0.55, -0.8); add(new THREE.BoxGeometry(0.8, 0.08, 0.8), mat(0xfacc15, 0.5), -0.8, 1.14, -0.8);
    const slide = add(new THREE.BoxGeometry(0.5, 0.06, 1.5), mat(0xef4444, 0.4), -0.8, 0.6, 0.15); slide.rotation.x = 0.75;
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.35, 20), mat(0xffffff, 0.6), 0.6, 0.2, -0.5);
    const cols = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xa855f7];
    for (let i = 0; i < 14; i++) { const a = rand(0, Math.PI * 2), r = rand(0, 0.6); add(new THREE.SphereGeometry(0.1, 8, 6), mat(cols[i % 5], 0.4), 0.6 + Math.cos(a) * r, 0.4, -0.5 + Math.sin(a) * r, false); }
    [[0.9, 0.8, 0xfacc15], [0.45, 0.95, 0x3b82f6], [0.7, 0.85, 0xef4444]].forEach(([x, z, c], i) => add(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(c, 0.5), x, 0.15 + (i === 2 ? 0.3 : 0), z));

  }
  return wrapEntity(type, g);
}

/** Grande enseigne de bâtiment (même style que MAIN TERMINAL / BUSINESS OFFICE) */
function makeBigSign(text, width = 5.2) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 96; const x = c.getContext('2d');
  x.fillStyle = '#1e293b'; x.beginPath(); x.roundRect(4, 4, 632, 88, 40); x.fill(); x.fillStyle = '#fbbf24'; x.font = '900 48px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 320, 50);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false })); sp.scale.set(width, width * 0.15, 1); return sp;
}
function makeLabelSprite(text, bg = '#fbbf24', fg = '#1e293b', scale = 1.2) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const x = c.getContext('2d'); x.fillStyle = bg;
  x.beginPath(); x.roundRect(4, 4, 120, 56, 7); x.fill();
  x.fillStyle = fg; x.font = 'bold 43px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 34);
  const labelMap=new THREE.CanvasTexture(c); labelMap.colorSpace=THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelMap, depthWrite: false }));
  s.scale.set(scale, scale / 2, 1); return s;
}

