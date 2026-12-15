// =============================================================================
// 5. MONDE — presqu'île, pistes, tarmac, routes, parkings, terminal cutaway
// =============================================================================
const WORLD = (() => {
  const W = { root: new THREE.Group(), movers: [], t: 0 }; scene.add(W.root);
  const add = (o, parent) => { (parent || W.root).add(o); return o; };
  const box = (w, h, d, m, x, y, z, parent, cast = false) => {
    const o = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'number' ? mat(m, 0.8) : m), cast, true);
    o.position.set(x, y, z); return add(o, parent);
  };
  const cyl = (rt, rb, h, m, x, y, z, seg = 16, parent) => { const o = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)); o.position.set(x, y, z); return add(o, parent); };

  // ---------------------------------------------------------------- textures procédurales
  const canvasTex = (size, draw) => {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const blobs = (x, s, n, colors, rmin, rmax) => {
    for (let i = 0; i < n; i++) {
      const px = Math.random() * s, py = Math.random() * s, r = rand(rmin, rmax), g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, pick(colors)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  };
  const grain = (x, s, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; x.fillRect(Math.random() * s, Math.random() * s, 2, 2); } };
  const grassTex = canvasTex(1024, (x, s) => {
    x.fillStyle = '#69a64c'; x.fillRect(0, 0, s, s);
    blobs(x, s, 420, ['rgba(84,148,64,.5)', 'rgba(130,186,92,.4)', 'rgba(62,120,56,.35)', 'rgba(150,196,100,.25)'], 25, 110);
    for (let i = 0; i < s; i += 64) { x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(i, 0, 32, s); } // tontes
    grain(x, s, 9000, 0.06);
  });
  grassTex.repeat.set(1 / 28, 1 / 28);
  const concreteTex = canvasTex(1024, (x, s) => {
    x.fillStyle = '#d9d5cd'; x.fillRect(0, 0, s, s);
    blobs(x, s, 60, ['rgba(196,192,184,.28)', 'rgba(238,235,228,.3)'], 15, 60);
    // Expansion joints and different curing tones per concrete pour.
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      x.fillStyle='rgba(71,64,62,'+(.02+.125*(.5+.5*Math.sin(i*81.6+j*104.1)))+')';
      x.fillRect(i*s/8,j*s/8,s/8,s/8);
    }
    x.strokeStyle = 'rgba(88,80,74,.62)'; x.lineWidth = 1.85;
    for (let i = 0; i <= s; i += s / 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, s); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(s, i); x.stroke(); }
    blobs(x, s, 3, ['rgba(90,84,74,.10)'], 6, 16); grain(x, s, 48000, 0.067);
  });
  concreteTex.repeat.set(1 / 18, 1 / 18);
  const asphaltTex = canvasTex(256, (x, s) => { x.fillStyle = '#43454b'; x.fillRect(0, 0, s, s); blobs(x, s, 40, ['rgba(88,88,94,.4)', 'rgba(32,33,38,.4)'], 10, 40); grain(x, s, 3000, 0.08); });

  const asphalt = new THREE.MeshStandardMaterial({ color: 0xffffff, map: asphaltTex, roughness: 0.92 });
  const roadMat = mat(0x4d5563, 0.9), white = mat(0xf8fafc, 0.6), yellow = mat(0xfacc15, 0.55);
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa39fa2, map: concreteTex, roughness: 0.69,roughnessMap:concreteTex,bumpMap:concreteTex,bumpScale:.036 });
  // Verre éclairé de l'intérieur : carreaux ambrés + meneaux sombres (façades, pignons, verrières, passerelles)
  const paneTex = canvasTex(128, (x, s) => {
    const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#ffdc93'); g.addColorStop(1, '#de690f'); x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.moveTo(0, s * 0.7); x.lineTo(s * 0.7, 0); x.lineTo(s, 0); x.lineTo(0, s); x.fill();
    x.fillStyle = '#2b3540'; x.fillRect(0, 0, s, 7); x.fillRect(0, 0, 7, s); x.fillRect(0, s / 2 - 2, s, 4);
  });
  W.litGlass = new THREE.MeshStandardMaterial({ color: 0x8fa6b8, map: paneTex, emissive: 0xffffff, emissiveMap: paneTex, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.4, envMapIntensity: 1.2, side: THREE.DoubleSide });
  W.litGlass.map.wrapS = W.litGlass.map.wrapT = THREE.RepeatWrapping;

  // ---------------------------------------------------------------- ciel dégradé
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: COLORS.skyTop.clone() }, mid: { value: COLORS.skyMid.clone() }, bot: { value: COLORS.skyBot.clone() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, mid, bot; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.1 ? mix(mid, top, smoothstep(0.1, 0.65, h)) : mix(bot, mid, smoothstep(-0.08, 0.1, h)); gl_FragColor = vec4(c, 1.0); }`,
  });
  W.sky = add(new THREE.Mesh(new THREE.SphereGeometry(620, 32, 16), skyMat));

  // ---------------------------------------------------------------- presqu'île organique
  const ISL = { cx: 2, cz: -4, rx: 84, rz: 64 };   // île agrandie (v0.10) — l'aéroport jouable reste au centre
  const islandPt = (t, off = 0) => {
    const c = Math.cos(t), s = Math.sin(t);
    const sx = Math.sign(c) * Math.pow(Math.abs(c), 0.5), sz = Math.sign(s) * Math.pow(Math.abs(s), 0.5);
    const wob = 1 + 0.03 * Math.sin(t * 3 + 0.7) + 0.022 * Math.sin(t * 7 + 2.1) + 0.012 * Math.sin(t * 13 + 1.3);
    return { x: ISL.cx + (ISL.rx * wob + off) * sx, z: ISL.cz + (ISL.rz * wob + off) * sz };
  };
  const outline = (off, n = 220) => Array.from({ length: n }, (_, i) => islandPt(i / n * Math.PI * 2, off));
  const toShape = pts => { const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p.x, -p.z) : sh.moveTo(p.x, -p.z)); sh.closePath(); return sh; };
  const inPoly = (pts, x, z) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) ins = !ins; } return ins; };
  const flat = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.rotation.x = -Math.PI / 2; o.position.y = y; o.receiveShadow = true; return add(o); };

  // Océan : dégradé turquoise près des côtes → bleu profond au large
  const oceanGeo = new THREE.PlaneGeometry(1300, 1300, 90, 90), col = [], P = oceanGeo.attributes.position;
  const near = new THREE.Color(0x26a2b8), far = new THREE.Color(0x14497e), tmp = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const d = Math.hypot((P.getX(i) - 1) / 1.2, P.getY(i) - 1); tmp.copy(near).lerp(far, Math.pow(clamp((d - 75) / 120, 0, 1), 0.7)); col.push(tmp.r, tmp.g, tmp.b); }
  oceanGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  W.waterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.1, metalness: 0.3, envMapIntensity: 1.2 });
  flat(oceanGeo, W.waterMat, -0.6);
  flat(new THREE.ShapeGeometry(toShape(outline(11))), new THREE.MeshStandardMaterial({ color: 0x5cc4c0, transparent: true, opacity: 0.45, depthWrite: false, roughness: 0.2 }), -0.53);
  flat(new THREE.ShapeGeometry(toShape(outline(5.5))), new THREE.MeshStandardMaterial({ color: 0xa6e8da, transparent: true, opacity: 0.4, depthWrite: false, roughness: 0.2 }), -0.5);
  { // Écume au bord de la plage (anneau entre deux contours)
    const sh = toShape(outline(5.2)); sh.holes.push(new THREE.Path(outline(3.6).map(p => new THREE.Vector2(p.x, -p.z))));
    flat(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.4 }), -0.46);
  }
  const extr = (shape, depth, bt, bs, m, top) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 4, curveSegments: 6 });
    const o = new THREE.Mesh(g, m); o.rotation.x = -Math.PI / 2; o.position.y = top - depth - bt; o.receiveShadow = true; return add(o);
  };
  extr(toShape(outline(3.2)), 0.3, 0.3, 1.4, mat(0xf2dba4, 0.95), -0.1);                                         // plage
  extr(toShape(outline(0)), 0.5, 0.3, 0.9, new THREE.MeshStandardMaterial({ color: 0xffffff, map: grassTex, roughness: 0.95 }), 0.15); // herbe

  // Collines boisées (coin nord-est comme sur la référence)
  W.hills = [{ x: 31, z: -40, r: 5, h: 2.4 }, { x: -62, z: 40, r: 10, h: 3.6 }, { x: 74, z: -54, r: 12, h: 4.5 }, { x: 46, z: -62, r: 8, h: 3 }, { x: -39, z: 27, r: 7, h: 2.6 }];
  const hillMat = mat(0x4f7d39, 0.95);
  W.hills.forEach(h => { const m = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), hillMat)); m.scale.set(h.r, h.h, h.r); m.position.set(h.x, 0.1, h.z); add(m); });
  const hillY = (x, z) => W.hills.reduce((m, h) => { const d = Math.hypot(x - h.x, z - h.z) / h.r; return Math.max(m, d < 1 ? h.h * Math.sqrt(1 - d * d) : 0); }, 0);

  // ---------------------------------------------------------------- pistes + balisage
  W.RW_ARR = -31; W.RW_DEP = -22.5;
  const lights = [];
  const {put,model} = AirportAssets;
  [W.RW_ARR, W.RW_DEP].forEach(zPos => {
    const g = add(new THREE.Group()); g.position.set(-2, 0.21, zPos);
    // Modular 128 m runway with separate live 09/27 designators.
    const threshold=model('PI01','threshold',n=>!n.endsWith('_number'));
    put(g,threshold,60,-.076,0,[.362,.46,.445],Math.PI/2);
    put(g,threshold.clone(),-60,-.076,0,[.362,.46,.445],-Math.PI/2);
    const long=zPos===W.RW_ARR, sections=long?14:10;
    for(let i=0;i<sections;i++)put(g,long?'PI02':'PI03',-56+(i+.5)*112/sections,-.076,0,
      [(112/sections+.012)/(long?12:18),.46,6.51/(long?18:12)]);
    { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x2 = c.getContext('2d'); x2.fillStyle = '#fff'; x2.font = '900 54px Nunito, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
      const num = zPos === W.RW_ARR ? ['09R', '27L'] : ['09L', '27R'];
      num.forEach((t, k) => { x2.clearRect(0, 0, 128, 64); x2.fillText(t, 64, 34); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 0.7 })); m.rotation.x = -Math.PI / 2; m.rotation.z = k ? Math.PI / 2 : -Math.PI / 2; m.position.set(k ? 58.7 : -58.7, 0.057, 0); g.add(m); tx.image = (() => { const cc = document.createElement('canvas'); cc.width = 128; cc.height = 64; cc.getContext('2d').drawImage(c, 0, 0); return cc; })(); }); }
    AirportAssets.instanceFixed(g);
    for (let x = -65.5; x <= 61.6; x += 3) lights.push([x, zPos + 3.45], [x, zPos - 3.45]);
  });
  asphaltTex.repeat.set(8, 1);
  const lightMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffc46b, emissiveIntensity: 1.4 }), lights.length);
  const m4 = new THREE.Matrix4();
  lights.forEach(([x, z], i) => { m4.makeTranslation(x, 0.3, z); lightMesh.setMatrixAt(i, m4); });
  add(lightMesh);

  // ---------------------------------------------------------------- taxiways courbes (rubans)
  const ribbon = (pts, width, y, m, segLen = 0.4) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V3(x, y, z)), false, 'centripetal');
    const n = Math.max(2, Math.ceil(curve.getLength() / segLen)), S = curve.getSpacedPoints(n);
    const pos = [], uv = [], idx = []; let acc = 0;
    for (let i = 0; i <= n; i++) {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l * width / 2, nz = dx / l * width / 2;
      if (i) acc += S[i].distanceTo(S[i - 1]);
      pos.push(S[i].x + nx, y, S[i].z + nz, S[i].x - nx, y, S[i].z - nz); uv.push(acc / 6, 0, acc / 6, 1);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; return add(o);
  };
  const taxiMat = new THREE.MeshStandardMaterial({ color: 0x4b5361, roughness: 0.9, side: THREE.DoubleSide });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5, emissive: 0x5a4500, side: THREE.DoubleSide });
  [
    [[-22.5, -17.2], [-22.5, -32.5]], [[-11.5, -17.2], [-11.5, -32.5]], [[-0.5, -17.2], [-0.5, -32.5]], [[10.5, -17.2], [10.5, -32.5]], [[22, -17.2], [22, -32.5]],
    [[-31, -17.3], [-34.5, -18.6], [-37, -21.8], [-37, -28.4], [-35.2, -31.6], [-32, -32.4]],
    [[24, -17.3], [29.2, -18.4], [33.8, -21.6], [34, -28.4], [32.2, -31.6], [29, -32]],
    [[-19, -31], [-16.2, -28.6], [-14.6, -25.6], [-13.6, -22.5]],
    [[13, -31], [15.8, -28.6], [17.4, -25.6], [18.4, -22.5]],
  ].forEach(p => { ribbon(p, 2.3, 0.215, taxiMat); ribbon(p, 0.12, 0.226, lineMat); });

  // ---------------------------------------------------------------- tarmac
  const rrShape = (x0, y0, x1, y1, r) => {
    const s = new THREE.Shape(); s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r);
    s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s;
  };
  const slab = (shape, m, top, thick = 0.06) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }), m); o.rotation.x = -Math.PI / 2; o.position.y = top - thick; o.receiveShadow = true; return add(o); };
  slab(rrShape(-37, 4.4, 26.5, 17.5, 2.5), concreteMat, 0.2);                // z -17.5 → -4.4
  // Narrow paired rubber traces along the entry to each stop.
  const rubberMap=canvasTex(256,(ctx,s)=>{
    const g=ctx.createLinearGradient(0,0,0,s);
    for(const [k,c] of [[0,0],[.32,.19],[.62,.31],[1,0]])g.addColorStop(k,'rgba(44,37,35,'+c+')');
    ctx.fillStyle=g;
    for(const i of [25,38,72,88,157,175,207,222])ctx.fillRect(i,0,9,s);
  });
  const scuff=mat(0x443832,.84,0,{map:rubberMap,transparent:true,opacity:.36,depthWrite:false});
  const traces=new THREE.InstancedMesh(new THREE.PlaneGeometry(2.42,5.58),scuff,5);
  CONFIG.gates.xs.forEach((x,i)=>traces.setMatrixAt(i,new THREE.Matrix4().makeRotationX(-Math.PI/2).setPosition(x,.204,-14.5)));
  add(traces);
  for (let x = -35; x <= 24; x += 2.4) box(1.2, 0.02, 0.1, white, x, 0.205, -16.8);   // voie de service

  const GC = CONFIG.gates, PC = CONFIG.plane;
  W.gatePositions = GC.xs.map(x => V3(x, 0.22, GC.standZ));
  const stand = (x, zStop) => { box(0.14, 0.02, 9, yellow, x, 0.206, zStop - 4.5); box(2.6, 0.02, 0.14, white, x, 0.206, zStop); };
  const bridgeMat = mat(0xeef0f2, 0.45), glassDark = mat(0x334155, 0.2, 0.3), steel = mat(0x94a3b8, 0.5, 0.3);
  const CONE_MAT = mat(0xf26b1d, 0.5), RED_PAINT = mat(0xd63a2f, 0.7);
  const rubber = smat(0x18202d), beacon = mat(0xffcf5a,.24,0,{emissive:0xff9d2a,emissiveIntensity:4});
  const place=(code,x,z,scale,yaw=0,y=.206)=>put(W.root,code,x,y,z,scale,yaw);
  // Passerelle télescopique : tunnel incliné du terminal/jetée (y sol) jusqu'à la porte de l'avion (y = doorY)
  W.bridges = [];
  W.gatePositions.forEach((gp, i) => {
    const doorZ = GC.standZ + PC.doorOffset, x = gp.x - PC.bridgeX;
    // Adapt Terminal A to five simulation stands. Keep the entrance, telescoping
    // corridor and wheeled docking head independent so the aircraft can push back.
    const z0 = i<2 ? -5.57 : -4.69;
    stand(gp.x,doorZ+1.6);
    const g=add(new THREE.Group());
    const bridgePiece=(key,test,pivot,sx,sz)=>{
      const part=model('T1','bridge_'+key,(n,c)=>c==='A1'&&test(n.slice(8)));
      part.position.set(27,0,-pivot);
      const carrier=new THREE.Group();carrier.add(part);
      return put(g,carrier,x,.205,z0,[sx,.408,sz],Math.PI);
    };
    const slider=n=>/^(bridge_cab_|outer_bellows_|docking_seal)/.test(n);
    const fixed=bridgePiece('gate',n=>!slider(n)&&!/^bridge_(bogie|tunnel)_|^sign_/.test(n),8.85,.415,.314);
    const tunnel=bridgePiece('tunnel',n=>n.startsWith('bridge_tunnel_'),14.087,.41,1);
    const leg=bridgePiece('bogie',n=>n.startsWith('bridge_bogie_'),15.75,.408,.408);
    const cab=bridgePiece('cab',slider,25.2375,-.382,.327);
    const seal=put(g,'PA03',x+.557,1.458,doorZ,[.268,.416,.36]);
    const board=document.createElement('canvas');board.width=192;board.height=88;
    const pen=board.getContext('2d');pen.fillStyle='#0c2036';pen.fillRect(0,0,192,88);
    pen.fillStyle='#ffdc89';pen.font='bold 72px Arial';pen.textAlign='center';pen.fillText('G'+(i+1),96,70);
    const signMap=new THREE.CanvasTexture(board);signMap.colorSpace=THREE.SRGBColorSpace;
    const plate=new THREE.Mesh(new THREE.PlaneGeometry(1.38,.61),new THREE.MeshBasicMaterial({map:signMap,toneMapped:false}));
    plate.position.set(x,3.14,z0-1.27);plate.rotation.y=Math.PI;g.add(plate);
    // Habillage du poste : cônes, zone de sécurité rouge autour des engins, numéro peint au sol
    [-1, 1].forEach(sd => [0, 1].forEach(k => { const c = cyl(0.02, 0.13, 0.36, CONE_MAT, gp.x + sd * (3.3 + k * 1.4), 0.38, GC.standZ + 1.0 - k * 2.2, 10); c.castShadow = true; }));
    { const rx = gp.x + 2.6, rz = doorZ - 0.1, w = 1.6, d = 3.6;
      [[w, 0.1, rx, rz - d / 2], [w, 0.1, rx, rz + d / 2]].forEach(([a, b, px, pz]) => box(a, 0.012, b, RED_PAINT, px, 0.208, pz));
      [[rx - w / 2, rz], [rx + w / 2, rz]].forEach(([px, pz]) => box(0.1, 0.012, d, RED_PAINT, px, 0.208, pz)); }
    { const dc = document.createElement('canvas'); dc.width = 128; dc.height = 64; const x2 = dc.getContext('2d');
      x2.fillStyle = '#f2c21b'; x2.fillRect(0, 0, 128, 64); x2.fillStyle = '#1b1f27'; x2.font = '900 44px Nunito, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText('G' + (i + 1), 64, 34);
      const tx = new THREE.CanvasTexture(dc); tx.colorSpace = THREE.SRGBColorSpace;
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.7 })); dec.rotation.x = -Math.PI / 2; dec.position.set(gp.x - 3.5, 0.209, doorZ + 1.4); add(dec); }
    W.bridges.push({x,z0,doorZ,ext:0,tunnel,cab,leg,fixed,seal});
    // Ready equipment sits inside marked service bays, clear of the pushback lane.
    place(['VE07','VE08','VE07','VE11','VE07'][i],gp.x+2.60,doorZ-.1,.334,Math.PI/2);
    place(['VE10','VE12','VE08','VE12','VE12'][i],gp.x+3.72,-15.52,.32,i%2?Math.PI:0);
    place(['VE03','VE04','VE05'][i%3],gp.x+1.69,doorZ+.62,.39,Math.PI/2);
    place(i%2?'VE09':'VE01',gp.x+4.4,-9.22,.317,Math.PI/2);
    // Service crews, reflective safety bands and stacked luggage.
    const crew=add(new THREE.Group());crew.position.set(gp.x,.21,doorZ);
    for(const [x,z,r] of [[3.32,-1.34,.4],[1.56,.84,-.81],[3.1,-4.86,2.2]]){
      const orange=x<2?CONE_MAT:yellow;
      for(const side of [-1,1]){
        box(.076,.31,.095,rubber,x+side*.059,.17,z+side*.04,crew,true);
        box(.087,.073,.135,rubber,x+side*.059,.04,z+side*.04+.02,crew);
        cyl(.042,.036,.264,orange,x+side*.147,.44,z+side*.055,7,crew).rotation.z=side*.31;
      }
      cyl(.146,.125,.337,orange,x,.46,z,9,crew).castShadow=true;
      for(const h of [.386,.51]) cyl(.149,.149,.032,bridgeMat,x,h,z,9,crew);
      cyl(.108,.096,.186,smat(0xa15d36),x,.722,z,9,crew);
      cyl(.094,.117,.086,rubber,x,.809,z,10,crew);
      box(.156,.032,.17,rubber,x+Math.sin(r)*.079,.8,z+Math.cos(r)*.079,crew).rotation.y=r;
    }

    bakeColors(crew);

    for(let k=0;k<8;k++) box(1.66,.008,.075,RED_PAINT,gp.x+2.6,.216,doorZ-1.42+k*.38).rotation.y=.36;
    for(const side of [-1,1]){
      box(.059,.01,8.5,white,gp.x+side*5.31,.209,-11.43);
      for(let k=0;k<2;k++){
        const px=gp.x+side*(3.3+k*1.4), pz=GC.standZ+1-k*2.2;
        box(.29,.035,.29,rubber,px,.221,pz);
        cyl(.059,.079,.065,white,px,.405,pz,10);
      }
    }
    const tx=gp.x+4.4;
    cyl(.035,.058,3.8,steel,tx,2.1,-7,8);
    box(.65,.12,.19,glassDark,tx,4,-7);
    for(const side of [-1,1]) box(.23,.11,.08,beacon,tx+.17*side,3.99,-7.11);

  });
  W.layoutBridge = b => {
    const tip = b.doorZ-.34+(1-b.ext)*.95;
    const start=b.z0-1.64, end=tip+1.62;
    b.tunnel.position.z=start;
    b.tunnel.scale.z=Math.max(.025,(start-end+.05)/6.24);
    b.cab.position.z=tip;
    b.seal.position.z=tip+.34; b.seal.position.x=b.x+.4+.157*b.ext;
    b.leg.position.z=start+.99-Math.max(.28,(start-end)*.53);
  };
  W.bridges.forEach(W.layoutBridge);
  // Véhicules de piste animés
  [['VE02',-26,1],['VE08',3,-1],['VE02',16,1]].forEach(([code,x,dir],i)=>{
    const g=add(new THREE.Group());g.position.set(x,.22,-17.4+(i%2?.62:0));
    put(g,code,0,0,0,.285,Math.PI);
    W.movers.push({g,dir,speed:rand(2.2,3.2),min:i===2?0:-34,max:i===0?-1:23});
  });

  // ---------------------------------------------------------------- routes, dépose-minute
  box(76, 0.06, 3.2, roadMat, 2, 0.18, 15.0);
  box(3.0, 0.06, 16.5, roadMat, 17.5, 0.18, 7.25);
  box(30, 0.06, 2.6, roadMat, 0, 0.18, 11.4);
  ribbon([[-16.8, 15], [-15.2, 13.1], [-13.4, 11.4]], 2.4, 0.19, taxiMat);
  ribbon([[13.4, 11.4], [15.2, 13.1], [16.8, 15]], 2.4, 0.19, taxiMat);
  ribbon([[39.5, 15], [42.5, 12.6], [44, 7], [44.2, -2]], 3.0, 0.19, taxiMat);
  ribbon([[-35.5, 15], [-39, 12.4], [-40.5, 6], [-40.6, -2]], 3.0, 0.19, taxiMat);
  for (let x = -32; x <= 37; x += 2.6) box(1.2, 0.07, 0.14, white, x, 0.19, 15.0);
  box(26, 0.12, 2.8, concreteMat, 0, 0.21, 9.8);
  W.lampMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3, emissive: 0xffd28a, emissiveIntensity: 0 });
  W.lampHeads = [];
  for (let x = -34; x <= 38; x += 8) { cyl(0.04, 0.05, 1.8, mat(0x64748b), x, 1.1, 16.9, 6); box(0.5, 0.06, 0.12, W.lampMat, x, 2.0, 16.75); W.lampHeads.push(V3(x, 1.95, 16.6)); }

  // ---------------------------------------------------------------- parkings (pleins)
  W.parkingSlots = [];
  const lot = (cx, cz, cols, rows) => {
    const lw = cols * 1.45 + 1.4, ld = rows * 2.5 + 1.6;
    box(lw + 0.4, 0.12, ld + 0.4, mat(0xcbd5e1, 0.8), cx, 0.15, cz);
    box(lw, 0.07, ld, mat(0x39414e, 0.9), cx, 0.18, cz);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const sx = cx - ((cols - 1) * 1.45) / 2 + c * 1.45, sz = cz - ((rows - 1) * 2.5) / 2 + r * 2.5;
      box(0.07, 0.08, 1.8, white, sx - 0.65, 0.19, sz);
      W.parkingSlots.push({ pos: V3(sx, 0.22, sz), car: null });
    }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const x = cx + a * lw / 2, z = cz + b * ld / 2; cyl(0.04, 0.05, 2, mat(0x64748b), x, 1.2, z, 6); box(0.15, 0.08, 0.5, W.lampMat, x, 2.2, z); W.lampHeads.push(V3(x, 2.15, z)); });
  };
  lot(24.5, 4.5, 6, 3); lot(24.5, 11.8, 6, 2);

  // ---------------------------------------------------------------- terminal sculpté (cutaway)
  const G = CONFIG.grid;
  W.terminal = add(new THREE.Group());
  const fw = G.cols * G.cell, fd = G.rows * G.cell, fcx = G.origin.x + fw / 2, fcz = G.origin.z + fd / 2;
  box(fw + 0.6, 0.2, fd + 0.6, mat(0xf8fafc, 0.65), fcx, 0.18, fcz, W.terminal);
  W.tiles = [];
  const tileGeo = new THREE.PlaneGeometry(G.cell * 0.96, G.cell * 0.96);
  const tileMats = { a: mat(0xf5efe6, 0.6), b: mat(0xe9e1d4, 0.6), gate: mat(0xfde68a, 0.6), entrance: mat(0xbae6fd, 0.6) };
  W.tileMats = tileMats;
  for (let x = 0; x < G.cols; x++) { W.tiles[x] = []; for (let z = 0; z < G.rows; z++) {
    const t = new THREE.Mesh(tileGeo, (x + z) % 2 ? tileMats.a : tileMats.b); t.rotation.x = -Math.PI / 2;
    t.position.set(G.origin.x + (x + 0.5) * G.cell, 0.285, G.origin.z + (z + 0.5) * G.cell); t.receiveShadow = true;
    W.terminal.add(t); W.tiles[x][z] = t;
  } }
  W.gridHelper = add(new THREE.Group(), W.terminal); W.gridHelper.visible = false;
  const ringGeo = new THREE.RingGeometry(G.cell * 0.42, G.cell * 0.47, 4), ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  for (let x = 0; x < G.cols; x++) for (let z = 0; z < G.rows; z++) {
    const r = new THREE.Mesh(ringGeo, ringMat); r.rotation.x = -Math.PI / 2; r.rotation.z = Math.PI / 4;
    r.position.set(G.origin.x + (x + 0.5) * G.cell, 0.3, G.origin.z + (z + 0.5) * G.cell); W.gridHelper.add(r);
  }
  // Façades vitrées chaudes + meneaux
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.58, emissive: 0xffb15c, emissiveIntensity: 0.65, envMapIntensity: 1.4 });
  const frame = mat(0x465269, 0.32, 0.43);
  // The cutaway removes the complete envelope in one operation.
  W.glassMat = glass;
  { // Écrans des départs suspendus côté piste (au-dessus des têtes, hors grille de construction)
    const bc = document.createElement('canvas'); bc.width = 512; bc.height = 140; const x = bc.getContext('2d');
    x.fillStyle = '#0d1b33'; x.fillRect(0, 0, 512, 140); x.fillStyle = '#f2c21b'; x.font = '800 22px Nunito, sans-serif'; x.fillText('✈ DEPARTURES', 14, 28);
    const rows = [['PA 382', 'PARIS', '17:40', 'BOARDING'], ['SH 384', 'NICE', '17:55', 'ON TIME'], ['IH 386', 'LONDON', '18:10', 'ON TIME'], ['PE 390', 'ROME', '18:25', 'DELAYED']];
    x.font = '700 18px monospace'; rows.forEach((r, k) => { x.fillStyle = k === 3 ? '#fb923c' : '#e8eef7'; r.forEach((t, j) => x.fillText(t, 14 + [0, 110, 260, 340][j], 58 + k * 22)); });
    const tx = new THREE.CanvasTexture(bc); tx.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshStandardMaterial({ color: 0x0d1b33, map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.9, roughness: 0.4 });
    [-8, 0, 8].forEach(dx => { const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.66, 0.06), [mat(0x1f2937, 0.5), mat(0x1f2937, 0.5), mat(0x1f2937, 0.5), mat(0x1f2937, 0.5), bm, mat(0x1f2937, 0.5)]);
      b.position.set(fcx + dx, 2.3, G.origin.z + 0.32); W.terminal.add(b);
      [-0.9, 0.9].forEach(o => box(0.03, 0.4, 0.03, frame, fcx + dx + o, 2.78, G.origin.z + 0.32, W.terminal)); });
  }

  // ---------------------------------------------------------------- pièces de l'extension est : toilettes, salle de sûreté, local d'entretien
  const RX = G.origin.x + 16 * G.cell, RZ = G.origin.z, C = G.cell, FY = CONFIG.floorY;
  const zAt = r => RZ + r * C;   // limites de rangées
  tileMats.wc = mat(0xcff3f6, 0.45); tileMats.closet = mat(0xd6d3cc, 0.7); tileMats.sec = mat(0xc7d2fe, 0.6);
  for (let x = 16; x < 18; x++) for (let z = 0; z < 9; z++) W.tiles[x][z].material = z < 4 ? tileMats.wc : z < 6 ? tileMats.sec : tileMats.closet;
  const wallM = mat(0xf3eee4, 0.75), bandWC = mat(0x22d3ee, 0.5), bandSec = mat(0x1e3a8a, 0.5), bandCl = mat(0xeab308, 0.5);
  const wallX = (x, z0, z1, band) => { box(0.16, 2.3, z1 - z0, wallM, x, FY + 1.15, (z0 + z1) / 2, W.terminal, true); box(0.18, 0.16, z1 - z0, band, x, FY + 1.75, (z0 + z1) / 2, W.terminal); };
  const doorGap = r => [zAt(r) + 0.12, zAt(r + 1) - 0.12];
  const [t0, t1] = doorGap(1), [s0, s1] = doorGap(4), [c0, c1] = doorGap(7);
  wallX(RX, zAt(0), t0, bandWC); wallX(RX, t1, zAt(4), bandWC);
  wallX(RX, zAt(4), s0, bandSec); wallX(RX, s1, zAt(6), bandSec);
  wallX(RX, zAt(6), c0, bandCl); wallX(RX, c1, zAt(9), bandCl);
  [4, 6].forEach(r => box(2 * C, 2.3, 0.16, wallM, RX + C, FY + 1.15, zAt(r), W.terminal, true));
  [[t0, t1], [s0, s1], [c0, c1]].forEach(([a, b]) => box(0.2, 0.2, b - a + 0.1, wallM, RX, FY + 2.2, (a + b) / 2, W.terminal));
  // Toilettes : 4 cabines contre la façade est + lavabos
  W.toiletSpots = []; const stallX = RX + 2 * C - 0.75, stallZ = [-3.85, -2.4, -0.95, 0.5];
  const pastel = [0x67e8f9, 0xf9a8d4, 0xa5b4fc, 0x86efac];
  stallZ.forEach((z, i) => {
    W.toiletSpots.push(V3(stallX - 0.15, FY, z));
    cyl(0.18, 0.15, 0.4, mat(0xffffff, 0.3), stallX + 0.45, FY + 0.2, z, 14, W.terminal);
    box(0.12, 0.5, 0.34, mat(0xffffff, 0.3), stallX + 0.68, FY + 0.45, z, W.terminal);
    box(1.5, 1.75, 0.07, mat(pastel[i], 0.55), stallX, FY + 0.95, z - 0.72, W.terminal, true);
  });
  box(1.5, 1.75, 0.07, mat(pastel[0], 0.55), stallX, FY + 0.95, stallZ[3] + 0.72, W.terminal, true);
  [RX + 0.45, RX + 1.1].forEach(x => { box(0.5, 0.8, 0.38, mat(0xffffff, 0.35), x, FY + 0.4, zAt(4) - 0.3, W.terminal, true); box(0.45, 0.45, 0.03, mat(0xbae6fd, 0.1, 0.6), x, FY + 1.45, zAt(4) - 0.1, W.terminal); });
  // Salle de sûreté : casiers, écrans de vidéosurveillance, banc
  W.secSpots = [V3(RX + 0.8, FY, zAt(4) + 0.7), V3(RX + 1.6, FY, zAt(4) + 1.1), V3(RX + 0.9, FY, zAt(5) + 0.9), V3(RX + 2.0, FY, zAt(5) + 0.5)];
  for (let k = 0; k < 4; k++) box(0.42, 1.8, 0.5, mat(k % 2 ? 0x3b82f6 : 0x1e40af, 0.5), RX + 0.4 + k * 0.48, FY + 0.9, zAt(6) - 0.35, W.terminal, true);
  box(0.5, 0.75, 1.5, mat(0x334155, 0.6), RX + 2 * C - 0.35, FY + 0.38, zAt(5), W.terminal, true);
  [-0.4, 0.4].forEach(dz => box(0.06, 0.4, 0.6, new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.8 }), RX + 2 * C - 0.62, FY + 1.05, zAt(5) + dz, W.terminal));
  // Local d'entretien : étagères, seau et chariot
  W.closetSpots = [V3(RX + 0.7, FY, zAt(6) + 0.8), V3(RX + 1.8, FY, zAt(6) + 1.3), V3(RX + 0.9, FY, zAt(8) + 0.6), V3(RX + 1.9, FY, zAt(8) + 0.9), V3(RX + 1.4, FY, zAt(7) + 0.8)];
  box(0.5, 1.9, 2.2, mat(0xd6c7a1, 0.7), RX + 2 * C - 0.35, FY + 0.95, zAt(7.5), W.terminal, true);
  for (let k = 0; k < 4; k++) box(0.45, 0.25, 0.3, mat(pick([0x60a5fa, 0xf87171, 0x34d399, 0xfacc15]), 0.6), RX + 2 * C - 0.4, FY + 0.35 + k * 0.45, zAt(7) + (k % 2) * 1.2, W.terminal);
  cyl(0.25, 0.2, 0.35, mat(0xfacc15, 0.5), RX + 0.5, FY + 0.18, zAt(6) + 0.45, 12, W.terminal);
  box(0.7, 0.6, 0.45, mat(0x64748b, 0.5), RX + 0.6, FY + 0.35, zAt(9) - 0.4, W.terminal, true);
  [['🚻', '#22d3ee', t0, t1], ['🛡️', '#1e3a8a', s0, s1], ['🧹', '#eab308', c0, c1]].forEach(([e, c, a, b]) => { const sg = makeLabelSprite(e, c, '#ffffff', 1.1); sg.position.set(RX - 0.1, FY + 2.75, (a + b) / 2); W.terminal.add(sg); });

  // The footprint keeps v1 placement cells, entrances and all passenger routes.
  // Buildable furniture replaces the static lobby; the upper lounge is furnished.
  W.roof=add(new THREE.Group(),W.terminal); W.roof.position.set(fcx,2.9,fcz);
  const roofA=mat(0xc3cfdd,.38,.28);
  // Build two opposed concourses at the library's aspect ratio. The seam
  // spans the remaining depth of the fixed save grid. Preserve the clearance
  // of the playable ground floor below the two mezzanines.
  const unit=(fw+.56)/78, half=(fd+.33)/2, spine=half-18*unit;
  const level=2.89, upperY=level-2.9-4.5*unit;
  const skin=(n,c)=>['03','04','05','planters'].includes(c)||
    (c==='01'&&/^(level_01_|hall_|stairwell_)/.test(n))||
    c==='N1';
  const front=model('T1','hall',skin);
  const rear=model('T1','cityHall',(n,c)=>c!=='N1'&&skin(n,c));
  const lower=model('T1','ground',(n,c)=>c==='02'&&!n.includes('landside_'));
  for(const end of [-1,1]){
    const z=end*(half-9*unit), rot=end<0?Math.PI:0;
    put(W.roof,end<0?front:rear,0,upperY,z,unit,rot);
    put(W.roof,end<0?lower:lower.clone(),0,-2.678,z,[unit,(level-.222)/4.5,unit],rot);
  }
  // Daylight strip between barrel vaults. Both end caps land on the side walls.
  const span=spine*2+.06, zinc=mat(0x788898,.35,.54);
  box(fw+.54,.11,span,roofA,0,-.045,0,W.roof,true);
  box(fw+.6,.14,span,zinc,0,upperY+9.32*unit,0,W.roof,true);
  box(42*unit,.145,span,zinc,0,upperY+10.61*unit,0,W.roof,true);
  for(const end of [-1,1]) box(.15,level-.22+4.8*unit,span,roofA,end*39*unit,(level+.22+4.8*unit)/2-2.9,0,W.roof,true);

  // Skylight and balcony lighting are attached to the same retractable assembly.
  // Recessed strips just behind the two courses of windows.
  const strip=mat(0xffe2ae,.4,.05,{emissive:0xffae54,emissiveIntensity:2.9});
  for(const end of [-1,1]){
    for(let i=-5;i<=5;i++){
      box(unit*4.86,.044,.065,strip,6*unit*i,-.37,end*(half-.32),W.roof);
      box(unit*4.86,.05,.082,strip,6*unit*i,1.45,end*(half-1.23),W.roof);
    }
  }
  const fascia=makeBigSign('TERMINAL  1',4.2);fascia.position.set(0,1.91,-6.59);W.roof.add(fascia);
  // Passenger information, room signs and street-side facilities.
  put(W.terminal,'SI07',RX-.14,2.18,zAt(1)+.77,.82,-Math.PI/2);
  put(W.roof,'SI05',-11.61,-.68,6.45,.7,Math.PI);
  put(W.roof,'SI06',-5.4,-.68,6.45,.78,Math.PI);
  put(W.roof,'SI03',-11.16,-.74,-6.715,.69);
  put(W.roof,'SI04',8.21,-.74,-6.715,.69);
  place('MO08',-7.3,10.26,.78);place('MO07',-5.22,10.44,.78,-.31);
  place('SI08',4.6,10.22,.84);place('SI12',-3.75,10.22,.84);
  for(const x of [-10.93,9.28])place('SI09',x,10.26,.87);
  for(const x of [-8.45,7.36])place('MO03',x,11.38,.84);
  for(const x of [-9.67,8.59])place('MO04',x,11.39,.64);
  for(const x of [-2.64,2.64])place('MO09',x,11.73,.85);
  // Landside canopy can be seen with the roof on or off.
  W.awning=box(22,.14,2.38,roofA,0,2.6,11.23,null,true);
  [-10, -5, 0, 5, 10].forEach(x => cyl(0.07, 0.07, 2.4, frame, x, 1.4, 12.3, 8));

  // West pier to G1 / G2. Keep the transfer route at the original door cells.
  const px=-23.06;
  box(20.8,.13,1.96,mat(0xe4e7e5,.62),px,.215,-4.73);
  for(let i=0;i<7;i++){
    const x=px+(i-3)*2.97;
    place(i===3?'FA05':'FA02',x,-5.58,[i===3?.99:.495,.526,.42],Math.PI,.264);
    place('FA03',x,-3.86,[.495,.526,.42],0,.264);
    place(i===2||i===5?'TO03':'TO01',x,-4.72,[.495,.47,.334],0,2.58);
  }
  place('FA01',-33.44,-4.72,[.312,.53,.45],-Math.PI/2,.244);
  place('FA05',16.32,-4.69,[.53,.56,.45],Math.PI,.245);
  place('TO01',16.32,-4.11,[.269,.48,.244],0,2.64);
  // ---------------------------------------------------------------- portes d'accès (cadre, 2 vantaux vitrés, applique, seuil) ; +Z local = extérieur
  W.winMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const doorGlass = mat(0x1e3a5f, 0.15, 0.4), doorFrame = mat(0x334155, 0.5, 0.3), doorStep = mat(0xcbd5e1, 0.8);
  const door = (parent, x, y0, z, rotY, w = 1.0, h = 1.75, frameCol = null) => {
    const g = new THREE.Group(); g.position.set(x, y0, z); g.rotation.y = rotY; (parent || scene).add(g);
    const fm = frameCol ? mat(frameCol, 0.5, 0.2) : doorFrame;
    box(0.09, h, 0.12, fm, -w / 2 - 0.045, h / 2, 0, g); box(0.09, h, 0.12, fm, w / 2 + 0.045, h / 2, 0, g); box(w + 0.18, 0.1, 0.12, fm, 0, h + 0.05, 0, g);
    [-1, 1].forEach(sd => { box(w / 2 - 0.03, h - 0.04, 0.04, doorGlass, sd * w / 4, h / 2, 0.02, g); box(0.03, 0.22, 0.05, mat(0xe2e8f0, 0.3, 0.8), sd * 0.07, h * 0.52, 0.06, g); });
    box(w + 0.5, 0.05, 0.45, doorStep, 0, 0.025, 0.26, g);
    box(0.28, 0.09, 0.09, W.winMat, 0, h + 0.2, 0.06, g);   // applique (s'allume la nuit)
    return g;
  };
  W.door = door;

  // ---------------------------------------------------------------- bureau des contrats (à l'ouest), relié au terminal par un couloir vitré
  W.office = add(new THREE.Group()); W.office.position.set(-20.2, 0.2, 8.7); W.office.name = 'office';
  const O = W.office, offW = 6.4, offD = 5.2;
  box(offW + 0.6, 0.2, offD + 0.6, mat(0xf1ece2, 0.7), 0, 0.0, 0, O);
  box(offW, 1.9, offD, glass, 0, 1.05, 0, O);                                                  // rez-de-chaussée vitré
  for (let x = -offW / 2; x <= offW / 2 + 0.01; x += 1.6) box(0.1, 1.9, offD + 0.04, frame, x, 1.05, 0, O, true);
  // Étage + toit : groupe amovible (se soulève comme le toit du terminal pour voir le manager)
  const OT = W.officeTop = new THREE.Group(); O.add(OT);
  box(offW + 0.2, 0.2, offD + 0.2, mat(0xe2e8f0, 0.5), 0, 2.1, 0, OT, true);
  box(offW, 1.7, offD, mat(0xf8fafc, 0.55), 0, 3.05, 0, OT, true);                               // étage
  [-1, 1].forEach(s2 => box(offW - 0.6, 0.5, 0.05, W.winMat, 0, 3.1, s2 * (offD / 2 + 0.01), OT)); [-1, 1].forEach(s2 => box(0.05, 0.5, offD - 0.6, W.winMat, s2 * (offW / 2 + 0.01), 3.1, 0, OT));
  box(offW + 0.3, 0.18, offD + 0.3, mat(0x64748b, 0.5), 0, 3.95, 0, OT, true);
  box(1.2, 0.5, 1.0, mat(0xcbd5e1, 0.5), 1.6, 4.25, -1.0, OT, true); cyl(0.04, 0.04, 1.6, mat(0x94a3b8, 0.4, 0.5), -2.2, 4.8, -1.6, 6, OT);
  W.managerSpot = V3(-20.2 - 0.7, 0, 8.7 - 1.75);   // derrière le 2e bureau
  box(0.55, 0.45, 0.55, mat(0x1e293b, 0.5), -0.7, 0.35, -1.85, O);   // fauteuil du manager
  for (let i = 0; i < 4; i++) { box(1.0, 0.7, 0.6, mat(0xffffff, 0.5), -2.2 + i * 1.5, 0.5, -1.2, O); box(0.5, 0.35, 0.05, mat(0x1e293b, 0.3), -2.2 + i * 1.5, 1.05, -1.3, O); }
  box(2.2, 0.75, 0.7, mat(0x0ea5e9, 0.5), 0, 0.5, 1.0, O);   // table de négociation
  door(O, 1.6, 0.1, offD / 2 + 0.03, 0, 1.3, 1.75, 0x1e293b);   // entrée principale
  { // enseigne
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = '#1e293b'; x.beginPath(); x.roundRect(4, 4, 504, 88, 40); x.fill(); x.fillStyle = '#fbbf24'; x.font = '900 46px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏢 BUSINESS OFFICE', 256, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false })); sp.scale.set(5.2, 0.98, 1); sp.position.set(0, 4.9, 0); OT.add(sp);
  }
  // Drapeaux des compagnies devant l'entrée
  CONFIG.airlines.forEach((a, i) => { const fx = -2.4 + i * 1.2; cyl(0.03, 0.03, 2.2, mat(0xe2e8f0, 0.4, 0.5), fx, 1.1, offD / 2 + 0.9, 6, O); box(0.55, 0.35, 0.03, mat(a.Color, 0.5), fx + 0.3, 2.0, offD / 2 + 0.9, O); });
  // Couloir vitré vers le hall (côté ouest du terminal)
  const cx0 = -20.2 + offW / 2, cx1 = G.origin.x - 0.1, cL = cx1 - cx0, ccx = (cx0 + cx1) / 2;
  const corZ = 8.3;
  box(cL, 0.14, 1.8, mat(0xf5efe6, 0.6), ccx, 0.24, corZ);
  box(cL, 2.2, 1.8, glass, ccx, 1.35, corZ);
  box(cL + 0.2, 0.2, 2.2, roofA, ccx, 2.55, corZ, null, true);
  for (let x = cx0; x <= cx1 + 0.01; x += 1.4) box(0.08, 2.2, 1.82, frame, x, 1.35, corZ, null, true);

  // ---------------------------------------------------------------- tour de contrôle
  const tower = add(new THREE.Group()); tower.position.set(20.6, 0.2, -3.0);
  const towerUnit=.64, deck=10.19*towerUnit+.08, cabH=12.94*towerUnit-deck;
  put(tower,model('AT04','body',n=>!n.includes('_radar_')&&!n.includes('_cab_roof')&&!n.includes('_panoramic_windows')),0,0,0,towerUnit);
  // Vigie agrandie : plancher, pupitres, contrôleurs (visible en ouvrant le toit)
  cyl(2.62, 2.62, 0.14, mat(0xe2e8f0, 0.6), 0, deck-.07, 0, 8, tower);
  for (let k = 0; k < 4; k++) {   // pupitres en couronne, écrans tournés vers l'intérieur
    const a = k * Math.PI / 2 + Math.PI / 4, c = new THREE.Group(); c.position.set(Math.sin(a) * 1.75, deck, Math.cos(a) * 1.75); c.rotation.y = a + Math.PI; tower.add(c);
    box(1.5, 0.7, 0.55, mat(0x334155, 0.5), 0, 0.35, 0, c, true);
    box(1.4, 0.06, 0.6, mat(0x1e293b, 0.4), 0, 0.72, 0.05, c);
    [-0.4, 0.4].forEach(x => box(0.55, 0.36, 0.04, new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: k % 2 ? 0x22c55e : 0x38bdf8, emissiveIntensity: 0.9 }), x, 0.98, -0.18, c));
  }
  box(0.9, 0.06, 0.9, new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x22c55e, emissiveIntensity: 0.7 }), 0, deck+.71, 0, tower);   // écran radar central
  cyl(0.08, 0.08, 0.7, mat(0x64748b, 0.5), 0, 10.85, 0, 6, tower);
  // Postes des contrôleurs (staff « Air Traffic Controller ») — coordonnées monde
  W.towerSeats = [[0.95, 0.6, Math.PI * 0.25], [-0.2, -1.0, Math.PI], [0.2, 1.05, 0]].map(([x, z, r]) => ({ x: 20.6 + x, y: 0.2 + deck, z: -3.0 + z, r, who: null }));
  // Hall d'entrée au pied de la tour + porte + mini-ascenseur vitré jusqu'à la vigie
  box(1.8, 2.3, 1.8, mat(0xf1f5f9, 0.55), -1.95, 1.15, 0, tower, true);
  box(2.0, 0.14, 2.0, mat(0xf97316, 0.5), -1.95, 2.37, 0, tower, true);
  door(tower, -2.87, 0.02, 0, -Math.PI / 2, 0.95, 1.75, 0xf97316);
  const liftGlass = new THREE.MeshStandardMaterial({ color: 0xbfdbfe, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false });
  box(0.74, deck-2.38, 0.74, liftGlass, -1.38, (deck+2.38)/2, 0, tower);
  [[-1.75, -0.37], [-1.75, 0.37], [-1.01, -0.37], [-1.01, 0.37]].forEach(([x, z]) => box(0.05, deck-2.38, 0.05, mat(0xf8fafc, 0.4, 0.4), x, (deck+2.38)/2, z, tower));
  const lift = new THREE.Group(); lift.position.set(-1.38, 0.05, 0); tower.add(lift);
  box(0.62, 0.06, 0.62, mat(0x475569, 0.5), 0, 0, 0, lift); box(0.62, 0.06, 0.62, mat(0x475569, 0.5), 0, 1.5, 0, lift);
  box(0.6, 0.04, 0.02, mat(0xfacc15, 0.4), 0, 0.75, 0.3, lift);
  W.lift = { g: lift, y: 0.05, target: 0.05, top: deck, bottom: 0.05, rider: null, queue: [] };

  // Vitrage de la vigie : tube ouvert, transparence pilotée par l'ouverture du toit
  const cabGlass = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.08, metalness: 0.6, emissive: 0x1b4770, emissiveIntensity: 0.5, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(3.04, 2.76, cabH, 8, 1, true), cabGlass); cab.position.y = deck+cabH/2; tower.add(cab);
  W.cabMat = cabGlass;
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; box(0.08, cabH, 0.08, mat(0xf8fafc, 0.5), Math.sin(a) * 2.9, deck+cabH/2, Math.cos(a) * 2.9, tower); }
  // Toit amovible (clic sur la tour)
  const TT = W.towerTop = new THREE.Group(); tower.add(TT);
  put(TT,model('AT04','crown',n=>n.includes('_cab_roof')||n.includes('_radar_')),0,0,0,towerUnit);
  W.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff0000, emissiveIntensity: 2 }));
  W.beacon.position.set(0,17.44*towerUnit,0);TT.add(W.beacon);
  W.radar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.16), mat(0xffffff, 0.4)); W.radar.position.y = 14.8*towerUnit; TT.add(W.radar);
  W.tower = tower; tower.name = 'tower';
  const tSign=makeBigSign('CONTROL TOWER',5.5);tSign.position.set(0,17.95,0);TT.add(tSign);

  // ---------------------------------------------------------------- hangars voûtés
  const hangar = (x, z) => {
    const g = add(new THREE.Group()); g.position.set(x, 0.2, z);
    box(5.4, 2.0, 6, mat(0xdfe4ea, 0.6), 0, 1.0, 0, g, true);
    const arch = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 6.1, 24, 1, false, -Math.PI / 2, Math.PI), mat(0xe9edf1, 0.4, 0.35)));
    arch.rotation.x = -Math.PI / 2; arch.scale.z = 0.55; arch.position.y = 2.0; g.add(arch);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(2.7, 24, 0, Math.PI), mat(0xd6dce3, 0.6)); cap.scale.y = 0.55; cap.position.set(0, 2.0, -3.06); cap.rotation.y = Math.PI; g.add(cap);
    box(4.4, 1.9, 0.06, mat(0x475569, 0.5), 0, 0.97, -3.03, g);
    for (let i = -2; i <= 2; i++) box(0.04, 1.9, 0.07, mat(0x94a3b8, 0.5), i * 0.88, 0.97, -3.05, g);
    door(g, 1.6, 0.0, 3.02, 0, 0.8, 1.6);   // porte du personnel (arrière)
    box(4.2, 0.22, 0.05, W.winMat, 0, 1.75, -3.1, g); box(0.05, 0.3, 4.6, W.winMat, 2.72, 1.6, 0, g); box(0.05, 0.3, 4.6, W.winMat, -2.72, 1.6, 0, g);
  };
  hangar(25.6, -3.5); hangar(31.8, -3.5);

  // ---------------------------------------------------------------- dépôts carburant
  const tank=(x,z,r=.95,h=1.9)=>place('UT03',x,z,[r*.74,h/2.5,r*.74]);
  const bund = (x0, x1, z0, z1) => { box(x1 - x0, 0.3, 0.15, mat(0xcbd5e1, 0.8), (x0 + x1) / 2, 0.3, z0); box(x1 - x0, 0.3, 0.15, mat(0xcbd5e1, 0.8), (x0 + x1) / 2, 0.3, z1); box(0.15, 0.3, z1 - z0, mat(0xcbd5e1, 0.8), x0, 0.3, (z0 + z1) / 2); box(0.15, 0.3, z1 - z0, mat(0xcbd5e1, 0.8), x1, 0.3, (z0 + z1) / 2); };
  [[31, -12], [33.6, -12], [31, -9.4], [33.6, -9.4], [36.2, -10.7]].forEach(([x, z]) => tank(x, z));
  bund(29.4, 37.6, -13.5, -7.9);
  [[-24, 21], [-21, 21], [-18, 21], [-22.5, 24.2], [-19.5, 24.2]].forEach(([x, z]) => tank(x, z, 1.15, 1.6));
  bund(-25.8, -16.2, 19.3, 26);
  ribbon([[-15, 17], [-15, 22], [-17, 27], [-25, 27.4]], 2.0, 0.19, taxiMat);
  box(2.2, 1.0, 1.6, mat(0xf8fafc, 0.6), -14.2, 0.7, 23.5, null, true); door(null, -14.2, 0.2, 24.32, 0, 0.6, 0.85);
  const fuelSign = makeLabelSprite('⛽', '#fff', '#ef4444', 1.4); fuelSign.position.set(33.6, 3.6, -10.7); add(fuelSign);

  // ---------------------------------------------------------------- équipes au sol : points de base (UE5 : TargetPoints)
  W.ground = { LANE: -18.85, bagDock: V3(-35.6, 0.25, -9), fuelDepot: V3(28.2, 0.25, -15.6), hangar: V3(26.4, 0.25, -7.6), rampHut: V3(22.6, 0.25, -7.6), booth: V3(20.25, 0.25, 9.25) };
  // Entrepôt bagages (ouest de l'aire de trafic, porte directe sur le tarmac) + dépose-bagages + tapis couvert
  {
    const g = add(new THREE.Group()); g.position.set(-40, 0.2, -9); g.name = 'bagWarehouse'; W.warehouse = g;
    box(6.4, 0.2, 6.4, mat(0xe2e8f0, 0.7), 0, 0, 0, g);
    const wallM = mat(0xf8fafc, 0.6), WH = 2.6;
    box(0.2, WH, 6, wallM, -3, 1.4, 0, g, true);                                                    // ouest
    box(6, WH, 0.2, wallM, 0, 1.4, -3, g, true); box(6, WH, 0.2, wallM, 0, 1.4, 3, g, true);          // nord / sud (ouverture du tapis au sud)
    box(0.2, WH, 1.4, wallM, 3, 1.4, -2.3, g, true); box(0.2, WH, 1.4, wallM, 3, 1.4, 2.3, g, true);  // est : grande porte vers la piste
    box(0.22, 0.6, 3.2, wallM, 3, 2.4, 0, g, true);
    for (let k = 0; k < 6; k++) box(0.24, 0.05, 3.1, mat(0xfacc15, 0.5), 3.02, 0.25 + k * 0.05 * 0 + (k % 2) * 0.02, -1.4 + k * 0.56, g);
    [-1, 1].forEach(sd => box(0.05, 0.4, 5.8, W.winMat, sd * 3.11, 2.1, 0, g));
    // intérieur : fin du tapis (carrousel), étagères, dolly
    box(1.6, 0.6, 0.9, mat(0x334155, 0.5), 1.5, 0.5, 2.2, g, true);
    for (let k = 0; k < 3; k++) box(0.5, 1.6, 2.2, mat(0x94a3b8, 0.5), -2.4, 0.8 + k * 0, -1.4 + k * 0, g, true);
    const dolly = new THREE.Group(); dolly.position.set(-0.6, 0, -0.6); g.add(dolly);
    box(1.4, 0.08, 0.9, mat(0x64748b, 0.5), 0, 0.3, 0, dolly); [-0.55, 0.55].forEach(x => [-0.38, 0.38].forEach(z => { const w = cyl(0.12, 0.12, 0.08, mat(0x111827, 0.8), x, 0.12, z, 10, dolly); w.rotation.x = Math.PI / 2; }));
    box(0.06, 0.6, 0.9, mat(0x64748b, 0.5), 0.7, 0.6, 0, dolly);
    W.dollyBags = []; const bc = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899];
    for (let k = 0; k < 6; k++) { const bg = box(0.38, 0.26, 0.28, mat(bc[k], 0.6), -0.45 + (k % 3) * 0.42, 0.48 + Math.floor(k / 3) * 0.27, (k % 2 ? 0.15 : -0.15), dolly); bg.visible = false; W.dollyBags.push(bg); }
    door(g, -1.6, 0.1, 3.12, 0, 0.9, 1.75);   // porte du personnel
    W.whWorker = { pos0: V3(-40 + 1.4, 0.2, -9 + 1.6), pos1: V3(-40 - 0.6 + 0.9, 0.2, -9 - 0.6), t: 0, n: 0 };
    // toit amovible (clic sur l'entrepôt)
    const top = W.warehouseTop = new THREE.Group(); g.add(top);
    put(top,'TO05',0,2.71,0,[1.09,.67,1.09]);
    const sg = makeBigSign('🧳 BAGGAGE WAREHOUSE', 5.4); sg.position.set(0, 3.8, 0); top.add(sg);
    // tapis roulant : mur ouest du terminal → dépose-bagages → entrepôt (en L), sous un auvent sans murs
    const y = 1.18, z0 = -3.2, xs = G.origin.x - 0.1, xc = -38.6, ze = -6.2;
    const seg = (ax, az, bx, bz) => {
      const L = Math.hypot(bx - ax, bz - az), cx = (ax + bx) / 2, czz = (az + bz) / 2, alongX = Math.abs(bx - ax) > Math.abs(bz - az);
      const w = alongX ? L : 0.8, d = alongX ? 0.8 : L;
      box(w, 0.12, d, mat(0x334155, 0.5), cx, 0.95, czz);
      box(alongX ? L : 0.1, 0.08, alongX ? 0.1 : L, mat(0x94a3b8, 0.4, 0.5), cx + (alongX ? 0 : -0.42), 1.05, czz + (alongX ? -0.42 : 0));
      box(alongX ? L : 0.1, 0.08, alongX ? 0.1 : L, mat(0x94a3b8, 0.4, 0.5), cx + (alongX ? 0 : 0.42), 1.05, czz + (alongX ? 0.42 : 0));
      box(alongX ? L + 0.6 : 1.7, 0.08, alongX ? 1.7 : L + 0.6, mat(0xe2e8f0, 0.5), cx, 2.25, czz, null, true);   // auvent
      const n = Math.max(2, Math.round(L / 2.4));
      for (let i = 0; i <= n; i++) { const t = i / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        box(0.12, 0.9, 0.12, mat(0x64748b, 0.5), px, 0.45, pz); [-0.75, 0.75].forEach(o => box(0.08, 1.3, 0.08, mat(0x94a3b8, 0.4, 0.5), px + (alongX ? 0 : o), 1.6, pz + (alongX ? o : 0))); }
    };
    seg(xs, z0, xc, z0); seg(xc, z0, xc, ze);
    const N = 22, bm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.3, 0.32), new THREE.MeshStandardMaterial({ roughness: 0.6 }), N);
    const cols = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0x0f172a, 0xec4899];
    for (let i = 0; i < N; i++) bm.setColorAt(i, new THREE.Color(cols[i % cols.length]));
    add(bm); W.conveyor = { mesh: bm, N, pts: [[xs, z0], [xc, z0], [xc, ze]], y, offset: 0, on: 0 };
    // Dépose-bagages (côté ville, entre le terminal et le Business Office) : comptoir ouvert vers le parvis
    const d = add(new THREE.Group()); d.position.set(-18.5, 0.2, -0.45); d.scale.setScalar(1.15); d.name = 'bagDrop'; W.bagDrop = d;
    box(5.6, 0.16, 3.4, mat(0xf1ece2, 0.7), 0, 0, 0, d);
    box(5.6, 2.3, 0.18, mat(0xf8fafc, 0.6), 0, 1.25, -1.6, d, true);                                 // mur arrière (vers le tapis)
    [-1, 1].forEach(sd => box(0.18, 2.3, 3.2, mat(0xf8fafc, 0.6), sd * 2.7, 1.25, 0, d, true));
    const DT = W.bagDropTop = new THREE.Group(); d.add(DT);                                           // toit amovible (clic)
    box(6.0, 0.2, 3.8, mat(0x0ea5e9, 0.5), 0, 2.5, 0, DT, true);
    put(d,'IN02',0,.08,-.14,[.502,.64,.60]);
    door(d, 0, 0.08, 1.62, 0, 1.6, 1.85, 0x0ea5e9);   // portes automatiques vers le parvis
    [-1, 1].forEach(sd => box(1.75, 2.2, 0.06, glass, sd * 1.82, 1.18, 1.6, d));
    const ds = makeBigSign('🧳 BAG DROP', 3.6); ds.position.set(0, 3.25, 0); DT.add(ds);
    W.bagAgents = [-0.8, 0.8].map((x, i) => { const a = makeStaff('staff_checkin'); a.position.set(x, 0.08, -0.85); a.scale.setScalar(0.87); d.add(a); return { m: a, ph: i * 1.7 }; });
    W.bagDropBags = [-1.6, 0, 1.6].map((x, i) => box(0.4, 0.26, 0.3, mat([0xef4444, 0x22c55e, 0xf59e0b][i], 0.6), x, 0.5, -1.25, d));
    // quai des tracteurs devant la porte est de l'entrepôt
    box(3.2, 0.06, 6.0, asphalt, -35.4, 0.22, -9);
  }
  // Caserne de pompiers : isolée de l'autre côté des pistes, reliée par une route de service
  {
    const g = add(new THREE.Group()); g.position.set(4, 0.2, -38.1); g.rotation.y = Math.PI; g.name = 'fireStation';
    box(6.4, 0.2, 5.0, mat(0xe2e8f0, 0.7), 0, 0, 0, g);
    box(6, 2.6, 4.2, mat(0xfef2f2, 0.6), 0, 1.4, 0.4, g, true);
    box(6.2, 0.22, 4.4, mat(0xb91c1c, 0.5), 0, 2.8, 0.4, g, true);
    door(g, 3.02, 0.1, 1.3, Math.PI / 2, 0.9, 1.75, 0xb91c1c); door(g, -3.02, 0.1, 1.3, -Math.PI / 2, 0.9, 1.75, 0xb91c1c);
    [-1.9, 0, 1.9].forEach(x => { box(1.6, 1.9, 0.06, mat(0xdc2626, 0.5), x, 1.05, -1.72, g); for (let k = 0; k < 5; k++) box(1.6, 0.04, 0.07, mat(0x991b1b, 0.5), x, 0.35 + k * 0.38, -1.74, g); });
    box(1.1, 5.2, 1.1, mat(0xfef2f2, 0.6), 2.6, 2.6, 2.0, g, true); box(1.2, 0.2, 1.2, mat(0xb91c1c, 0.5), 2.6, 5.3, 2.0, g);
    W.fireBeacons = [];
    [-1.9, 1.9].forEach(x => {
      const t = new THREE.Group(); t.position.set(x, 0.05, -2.75); t.rotation.y = Math.PI / 2; g.add(t);
      box(2.2, 0.8, 1.0, mat(0xdc2626, 0.45), 0, 0.55, 0, t, true); box(0.8, 0.5, 0.96, mat(0xbae6fd, 0.1, 0.6), 0.7, 1.15, 0, t);
      box(1.4, 0.12, 0.2, mat(0xe5e7eb, 0.4, 0.6), -0.4, 1.02, 0.3, t); box(1.4, 0.12, 0.2, mat(0xe5e7eb, 0.4, 0.6), -0.4, 1.02, -0.3, t);
      [-0.75, 0.75].forEach(wx => [-0.5, 0.5].forEach(wz => { const w = cyl(0.2, 0.2, 0.14, mat(0x111827, 0.8), wx, 0.2, wz, 12, t); w.rotation.x = Math.PI / 2; }));
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), NIGHT.navR); b.position.set(0.75, 1.45, 0); t.add(b); W.fireBeacons.push(b);
    });
    const sg = makeBigSign('🚒 FIRE STATION', 4.6); sg.position.set(0, 3.9, 0); g.add(sg);
    // route de service : longe la piste d'arrivée puis descend vers le dépôt carburant / l'aire de trafic
    ribbon([[4, -35.2], [18, -35.4], [30.5, -35.2], [33, -33], [33.2, -24], [33, -16.4], [30, -15.6]], 2.4, 0.2, taxiMat);
  }
  // Cabane de piste (placeurs) près de la tour, coin mécanicien devant les hangars, cabine du parking
  {
    const h = add(new THREE.Group()); h.position.set(W.ground.rampHut.x, 0.2, W.ground.rampHut.z + 0.9);
    box(1.8, 1.4, 1.2, mat(0xf8fafc, 0.6), 0, 0.7, 0, h, true); box(1.95, 0.12, 1.35, mat(0xf97316, 0.5), 0, 1.45, 0, h);
    for (let k = 0; k < 4; k++) box(0.42, 0.08, 1.21, mat(k % 2 ? 0xffffff : 0xf97316, 0.5), -0.66 + k * 0.44, 0.3, 0, h);
    const sg = makeLabelSprite('🦺', '#f97316', '#ffffff', 0.9); sg.position.set(0, 2.1, 0); h.add(sg);
    const m = add(new THREE.Group()); m.position.set(27.6, 0.2, -7.4);
    box(0.9, 0.7, 0.5, mat(0xdc2626, 0.5), 0, 0.35, 0, m, true); box(0.9, 0.08, 0.5, mat(0x111827, 0.5), 0, 0.72, 0, m);
    [0, 1, 2].forEach(k => { const t = cyl(0.36, 0.36, 0.26, mat(0x111827, 0.8), 1.0, 0.15 + k * 0.27, 0.2, 14, m); void t; });
    const ms = makeLabelSprite('🔧', '#ea580c', '#ffffff', 0.9); ms.position.set(0, 1.7, 0); m.add(ms);
    const b = add(new THREE.Group()); b.position.set(20.25, 0.2, 9.25); b.name = 'booth';
    box(1.1, 1.5, 1.0, mat(0xf0fdf4, 0.6), 0, 0.75, 0, b, true); door(b, -0.57, 0, 0, -Math.PI / 2, 0.5, 1.25, 0x166534); box(1.12, 0.5, 1.02, glass, 0, 1.05, 0, b); box(1.3, 0.12, 1.2, mat(0x166534, 0.5), 0, 1.56, 0, b);
    const arm = box(2.4, 0.08, 0.08, mat(0xef4444, 0.5), 1.3, 0.85, 0.55, b); arm.name = 'arm'; W.boothArm = arm;
    const bs = makeLabelSprite('🅿️', '#166534', '#ffffff', 0.8); bs.position.set(0, 2.15, 0); b.add(bs);
  }

  // ---------------------------------------------------------------- forêt instanciée (des centaines d'arbres ronds)
  const trees = [];
  const addTree = (x, z, s) => trees.push({ x, z, s, y: 0.15 + hillY(x, z) });
  // ---------------------------------------------------------------- extension de l'île (décor, hors simulation)
  // Pistes prolongées, taxiway parallèle nord, aire de stationnement éloignée, base de maintenance, cargo, carburant, parkings, routes, montagnes.
  {
    const steelM = mat(0xd5d9de, 0.42, 0.45), darkM = mat(0x3b4350, 0.6), whiteM = mat(0xf3f4f6, 0.55), bundM = mat(0xb9b2a5, 0.9);
    const hangar = (x, z, L, r) => {
      const h = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 26, 1, true, -Math.PI / 2, Math.PI), steelM)); h.rotation.x = -Math.PI / 2; h.position.set(x, 0.2, z); add(h);
      box(r * 2, r * 0.95, 0.2, darkM, x, 0.2 + r * 0.47, z - L / 2, null, true);
      box(r * 1.7, 0.3, 0.22, W.litGlass, x, 0.2 + r * 0.98, z - L / 2 - 0.02);
      const back = new THREE.Mesh(new THREE.CircleGeometry(r, 20, 0, Math.PI), steelM); back.position.set(x, 0.2, z + L / 2); back.rotation.y = Math.PI; add(back);
    };
    const decorPlane = (livery, x, z, yaw) => { const p = makeAirplane(livery).children[0]; p.position.set(x, 0.22, z); p.rotation.y = yaw; p.name = 'decorPlane'; add(p); return p; };
    const taxi = (pts, w = 2.6) => { ribbon(pts, w, 0.215, taxiMat, 0.6); ribbon(pts, 0.14, 0.222, lineMat, 0.6); };
    // Taxiway parallèle au nord des pistes, raccordé aux extrémités
    taxi([[-60, -46], [-20, -46], [20, -46], [56, -46]]);
    taxi([[-60, -46], [-66, -44], [-69, -39], [-68, -33.5], [-64, -31]]);
    taxi([[56, -46], [62, -44], [65, -39], [64, -33.5], [60, -31]]);
    [-44, -8].forEach(x => taxi([[x, -46], [x, -34.3]], 2.2));
    // Radio, airfield signs and edge markers. The runway graph is unchanged.
    place('PI16',-33,-25.72,.59,.22,.154);place('PI16',28.43,-37.26,.52,.22,.154);
    for(const x of [-55,-27,4.2,38,53])place('PI13',x,-34.86,.34,Math.PI,.158);
    for(const x of [-25.99,-4.32,14.22,29.24])place('PI14',x,-18.95,.57,Math.PI,.158);
    place('PI15',-48,-47.92,.68);
    // A branch of the north parallel taxiway, with an exit to the remote apron.
    for(const [x,code] of [[-55,'PI04'],[-49,'PI05'],[-43,'PI06'],[-37,'PI12'],[-31,'PI08']]){
      place(code,x,-46,[.5,.30,.245],0,.162);
    }
    // Aire de stationnement éloignée (nord-ouest) avec avions aux couleurs variées
    slab(rrShape(-58, 48, -14, 62, 2), concreteMat, 0.2);
    taxi([[-12, -46], [-12, -49.5], [-14.5, -52]], 2.2);
    [[0x7c3aed, -50], [0xf472b6, -39], [0x0ea5e9, -28], [0xf97316, -16.5]].forEach(([c, x]) => { decorPlane(c, x, -54.5, Math.PI / 2); box(0.14, 0.02, 7, yellow, x, 0.206, -55); });
    // Remote passenger stands. Reuse the two original B27 / C10 bridge assemblies.
    for(const [i,x] of [-50,-39].entries()){
      place(i?'PA02':'PA01',x+1.6,-60.65,.45);
      place(i?'PA07':'PA06',x+1.6,-58.28,[i?.248:.23,.408,.38],-Math.PI/2);
      place(i?'PI11':'PI07',x-3.63,-51.17,[.4,.28,.39],0,.165);
    }
    place('PA04',-26.49,-59.43,.414);
    place('PA05',-26.49,-58,[.40,.41,.388],-Math.PI/2,1.48);
    place('AT05',-19.85,-60.13,.53);
    place('VE06',-34.6,-49.59,.334);place('VE01',-36.94,-49.59,.286);
    // A satellite operations room with a stacked mast, cab and radar.
    for(const [code,h] of [['AT01',0],['AT02',9],['AT03',14.5]])place(code,-55.5,-59.16,.41,0,.2+h*.41);
    // Baggage claim adjacent to the existing sorting warehouse.
    slab(rrShape(-44,1.04,-36.96,5.89,.44),concreteMat,.204);
    place('IN07',-40.43,-3.55,.512);place('IN05',-37.37,-3.35,.61,Math.PI/2);
    place('MO02',-43.67,-3.55,.82,Math.PI/2);
    place('SI11',-38.07,-1.47,.72);place('MO10',-40.24,-1.49,.72);

    // Sud-ouest : base de maintenance (hangars) reliée à la boucle ouest
    slab(rrShape(-80, 2, -47, 17, 2), concreteMat, 0.2);
    taxi([[-37, -19], [-41, -17.5], [-47.5, -15], [-52, -14]]);
    hangar(-58, 6, 11, 4.6); hangar(-70, 6, 11, 4.6);
    decorPlane(0x16a34a, -64, -9.5, -Math.PI / 2);
    // Est : terminal cargo + avions cargo
    slab(rrShape(44, 3, 80, 17, 2), concreteMat, 0.2);
    taxi([[34, -19], [38, -17.5], [43, -15.5], [48, -14]]);
    box(30, 4, 6, whiteM, 63, 2.2, 0.5, null, true); box(30.6, 0.3, 6.6, steelM, 63, 4.35, 0.5, null, true);
    box(28, 0.6, 0.1, W.litGlass, 63, 3.4, -2.56);
    [54, 63, 72].forEach(x => box(4.2, 2.8, 0.15, darkM, x, 1.6, -2.58));
    [[0xeab308, 52], [0xa855f7, 62.5], [0x22c55e, 73]].forEach(([c, x]) => { decorPlane(c, x, -9.2, -Math.PI / 2); box(0.14, 0.02, 6, yellow, x, 0.206, -6.5); });
    { const uld = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), mat(0xc9ced6, 0.5, 0.3), 20); let k = 0; const q4 = new THREE.Matrix4();
    // Keep service equipment on the cargo and utility pads.
    for(const [x,code] of [[50,'UT02'],[58,'UT01'],[66,'UT02'],[75,'UT01']])place(code,x,.95,.8,0,4.51);
    place('UT04',46.91,-3.7,.76,Math.PI/2); place('UT05',49,-4.26,.76);
    place('UT06',76.97,-4.15,.84);place('UT07',73.11,-4.01,.79);
    place('PI09',69.8,-5.27,[.34,.26,.4],0,.172);
    place('PI10',57.52,-5.27,[.4,.26,.4],0,.172);
    place('VE11',69.82,-5.26,.345,Math.PI/2,.235);
    place('VE08',57.55,-5.25,.354,Math.PI/2,.235);
    place('VE10',-56.87,-8.6,.41,.6);
      for (let c = 0; c < 20; c++) { q4.makeTranslation(48.2 + c * 1.05, 0.62, -3.6 + (c % 2) * 0); uld.setMatrixAt(k++, q4); } uld.count = 0; add(uld); }
    // Dépôt de carburant (entre le cargo et l'avenue)
    slab(rrShape(48, -12.6, 78, -4.4, 1.5), concreteMat, 0.2);
    [[52, 8.5], [57.5, 8.5], [63, 8.5], [68.5, 8.5], [74, 8.5]].forEach(([x, z]) => { cyl(2.1, 2.1, 2.8, whiteM, x, 1.6, z, 24).castShadow = true; cyl(2.15, 1.9, 0.35, steelM, x, 3.15, z, 24); });
    [[63, 4.9], [63, 12.1]].forEach(([x, z]) => box(29, 0.45, 0.3, bundM, x, 0.42, z)); [[48.6, 8.5], [77.4, 8.5]].forEach(([x, z]) => box(0.3, 0.45, 7.4, bundM, x, 0.42, z));
    // Parking longue durée (voitures instanciées : 2 appels de dessin)
    slab(rrShape(20, -33, 44, -21, 1.5), roadMat, 0.2);
    { const n = 48, bodyI = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.42, 0.78), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), n), cabI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.34, 0.7), mat(0x334155, 0.25, 0.4), n);
      const q4 = new THREE.Matrix4(), cc = new THREE.Color(); let k = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 16; c++) { if (Math.random() < 0.18) continue; const x = 21.5 + c * 1.4, z = 23.5 + r * 3.6;
        q4.makeRotationY(Math.PI / 2).setPosition(x, 0.47, z); bodyI.setMatrixAt(k, q4); q4.makeRotationY(Math.PI / 2).setPosition(x, 0.82, z + 0.12); cabI.setMatrixAt(k, q4);
        bodyI.setColorAt(k, cc.set(pick([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xf8fafc, 0x94a3b8, 0x1f2937]))); k++; }
      bodyI.count = cabI.count = k; bodyI.castShadow = true; add(bodyI); add(cabI);
      for (let r = 0; r < 3; r++) box(22.4, 0.012, 0.1, white, 32, 0.206, 25.3 + r * 3.6); }
    // Routes : prolongement de l'avenue + boucle côtière sud
    box(40, 0.06, 3.2, roadMat, -58, 0.18, 15.0); box(40, 0.06, 3.2, roadMat, 62, 0.18, 15.0);
    W.coastRoad = [[-76, 15], [-76, 30], [-62, 45], [-20, 51], [20, 51], [62, 45], [80, 30], [80, 15]];
    ribbon(W.coastRoad, 3.0, 0.19, roadMat, 0.8);
    ribbon([[32, 16.6], [32, 21]], 2.6, 0.19, roadMat);
    // Montagnes rocheuses au nord-est
    const rock = new THREE.MeshStandardMaterial({ color: 0xa8987f, roughness: 1, flatShading: true });
    W.peaks = [[74, -54, 8, 10], [64, -60, 6.5, 7.5], [82, -45, 5.5, 6.5]];
    W.peaks.forEach(([x, z, r, h]) => { const m = shadowed(new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 2), rock)); m.position.set(x, h / 2 + 0.2, z); m.rotation.y = rand(0, 6); add(m); });
  }
  W.mapIsland = outline(0, 160).map(p => [p.x, p.z]); W.mapBeach = outline(3.2, 160).map(p => [p.x, p.z]);
  const nearRoad = (x, z) => { const P = W.coastRoad; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < 2.6) return true; } return false; };
  const EXCL = [
    [-45,-36,-6.5,-.7],[-34,-31,-28,-23],[26,31,-40,-35],
    [-71, 67, -35.5, -18], [-71, 59, -49, -43], [-71, -58, -49, -28], [56, 67, -49, -28], [-60, -12, -63, -43], [-46, -6, -47, -33],   // pistes prolongées, taxiway nord, aire éloignée
    [-82, -36, -20, 13.5], [33, 50, -20, -12], [42, 82, -19, 13.4], [19, 45, 20.5, 34.5], [-82, 86, 12.7, 17.6], [30.5, 33.5, 15, 21.5],   // maintenance, cargo, carburant, parking, avenue
    [-40, 37, -36, -3.4],   // pistes, taxiways, tarmac
    [-15, 17, -5, 12.9],    // terminal agrandi, dépose-minute
    [-24.5, -12, -4.6, 13.2], // dépose-bagages, Business Office + couloir, tapis
    [-43.5, -12, -12.5, -2.4], // entrepôt bagages + tapis couvert
    [-2, 36, -41.8, -34.2], [31, 35.5, -36, -13], // caserne isolée + route de service
    [-42, 46, 12.7, 17.6],  // route principale
    [11, 35.5, -8.5, 17.4], // avenue, tour, hangars, parkings
    [27, 38.6, -14.6, -6],  // carburant est
    [-27, -12.6, 18, 28.4], // carburant sud
    [-42.5, -38.4, -3, 13], [41, 45.8, -3, 13.5], [-35, -12, -6.8, -3.4], // routes côtières, jetée
  ];
  const excluded = (x, z) => EXCL.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1) || nearRoad(x, z) || W.peaks.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + 0.5);
  const inner = outline(-1.6, 160);
  for (let x = -84; x <= 88; x += 1.8) for (let z = -70; z <= 62; z += 1.8) {
    const px = x + rand(-0.7, 0.7), pz = z + rand(-0.7, 0.7);
    if (Math.random() < 0.08 || !inPoly(inner, px, pz) || excluded(px, pz)) continue;
    addTree(px, pz, rand(0.75, 1.3));
  }
  for (let z = 0.5; z <= 15; z += 1.5) addTree(30.8 + rand(-0.2, 0.2), z, rand(0.5, 0.7));      // haie parkings
  for (let x = -12; x <= 12; x += 3) if (Math.abs(x) > 3) addTree(x, 13.1, 0.45);                // alignement dépose-minute
  for (let i = trees.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [trees[i], trees[j]] = [trees[j], trees[i]]; }   // ordre aléatoire : la densité « Performance » éclaircit uniformément
  const crown = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), trees.length * 2);
  const greens = [0x2a5a2c, 0x346a2f, 0x40783a, 0x22502a, 0x4c8238, 0x2e6433, 0x55862f].map(c => new THREE.Color(c));
  const q = new THREE.Quaternion(), sc = V3(1, 1, 1), ps = V3(0, 0, 0); let k = 0;
  for (const t of trees) {
    const c = pick(greens);
    ps.set(t.x, t.y + t.s * 1.1, t.z); sc.set(t.s, t.s * rand(0.85, 1.05), t.s); m4.compose(ps, q, sc); crown.setMatrixAt(k, m4); crown.setColorAt(k++, c);
    const a = rand(0, Math.PI * 2), o = t.s * 0.5;
    ps.set(t.x + Math.cos(a) * o, t.y + t.s * 1.55, t.z + Math.sin(a) * o); sc.setScalar(t.s * rand(0.55, 0.7)); m4.compose(ps, q, sc); crown.setMatrixAt(k, m4); crown.setColorAt(k++, c.clone().offsetHSL(0, 0, 0.05));
  }
  crown.castShadow = crown.receiveShadow = true; add(crown); W.treeMesh = crown; W.treeMax = trees.length * 2;
  W.treeCount = trees.length;

  // ---------------------------------------------------------------- éclairage de nuit
  // Halo (sprite additif) + flaque de lumière au sol sous chaque lampadaire, quelques vraies PointLights
  const radial = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const glowTex = radial('rgba(255,244,214,1)', 'rgba(255,200,120,.35)'), poolTex = radial('rgba(255,214,150,.9)', 'rgba(255,190,110,.35)');
  // Contact shadows and warm light spilling onto the concrete, including on Low.
  const shadeMat=new THREE.MeshBasicMaterial({map:radial('rgba(14,11,19,.9)','rgba(23,22,33,.64)'),transparent:true,depthWrite:false});
  const washMat=new THREE.MeshBasicMaterial({map:poolTex,transparent:true,opacity:.47,blending:THREE.AdditiveBlending,depthWrite:false});
  const footprint=(x,z,w,d,m=shadeMat)=>{
    const sheet=add(new THREE.Mesh(new THREE.PlaneGeometry(w,d),m));
    sheet.rotation.x=-Math.PI/2;sheet.position.set(x,.227,z);return sheet;
  };
  W.gatePositions.forEach(({x},i)=>{
    footprint(x+3.7,-15.95,4.85,2.45);
    footprint(x+2.4,-9.6,3.8,5.4);
    footprint(x-PC.bridgeX,-7.2,3.85,7.6);
    if(i%2===0) footprint(x+4.4,-9.27,2.52,4.3);
    W.bridges[i].shade=footprint(x,-12.5,5.2,11.8);
  });
  for(let x=-11;x<16;x+=3.1) footprint(x,-4.88,6,6,washMat);
  W.glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  W.poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  W.nightGroup = add(new THREE.Group()); W.nightGroup.visible = false;
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  const lampFx = (v, glow = 1.3, pool = 4.2) => {
    const sp = new THREE.Sprite(W.glowMat); sp.position.copy(v); sp.scale.setScalar(glow); W.nightGroup.add(sp);
    const pl = new THREE.Mesh(poolGeo, W.poolMat); pl.rotation.x = -Math.PI / 2; pl.position.set(v.x, 0.24, v.z); pl.scale.setScalar(pool); W.nightGroup.add(pl);
  };
  W.lampHeads.forEach(v => lampFx(v));
  // Spots sous l'auvent du dépose-minute et sur les jetées
  [-10, -5, 0, 5, 10].forEach(x => { box(0.4, 0.05, 0.4, W.lampMat, x, 2.52, 11.1); lampFx(V3(x, 2.45, 11.1), 1.0, 3.2); });
  for (let x = -32; x <= 16; x += 5.2) if (x < -13 || x > 12) lampFx(V3(x, 2.3, -5.5), 0.8, 2.6);
  // Mâts d'éclairage de l'aire de trafic (accrochés au bord du toit du terminal et des jetées)
  [-28, -17, -6, 5, 16].forEach(x => { const z = Math.abs(x) < 11 ? -4.9 : -6.5, y = Math.abs(x) < 11 ? 3.2 : 2.7; box(0.7, 0.18, 0.3, W.lampMat, x + 1.5, y, z); lampFx(V3(x + 1.5, y, z - 0.2), 1.6, 0.01); });
  W.nightLights = [];
  const pt = (color, x, y, z, I, dist, decay = 1.2) => { const l = new THREE.PointLight(color, 0, dist, decay); l.position.set(x, y, z); l.userData.I = I; add(l); W.nightLights.push(l); };
  [-8, -1, 6, 13].forEach(x => pt(0xffb258, x, 2.2, -2.05, 7.5, 8));         // hall (chaleureux)
  [-22, -1, 15].forEach(x => pt(0xffebc8, x, 6, -11, 14, 17));            // aire de trafic
  pt(0xffd28a, 0, 4, 12.5, 12, 16); pt(0xffd28a, 24.5, 5, 8.5, 14, 18);  // dépose-minute, parkings
  // Étoiles
  const starPos = []; for (let i = 0; i < 700; i++) { const t = rand(0, Math.PI * 2), ph = rand(0.08, 1.3); starPos.push(Math.cos(t) * Math.cos(ph) * 280, Math.sin(ph) * 280, Math.sin(t) * Math.cos(ph) * 280); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  W.stars = add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })));
  W.stars.visible = false;
  const cabEm = { day: new THREE.Color(0x245276), night: new THREE.Color(0x7cc4ff) };
  W.night = -1;
  W.setNight = n => {
    if (Math.abs(n - W.night) < 0.002) return; W.night = n;
    AirportAssets.night.value=n;
    glass.emissiveIntensity = lerp(0.18, 0.73, n); glass.opacity = lerp(0.34, 0.48, n); W.litGlass.emissiveIntensity = lerp(1.42, 1.85, n);
    W.lampMat.emissiveIntensity = n * 3.2; W.winMat.emissiveIntensity = n * 2.4;
    W.cabMat.emissive.copy(cabEm.day).lerp(cabEm.night, n); W.cabMat.emissiveIntensity = lerp(0.4, 1.6, n);
    lightMesh.material.emissiveIntensity = lerp(1.2, 4.5, n);
    W.glowMat.opacity = n * 0.95; W.poolMat.opacity = n * 0.55; W.nightGroup.visible = n > 0.01;
    W.stars.material.opacity = n * 0.9; W.stars.visible = n > 0.01;
    W.nightLights.forEach(l => { const hall=l.position.z===-2.05;
      l.intensity=l.userData.I*(hall?lerp(.53,1,n):n);l.visible=(hall||n>.01)&&W.pointLightsOK!==false; });
    NIGHT.head.emissiveIntensity = n * 3; NIGHT.navR.emissiveIntensity = NIGHT.navG.emissiveIntensity = 0.3 + n * 3;
  };

  // ---------------------------------------------------------------- animation du décor
  W.updateBridges = (gates, dt) => W.bridges.forEach((b, i) => {
    const f = gates[i].flight, target = f && f.plane && f.plane.phase === 'parked' && f.state !== 'departing' ? 1 : 0;
    b.shade.visible=!!target;
    const e = THREE.MathUtils.clamp(b.ext + Math.sign(target - b.ext) * dt * 0.8, 0, 1);
    if (e !== b.ext) { b.ext = e; W.layoutBridge(b); }
  });
  W.bagFlow = false;
  W.update = dt => {
    W.t += dt;
    W.awning.visible=W.roof.visible;
    W.beacon.material.emissiveIntensity = Math.sin(W.t * 4) > 0.6 ? 3 : 0.2;
    if (W.night <= 0.01) lightMesh.material.emissiveIntensity = 1.2 + Math.sin(W.t * 2) * 0.2;
    { // tapis bagages : avance quand des bagages sont en route vers les avions
      const C = W.conveyor; C.on = lerp(C.on, W.bagFlow ? 1 : 0, Math.min(1, dt * 2)); C.offset += dt * 1.3 * C.on;
      const P = C.pts, lens = []; let L = 0; for (let k = 1; k < P.length; k++) { const l = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); lens.push(l); L += l; }
      const m4b = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      for (let i = 0; i < C.N; i++) {
        let u = ((i / C.N) * L + C.offset) % L, k = 0; while (k < lens.length - 1 && u > lens[k]) { u -= lens[k]; k++; }
        const t = u / lens[k], x = P[k][0] + (P[k + 1][0] - P[k][0]) * t, z = P[k][1] + (P[k + 1][1] - P[k][1]) * t;
        sc.setScalar(C.on > 0.05 || i % 3 === 0 ? 1 : 0.001); q.setFromAxisAngle(V3(0, 1, 0), (k ? Math.PI / 2 : 0) + ((i * 1.7) % 0.6 - 0.3));
        m4b.compose(V3(x, C.y, z), q, sc); C.mesh.setMatrixAt(i, m4b);
      }
      C.mesh.instanceMatrix.needsUpdate = true;
      // responsable bagages : prend une valise au bout du tapis et la pose sur le dolly
      const Wk = W.whWorker; if (Wk.mesh) {
        Wk.t += dt * (0.4 + 0.6 * C.on); const ph = Wk.t % 2, to = ph < 1 ? Wk.pos1 : Wk.pos0, from = ph < 1 ? Wk.pos0 : Wk.pos1, k2 = ph % 1;
        Wk.mesh.position.set(from.x + (to.x - from.x) * k2, 0.22, from.z + (to.z - from.z) * k2);
        Wk.mesh.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
        const g2 = Wk.mesh.children[0], legL = g2.getObjectByName('legL'), legR = g2.getObjectByName('legR'), sw = Math.sin(W.t * 11) * 0.5; legL.rotation.x = sw; legR.rotation.x = -sw;
        Wk.carry.visible = ph < 1;
        const n = Math.floor(Wk.t / 2) % 7; W.dollyBags.forEach((b, i) => b.visible = i < n);
      }
    }
    { const kt = State.towerRoof = lerp(State.towerRoof || 0, State.towerOpen ? 1 : 0, Math.min(1, dt * 6));
      W.towerTop.position.y = kt * 7; W.towerTop.visible = kt < 0.96; W.cabMat.opacity = lerp(0.72, 0.18, kt);
      const kb = State.bagDropRoof = lerp(State.bagDropRoof || 0, State.bagDropOpen ? 1 : 0, Math.min(1, dt * 8));
      W.bagDropTop.position.y = kb * 4.5; W.bagDropTop.visible = kb < 0.96;
      W.bagAgents.forEach(a => { a.m.rotation.y = Math.sin(W.t * 1.3 + a.ph) * 0.35; });
      W.bagDropBags.forEach((b, i) => { const u = ((W.t * 0.25 + i / 3) % 1); b.position.x = -2.4 + u * 4.8; b.visible = Sim.flights?.some(f => f.state === 'boarding') ?? true; });
    }
    { const k = State.warehouseRoof = lerp(State.warehouseRoof || 0, State.warehouseOpen ? 1 : 0, Math.min(1, dt * 8));
      W.warehouseTop.position.y = k * 5; W.warehouseTop.visible = k < 0.96;
    }
    W.fireBeacons.forEach((b, i) => b.visible = W.night > 0.3 ? Math.sin(W.t * 6 + i * 3) > 0 : true);
    NIGHT.navW.emissiveIntensity = Math.sin(W.t * 9) > 0.85 ? 4 : 0.2 + W.night;
    for (const m of W.movers) {
      m.g.position.x += m.dir * m.speed * dt;
      if (m.g.position.x > m.max) m.dir = -1; else if (m.g.position.x < m.min) m.dir = 1;
      m.g.rotation.y = lerpAngle(m.g.rotation.y, m.dir > 0 ? 0 : Math.PI, Math.min(1, dt * 4));
    }
  };
  return W;
})();

