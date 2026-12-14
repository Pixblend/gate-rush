// Gate Rush — SimulationCore/Traffic (pur JS, aucune dépendance Three.js)
// Synchronisé avec template.html (Alpha 0.12.1). Usage : import { Traffic } from './core/Traffic.js'
// =============================================================================
// 8b. TRAFFIC CORE — graphe de navigation, réservations, anti-deadlock
//     Logique PURE (aucune dépendance Three.js) : nœuds {id,x,z}, arêtes orientées, ressources.
//     UE5 : Traffic.exportGraph() → DataTables DT_NavNodes / DT_NavEdges ; Reservations/Deadlock
//     deviennent un UWorldSubsystem C++ (UTrafficSubsystem).
// =============================================================================
const Traffic = (() => {
  const T = {
    nodes: new Map(), edges: [], out: new Map(),          // graphe sol (véhicules + piétons de piste)
    airside: { nodes: [], edges: [] },                      // graphe avions (référence + export ; mouvements scriptés par segment)
    holders: new Map(),                                     // ressource → id de l'agent qui la tient
    agents: new Map(),                                      // id → { id, kind, prio, label, x, z, waitFor, waitWhy, legit, lastX, lastZ, stillT }
    log: [], stats: { resolved: 0, recovered: 0, cycles: 0, stale: 0 }, _id: 1,
    STUCK_SEC: 5,
  };
  // ---------------------------------------------------------------- construction
  T.build = (gates, G) => {
    T.nodes.clear(); T.edges = []; T.out.clear();
    const L = G.LANE, node = (id, x, z, res = null) => { T.nodes.set(id, { id, x, z, res }); return id; };
    const edge = (a, b, kind, both = true) => {
      const A = T.nodes.get(a), B = T.nodes.get(b), len = Math.hypot(B.x - A.x, B.z - A.z);
      const push = (f, t) => { const e = { from: f, to: t, len, kind }; T.edges.push(e); if (!T.out.has(f)) T.out.set(f, []); T.out.get(f).push(e); };
      push(a, b); if (both) push(b, a);
    };
    // nœuds de la voie de service (derrière les avions), triés par x
    const lane = [];
    const addLane = (id, x, res = null) => lane.push({ id: node(id, x, L, res), x });
    gates.forEach((g, i) => {
      addLane(`X${i}`, g.x, `XING${i}`);                                   // croisement de la colonne de roulage i
      [['bag', 1.9, -15.3], ['fuel', -3.0, -12.4], ['mech', -1.5, -9.4], ['mar', 3.2, -8.3]].forEach(([k, dx, z]) => {
        addLane(`L_${k}${i}`, g.x + dx); node(`S_${k}${i}`, g.x + dx, z, `SVC_${k}${i}`); edge(`L_${k}${i}`, `S_${k}${i}`, 'spur');
      });
    });
    [['bags', G.bagDock], ['fuel', G.fuelDepot], ['mech', G.hangar], ['ramp', G.rampHut]].forEach(([k, p]) => { addLane(`L_base_${k}`, p.x); node(`B_${k}`, p.x, p.z); edge(`L_base_${k}`, `B_${k}`, 'spur'); });
    lane.sort((a, b) => a.x - b.x);
    for (let i = 1; i < lane.length; i++) edge(lane[i - 1].id, lane[i].id, 'lane');
    // graphe avions (documentation / export / overlay) : approche → piste d'arrivée → colonne → poste ; poste → repoussage → piste de départ → décollage
    const A = T.airside; A.nodes = []; A.edges = [];
    const an = (id, x, z) => A.nodes.push({ id, x, z }), ae = (from, to, kind, res) => A.edges.push({ from, to, kind, res });
    an('APP', -78, G.RW_ARR); an('TD', -14, G.RW_ARR); an('DEP_END', 34, G.RW_DEP); an('OUT', 85, G.RW_DEP);
    ae('APP', 'TD', 'approach', ['RWY_ARR']);
    gates.forEach((g, i) => {
      an(`R${i}`, g.x, G.RW_ARR); an(`C${i}`, g.x, G.RW_DEP); an(`ST${i}`, g.x, g.standZ); an(`PB${i}`, g.x, G.pushbackZ);
      ae('TD', `R${i}`, 'rollout', ['RWY_ARR', `COL${i}`, `STAND${i}`]);
      ae(`R${i}`, `ST${i}`, 'taxi_in', ['RWY_DEP', `XING${i}`, `COL${i}`, `STAND${i}`]);
      ae(`ST${i}`, `PB${i}`, 'pushback', ['RWY_DEP', `XING${i}`, `COL${i}`, `STAND${i}`]);
      ae(`PB${i}`, `C${i}`, 'taxi_out', ['RWY_DEP', `XING${i}`, `COL${i}`]);
      ae(`C${i}`, 'DEP_END', 'takeoff', ['RWY_DEP']);
    });
    ae('DEP_END', 'OUT', 'climb', []);
  };
  // ---------------------------------------------------------------- agents & réservations
  /** Zones d'envergure : bandes de 8 m en x partagées par les deux pistes (les ailes d'avions sur pistes voisines se chevaucheraient) */
  T.zones = (x0, x1) => { const out = []; for (let k = Math.max(0, Math.floor((x0 + 44) / 8)); k <= Math.min(12, Math.floor((x1 + 44) / 8)); k++) out.push(`WZ${k}`); return out; };
  T.register = (kind, label, prio) => { const id = T._id++; T.agents.set(id, { id, kind, label, prio, x: 0, z: 0, waitFor: null, waitWhy: '', legit: true, lastX: 0, lastZ: 0, stillT: 0, held: new Set() }); return id; };
  T.unregister = id => { T.releaseAll(id); T.agents.delete(id); };
  T.holder = res => T.holders.get(res) ?? null;
  T.free = (id, res) => { const h = T.holders.get(res); return h === undefined || h === id; };
  /** Tout-ou-rien : réserve toutes les ressources ou aucune. Mémorise l'attente sinon. */
  T.acquire = (id, list, why = '') => {
    const a = T.agents.get(id); if (!a) return false;
    const busy = list.find(r => !T.free(id, r));
    if (busy) { a.waitFor = busy; a.waitWhy = why; return false; }
    list.forEach(r => { T.holders.set(r, id); a.held.add(r); }); a.waitFor = null; a.waitWhy = '';
    return true;
  };
  T.release = (id, res) => { if (T.holders.get(res) === id) T.holders.delete(res); T.agents.get(id)?.held.delete(res); };
  T.releaseAll = id => { for (const [r, h] of [...T.holders]) if (h === id) T.holders.delete(r); const a = T.agents.get(id); if (a) { a.held.clear(); a.waitFor = null; } };
  T.report = (id, x, z, moving) => { const a = T.agents.get(id); if (!a) return; a.x = x; a.z = z; a.moving = moving; };
  T.reset = () => { T.holders.clear(); T.agents.clear(); T.log = []; T.stats = { resolved: 0, recovered: 0, cycles: 0, stale: 0 }; };
  // ---------------------------------------------------------------- itinéraires (Dijkstra sur le graphe sol)
  T.nearest = (x, z, filter = () => true) => { let best = null, bd = Infinity; for (const n of T.nodes.values()) { if (!filter(n)) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } } return best; };
  T.path = (fromId, toId) => {
    const dist = new Map([[fromId, 0]]), prev = new Map(), open = new Set([fromId]);
    while (open.size) {
      let u = null, ud = Infinity; for (const n of open) { const d = dist.get(n); if (d < ud) { ud = d; u = n; } }
      open.delete(u); if (u === toId) break;
      for (const e of T.out.get(u) || []) { const nd = ud + e.len + (T.penalty?.get(e.to) || 0); if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, u); open.add(e.to); } }
    }
    if (!dist.has(toId)) return null;
    const out = [toId]; let c = toId; while (c !== fromId) { c = prev.get(c); out.unshift(c); } return out;
  };
  // ---------------------------------------------------------------- moniteur anti-deadlock
  /** Appelé ~1×/s. 1) purge des réservations orphelines ; 2) détection de cycles d'attente ; 3) agents immobiles > 5 s hors attente légitime. */
  T.monitor = (dt, hooks) => {
    for (const [r, h] of [...T.holders]) if (!T.agents.has(h)) { T.holders.delete(r); T.stats.stale++; }
    for (const a of T.agents.values()) {
      const moved = Math.hypot(a.x - a.lastX, a.z - a.lastZ) > 0.05; a.lastX = a.x; a.lastZ = a.z;
      a.stillT = moved || a.parked ? 0 : a.stillT + dt;
    }
    // cycles : A attend une ressource tenue par B, qui attend … A
    const seen = new Set();
    for (const a of T.agents.values()) {
      if (seen.has(a.id) || !a.waitFor) continue;
      const chain = []; let cur = a, guard = 0;
      while (cur && cur.waitFor && guard++ < 50) {
        if (chain.includes(cur.id)) {
          const cyc = chain.slice(chain.indexOf(cur.id)).map(id => T.agents.get(id));
          const victim = cyc.reduce((v, x) => x.prio < v.prio ? x : v, cyc[0]);
          T.stats.cycles++; T.stats.resolved++; T.log.push({ t: Date.now(), what: 'cycle', victim: victim.label, members: cyc.map(x => x.label) });
          hooks.yieldAgent(victim.id, 'deadlock: cycle');
          break;
        }
        chain.push(cur.id); seen.add(cur.id);
        const h = String(cur.waitFor).startsWith('AG:') ? +cur.waitFor.slice(3) : T.holders.get(cur.waitFor); cur = h !== undefined ? T.agents.get(h) : null;
      }
    }
    // immobiles sans raison légitime > 5 s (ou en attente d'un agent lui-même bloqué sans raison)
    for (const a of T.agents.values()) {
      if (a.stillT < T.STUCK_SEC) continue;
      const h = a.waitFor ? T.agents.get(String(a.waitFor).startsWith('AG:') ? +a.waitFor.slice(3) : T.holders.get(a.waitFor)) : null;
      const legit = a.legitWait && (!a.waitFor || (h && (h.moving || h.parked || h.legitWait)));
      if (legit) continue;
      T.stats.recovered++; T.log.push({ t: Date.now(), what: 'stuck', victim: a.label, waitFor: a.waitFor });
      a.stillT = 0; hooks.recover(a.id, a.waitFor ? `blocked on ${a.waitFor}` : 'no progress');
    }
    if (T.log.length > 60) T.log.splice(0, T.log.length - 60);
  };
  T.exportGraph = () => ({
    GroundNodes: [...T.nodes.values()].map(n => ({ Name: n.id, X: +n.x.toFixed(2), Z: +n.z.toFixed(2), Resource: n.res ?? '' })),
    GroundEdges: T.edges.map((e, i) => ({ Name: `GE_${i}`, From: e.from, To: e.to, Kind: e.kind, Length: +e.len.toFixed(2) })),
    AirsideNodes: T.airside.nodes.map(n => ({ Name: n.id, X: n.x, Z: n.z })),
    AirsideEdges: T.airside.edges.map((e, i) => ({ Name: `AE_${i}`, From: e.from, To: e.to, Kind: e.kind, Resources: e.res.join('|') })),
  });
  return T;
})();

// =============================================================================
// 9. SIMULATION ENGINE — horloge, vols, avions, voitures, passagers (Sims-like)
// =============================================================================

export { Traffic };
