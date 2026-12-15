// =============================================================================
// 6. GRID MANAGER — logique pure (aucun rendu) : grid[x][z] = id d'objet | null
// =============================================================================
class GridManager {
  constructor(cfg) {
    Object.assign(this, { cols: cfg.cols, rows: cfg.rows, cell: cfg.cell, origin: cfg.origin.clone() });
    this.grid = Array.from({ length: this.cols }, () => Array(this.rows).fill(null));
    this.reserved = Array.from({ length: this.cols }, () => Array(this.rows).fill(null));
    this.items = new Map(); this._id = 1; this.entrance = []; this.gateCells = [];
  }
  clear() { this.grid.forEach(c => c.fill(null)); this.items.clear(); }
  inBounds(x, z) { return x >= 0 && z >= 0 && x < this.cols && z < this.rows; }
  walkable(x, z) { return this.inBounds(x, z) && this.grid[x][z] === null; }
  reserve(x, z, tag) { this.reserved[x][z] = tag; if (tag === 'entrance') this.entrance.push({ x, z }); else this.gateCells.push({ x, z }); }
  dims(def, rot) { return rot % 2 === 0 ? { w: def.W, d: def.D } : { w: def.D, d: def.W }; }
  accessCell(gx, gz, w, d, rot) {
    switch (rot) {
      case 0: return { x: gx + Math.floor((w - 1) / 2), z: gz + d };
      case 1: return { x: gx + w, z: gz + Math.floor((d - 1) / 2) };
      case 2: return { x: gx + Math.floor((w - 1) / 2), z: gz - 1 };
      default: return { x: gx - 1, z: gz + Math.floor((d - 1) / 2) };
    }
  }
  check(type, gx, gz, rot) {
    const def = CATALOG[type]; if (!def || !def.Buildable) return { ok: false, reason: 'Unknown item' };
    const { w, d } = this.dims(def, rot);
    if (gx < 0 || gz < 0 || gx + w > this.cols || gz + d > this.rows) return { ok: false, w, d, reason: 'Outside the terminal' };
    for (let x = gx; x < gx + w; x++) for (let z = gz; z < gz + d; z++) {
      if (this.grid[x][z] !== null) return { ok: false, w, d, reason: 'Space occupied' };
      if (this.reserved[x][z]) return { ok: false, w, d, reason: this.reserved[x][z] === 'entrance' ? 'Keep the entrance clear' : 'Keep the gate clear' };
    }
    // Décor sans service (plante, poubelle…) : pas de case d'accès → posable partout, même contre les vitres
    const access = def.Capacity > 0 ? this.accessCell(gx, gz, w, d, rot) : null;
    if (access && !this.walkable(access.x, access.z)) return { ok: false, w, d, access, reason: 'Access blocked — press R to rotate' };
    this._mark(gx, gz, w, d, '__tmp');
    const ok = this._connected(access ? [access] : []);
    this._mark(gx, gz, w, d, null);
    return ok ? { ok: true, w, d, access } : { ok: false, w, d, access, reason: 'Would block a walkway' };
  }
  _mark(gx, gz, w, d, v) { for (let x = gx; x < gx + w; x++) for (let z = gz; z < gz + d; z++) this.grid[x][z] = v; }
  _flood(start) {
    const seen = new Uint8Array(this.cols * this.rows);
    if (!this.walkable(start.x, start.z)) return seen;
    const q = [start.x * this.rows + start.z]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = (c / this.rows) | 0, cz = c % this.rows;
      for (const [dx, dz] of DIRS) { const nx = cx + dx, nz = cz + dz; if (!this.walkable(nx, nz)) continue; const ni = nx * this.rows + nz; if (!seen[ni]) { seen[ni] = 1; q.push(ni); } }
    }
    return seen;
  }
  _connected(extra = []) {
    const seen = this._flood(this.entrance[0]);
    const must = [...this.entrance, ...this.gateCells, ...extra];
    for (const it of this.items.values()) if (it.access) must.push(it.access);
    return must.every(c => seen[c.x * this.rows + c.z]);
  }
  place(type, gx, gz, rot) {
    const r = this.check(type, gx, gz, rot); if (!r.ok) return null;
    const def = CATALOG[type];
    const item = { id: 'it' + (this._id++), type, def, gx, gz, w: r.w, d: r.d, rot, access: r.access,
      slots: Array(Math.max(0, def.Capacity)).fill(null), queue: [], alive: true };
    this._mark(gx, gz, r.w, r.d, item.id); this.items.set(item.id, item); return item;
  }
  /** Pièce fixe (toilettes, local) : posée sans contrôle, non vendable. */
  placeFixed(type, gx, gz, rot) {
    const def = CATALOG[type], { w, d } = this.dims(def, rot), access = this.accessCell(gx, gz, w, d, rot);
    const item = { id: 'it' + (this._id++), type, def, gx, gz, w, d, rot, access, fixed: true, clean: 100,
      slots: Array(Math.max(0, def.Capacity)).fill(null), queue: [], alive: true };
    this._mark(gx, gz, w, d, item.id); this.items.set(item.id, item); return item;
  }
  remove(id) { const it = this.items.get(id); if (!it) return null; this._mark(it.gx, it.gz, it.w, it.d, null); this.items.delete(id); it.alive = false; return it; }
  itemAt(x, z) { if (!this.inBounds(x, z)) return null; const id = this.grid[x][z]; return id ? this.items.get(id) : null; }
  byNeed(n) { const out = []; for (const it of this.items.values()) if (it.def.NeedType === n) out.push(it); return out; }
  findPath(from, to) {
    if (!this.inBounds(from.x, from.z) || !this.walkable(to.x, to.z)) return null;
    const si = from.x * this.rows + from.z, ti = to.x * this.rows + to.z;
    if (si === ti) return [to];
    const prev = new Int32Array(this.cols * this.rows).fill(-1); prev[si] = si; const q = [si];
    for (let h = 0; h < q.length; h++) {
      const c = q[h]; if (c === ti) break; const cx = (c / this.rows) | 0, cz = c % this.rows;
      for (const [dx, dz] of DIRS) { const nx = cx + dx, nz = cz + dz; if (!this.walkable(nx, nz)) continue; const ni = nx * this.rows + nz; if (prev[ni] === -1) { prev[ni] = c; q.push(ni); } }
    }
    if (prev[ti] === -1) return null;
    const out = []; for (let c = ti; c !== si; c = prev[c]) out.push({ x: (c / this.rows) | 0, z: c % this.rows });
    return out.reverse();
  }
  cellCenter(x, z, y = CONFIG.floorY) { return V3(this.origin.x + (x + 0.5) * this.cell, y, this.origin.z + (z + 0.5) * this.cell); }
  footprintCenter(gx, gz, w, d) { return V3(this.origin.x + (gx + w / 2) * this.cell, CONFIG.floorY, this.origin.z + (gz + d / 2) * this.cell); }
  worldToCell(v) { return { x: Math.floor((v.x - this.origin.x) / this.cell), z: Math.floor((v.z - this.origin.z) / this.cell) }; }
  clampCell(c) { return { x: clamp(c.x, 0, this.cols - 1), z: clamp(c.z, 0, this.rows - 1) }; }
  /** Layout exportable (UE5 : DataTable de placements) */
  exportLayout() { return [...this.items.values()].map((it, i) => ({ Name: `Item_${i}`, Type: it.type, GridX: it.gx, GridZ: it.gz, Rotation: it.rot * 90, AccessX: it.access?.x ?? -1, AccessZ: it.access?.z ?? -1 })); }
}
const Grid = new GridManager(CONFIG.grid);
CONFIG.gates.doorCells.forEach(x => { Grid.reserve(x, 0, 'gate'); WORLD.tiles[x][0].material = WORLD.tileMats.gate; });
[[7, 8], [8, 8], [7, 7], [8, 7]].forEach(([x, z]) => { Grid.reserve(x, z, 'entrance'); WORLD.tiles[x][z].material = WORLD.tileMats.entrance; });

