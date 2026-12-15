function staticBatch(root, W) {
  const keep = new Set(), seen = new Set(), special = new Set(NIGHT ? Object.values(NIGHT) : []);
  const scan = (v, d) => { if (!v || typeof v !== 'object' || seen.has(v) || d > 3) return; seen.add(v);
    if (v.isObject3D) { keep.add(v); return; } if (v.isMaterial) { special.add(v); return; } if (Array.isArray(v)) v.forEach(x => scan(x, d + 1)); else if (v.constructor === Object) Object.values(v).forEach(x => scan(x, d + 1)); };
  Object.entries(W).forEach(([k, v]) => { if (k !== 'tiles') scan(v, 0); }); keep.delete(root);   // les dalles du terminal ne changent plus après l'init
  let before = 0, after = 0;
  const groups = []; root.traverse(o => { if ((o.isGroup || o === root) && o.children.length > 1) groups.push(o); });
  for (const g of groups) {
    const buckets = new Map();
    for (const m of g.children) {
      if (!m.isMesh || m.isInstancedMesh || keep.has(m) || m.name || Object.keys(m.userData).length || m.children.length || !m.visible) continue;
      const mt = m.material; if (!mt || Array.isArray(mt) || mt.transparent || !(mt.isMeshStandardMaterial || mt.isMeshBasicMaterial)) continue;
      const ge = m.geometry; if (!ge?.attributes?.position || !ge.attributes.normal || !ge.attributes.uv || ge.morphAttributes?.position) continue;
      // matériaux équivalents (mêmes réglages) fusionnés ensemble ; ceux que le jeu modifie (référencés par WORLD) restent à part
      const sig = special.has(mt) ? mt.uuid : [mt.type, mt.color?.getHex(), mt.roughness, mt.metalness, mt.emissive?.getHex(), mt.emissiveIntensity, mt.map?.uuid, mt.envMapIntensity, mt.side, mt.flatShading, mt.vertexColors, mt.opacity].join(',');
      const k = sig + '|' + m.castShadow + m.receiveShadow; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(m);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      let nv = 0, ni = 0; list.forEach(m => { const ge = m.geometry; nv += ge.attributes.position.count; ni += ge.index ? ge.index.count : ge.attributes.position.count; });
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0; const v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const m of list) {
        m.updateMatrix(); nm.getNormalMatrix(m.matrix); const ge = m.geometry, pa = ge.attributes.position, na = ge.attributes.normal, ua = ge.attributes.uv;
        for (let i = 0; i < pa.count; i++) {
          v3.fromBufferAttribute(pa, i).applyMatrix4(m.matrix); P.set([v3.x, v3.y, v3.z], (vo + i) * 3);
          v3.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N.set([v3.x, v3.y, v3.z], (vo + i) * 3);
          U[(vo + i) * 2] = ua.getX(i); U[(vo + i) * 2 + 1] = ua.getY(i);
        }
        if (ge.index) for (let i = 0; i < ge.index.count; i++) I[io++] = ge.index.getX(i) + vo; else for (let i = 0; i < pa.count; i++) I[io++] = i + vo;
        vo += pa.count;
      }
      const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(N, 3)); mg.setAttribute('uv', new THREE.BufferAttribute(U, 2)); mg.setIndex(new THREE.BufferAttribute(I, 1));
      mg.computeBoundingSphere();
      const merged = new THREE.Mesh(mg, list[0].material); merged.castShadow = list[0].castShadow; merged.receiveShadow = list[0].receiveShadow; merged.name = '';
      list.forEach(m => g.remove(m)); g.add(merged); before += list.length; after++;
    }
  }
  return { before, after };
}
