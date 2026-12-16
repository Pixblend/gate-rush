// =============================================================================
// 1b. LAYOUT — positions du terrain utilisées par les RÈGLES (pistes, portes, dépôts, tour,
//     postes, parkings, passerelles). Source : layout.json (embarqué par build.py dans
//     LAYOUT_DATA). Le décor 3D (render/world.js) est dessiné aux mêmes endroits ; tests/smoke.py
//     vérifie qu'ils concordent (tools/export_layout.py régénère le fichier). UE5 : DataAsset.
// =============================================================================
const LAYOUT = (() => {
  const d = LAYOUT_DATA, v = p => V3(p.x, p.y, p.z), ground = {};
  for (const [k, val] of Object.entries(d.ground)) ground[k] = typeof val === 'number' ? val : v(val);
  return {
    RW_ARR: d.RW_ARR, RW_DEP: d.RW_DEP, gates: d.gates.map(v), ground, lift: { ...d.lift },
    towerSeats: d.towerSeats.map(s => ({ ...s })), managerSpot: v(d.managerSpot),
    secSpots: d.secSpots.map(v), closetSpots: d.closetSpots.map(v), toiletSpots: d.toiletSpots.map(v),
    parkingSlots: d.parkingSlots.map(v), bridges: d.bridges.map(b => ({ ...b })),
  };
})();