// Helpers spatiaux des meubles (accessPos, places de service, file d'attente)
const itemFront = it => FRONT[it.rot];
const itemLat = it => { const f = FRONT[it.rot]; return { x: f.z, z: -f.x }; };
const itemCenter = it => Grid.footprintCenter(it.gx, it.gz, it.w, it.d);
const accessPos = it => Grid.cellCenter(it.access.x, it.access.z);
const roomDoor = it => Grid.cellCenter(it.gx, it.access.z);   // point juste à l'intérieur de la porte d'une pièce fixe
const placeRooms = () => CONFIG.rooms.forEach(r => Grid.placeFixed(r.type, r.gx, r.gz, r.rot));
function serviceSpot(it, slot) {
  const f = itemFront(it), l = itemLat(it);
  if (it.type === 'toilets') return [roomDoor(it), WORLD.toiletSpots[slot % WORLD.toiletSpots.length].clone()];
  if (it.type === 'bench') { const c = itemCenter(it), o = [-0.85, 0, 0.85][slot] ?? 0; return V3(c.x + l.x * o + f.x * 0.12, CONFIG.floorY, c.z + l.z * o + f.z * 0.12); }
  const a = accessPos(it), cap = it.slots.length, o = cap > 1 ? (slot - (cap - 1) / 2) * 0.85 : 0;
  return V3(a.x + l.x * o - f.x * 0.25, CONFIG.floorY, a.z + l.z * o - f.z * 0.25);
}
function queueSpot(it, k) {
  const a = accessPos(it), f = itemFront(it), l = itemLat(it), G = CONFIG.grid;
  let x = a.x + f.x * 0.6 * (k + 1), z = a.z + f.z * 0.6 * (k + 1);
  const minX = G.origin.x + 0.3, maxX = G.origin.x + G.cols * G.cell - 0.3, minZ = G.origin.z + 0.3, maxZ = G.origin.z + G.rows * G.cell - 0.3;
  if (x < minX || x > maxX || z < minZ || z > maxZ) { x = clamp(x, minX, maxX) + l.x * 0.5 * (k % 3); z = clamp(z, minZ, maxZ) + l.z * 0.5 * (k % 3); }
  return V3(x, CONFIG.floorY, z);
}

