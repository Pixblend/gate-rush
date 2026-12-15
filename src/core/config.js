// =============================================================================
// 1. CONFIG — règles globales (1 unité = 1 mètre)
// =============================================================================
const CONFIG = {
  grid: { cols: 18, rows: 9, cell: 1.55, origin: new THREE.Vector3(-12.4, 0.28, -4.5) },
  floorY: 0.28,
  groundY: 0.24,
  economy: {
    bankruptcyAt: -5000, baseUpkeepPerHour: 180, parkingFee: 15, landingFee: 320,
    taxPerPax: 45, vipTaxMult: 2.5, vipSpendMult: 3, fullPlaneBonus: 400, punctualityBonus: 600,
    delayPenaltyPerGameMin: 12, missedPaxPenalty: 60, refundRatio: 0.5, bailout: 15000,
    zombieBonk: 40, ufoRepelBonus: 300,
  },
  time: { gameMinPerSimSec: 2.4, startMinutes: 15 * 60 + 42,
    days: ['Monday, May 13', 'Tuesday, May 14', 'Wednesday, May 15', 'Thursday, May 16', 'Friday, May 17', 'Saturday, May 18', 'Sunday, May 19'] },
  flights: { normalWindowSec: 60, expressWindowSec: 46, divertedWindowSec: 66, spawnCutoffSec: 26, expressCutoffSec: 30, maxDelaySec: 14 },
  combo: { tiers: [{ at: 0, mult: 1 }, { at: 5, mult: 1.5 }, { at: 12, mult: 2 }, { at: 25, mult: 3 }], happyAt: 70, breakAt: 40 },
  pax: { baseSat: 78, walkSpeed: 2.6, panicSpeed: 4.4, queueDrain: 1.6, idleDrain: 0.45, vipDrainMult: 1.6,
    flow: ['checkin', 'security'],   // étapes obligatoires dans l'ordre (inverser pour sécurité avant check-in)
    minTimeForNeeds: 17, expressNeedsExtra: 12, maxInTerminal: 70, panicRadius: 4.5 },
  limits: { maxCars: 11 },
  plane: { scale: 2.0, doorOffset: 3.0, doorSide: 1.16, doorY: 1.5, bridgeX: 1.7 },   // avion ×2 : les passagers (1,3 m) passent la porte
  gates: { xs: [-28, -17, -6, 5, 16], standZ: -12.5, doorCells: [0, 2, 4, 11, 15], pushbackZ: -16.2 },
  // Pièces fixes ajoutées en agrandissant le hall vers l'est (colonnes 16-17)
  rooms: [{ type: 'toilets', gx: 16, gz: 0, rot: 3 }, { type: 'secroom', gx: 16, gz: 4, rot: 3 }, { type: 'closet', gx: 16, gz: 6, rot: 3 }],
  // RH : compétence (vitesse de travail), moral (baisse sous la charge, remonte au repos et avec les augmentations), démission sous quitAt
  hr: { trainCost: 250, trainGain: 0.1, raiseStep: 0.15, raiseMax: 2, raiseMorale: 18, quitAt: 12, xpPerTask: 0.003,
    moraleBusy: -0.06, moraleOnDuty: -0.01, moraleRest: 0.18, moralePayBonus: 0.06,
    names: ['Ada', 'Bruno', 'Chloé', 'Diego', 'Emma', 'Farid', 'Gina', 'Hugo', 'Inès', 'Jules', 'Kenji', 'Léa', 'Malik', 'Nora', 'Oscar', 'Paula', 'Quentin', 'Rosa', 'Sami', 'Tess', 'Ugo', 'Vera', 'Wen', 'Yasmine', 'Zoé'] },
  staff: { maxPerType: 12, walkSpeed: 2.4, slowMult: 2.2, boardGapStaffed: 0.25, boardGapUnstaffed: 1.5 },
  // Compagnies aériennes sous contrat (UE5 : DataTable DT_Airlines). RotationSec = un vol toutes les N s de simulation par avion.
  airlines: [
    { Name: 'pelican', Dests: ['Lisbon', 'Porto', 'Marseille', 'Naples', 'Seville', 'Bristol'], Label: 'Pelican Air', Code: 'PA', Icon: '🐦', Color: 0xf97316, Tagline: 'Low-cost: big loads, few VIPs', PaxMin: 6, PaxMax: 10, VipChance: 0.03, PlayChance: 0.18, Express: false, Fee: 220, RotationSec: 70, SignBonus: 400, BreakFee: 300, Requires: '' },
    { Name: 'island', Dests: ['Palma', 'Ibiza', 'Corfu', 'Malta', 'Madeira', 'Bastia'], Label: 'Island Hopper', Code: 'IH', Icon: '🏝️', Color: 0x10b981, Tagline: 'Small planes, quick turnarounds', PaxMin: 3, PaxMax: 6, VipChance: 0.05, PlayChance: 0.15, Express: false, Fee: 180, RotationSec: 60, SignBonus: 250, BreakFee: 200, Requires: '' },
    { Name: 'sunny', Dests: ['Tenerife', 'Antalya', 'Faro', 'Heraklion', 'Hurghada', 'Agadir'], Label: 'Sunny Holidays', Code: 'SH', Icon: '☀️', Color: 0xfacc15, Tagline: 'Families on holiday: kids everywhere', PaxMin: 7, PaxMax: 11, VipChance: 0.04, PlayChance: 0.55, Express: false, Fee: 300, RotationSec: 85, SignBonus: 600, BreakFee: 400, Requires: 'kidsplay' },
    { Name: 'polar', Dests: ['Paris CDG', 'Frankfurt', 'Zurich', 'Amsterdam', 'Brussels', 'London City'], Label: 'Polar Express', Code: 'PX', Icon: '⚡', Color: 0x38bdf8, Tagline: 'Business shuttles: tight, on-time slots', PaxMin: 4, PaxMax: 8, VipChance: 0.12, PlayChance: 0.05, Express: true, Fee: 420, RotationSec: 60, SignBonus: 800, BreakFee: 600, Requires: 'security:2' },
    { Name: 'azure', Dests: ['Dubai', 'New York JFK', 'Singapore', 'Tokyo Haneda', 'Doha', 'Geneva'], Label: 'Azure Wings', Code: 'AW', Icon: '👑', Color: 0xa855f7, Tagline: 'Premium: lots of VIPs, high fees', PaxMin: 4, PaxMax: 7, VipChance: 0.45, PlayChance: 0.08, Express: false, Fee: 520, RotationSec: 90, SignBonus: 1200, BreakFee: 900, Requires: 'viplounge' },
  ],
  // Effets du Business manager : frais par vol, prime de signature, gains de relation, patience en attente
  manager: { feeMult: 1.15, bonusMult: 1.25, relGainMult: 2, holdMult: 0.5 },
  contracts: { maxPlanes: 4, startRel: 70, holdWarnSec: 10, holdCancelSec: 40, cancelPenalty: 250, lateGraceSec: 4, relLate: -4, relOnTime: 2, relFull: 1, relCancel: -12, relHoldPerSec: -0.2, leaveAt: 20, turnaroundExtraSec: 18 },
  hygiene: { toiletWear: 4, dirtyAt: 40, litterChance: 0.55, litterMax: 40, litterRadius: 2.2, litterDrain: 0.8 },
};
const FRONT = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- utils
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
// Hasard de la SIMULATION : flux à graine (mulberry32), séparé du hasard cosmétique ci-dessus
// (rand/randi/pick : couleurs, nuages, pluie…). Le gameplay n'utilise que srand/srandi/spick,
// donc une même graine et les mêmes pas de temps donnent la même partie (tests, replays, réseau).
const SimRNG = {
  s: 1, fixed: null,   // fixed : graine imposée (tests) ; sinon une graine neuve par partie
  seed(n) { this.s = (n >>> 0) || 1; this.initial = this.s; return this.s; },
  next() { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; },
};
const srand = (a, b) => a + SimRNG.next() * (b - a);
const srandi = (a, b) => Math.floor(srand(a, b + 1));
const spick = arr => arr[Math.floor(SimRNG.next() * arr.length)];
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const fmt$ = n => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const elasticOut = p => p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
const easeInOut = p => p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
const lerpAngle = (a, b, t) => { const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI; return a + d * t; };
const yawChar = (dx, dz) => Math.atan2(dx, dz);   // personnages : face avant = +Z
const yawVeh = (dx, dz) => Math.atan2(-dz, dx);   // véhicules : nez = +X
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// Corps d'un agent (passager, voiture, personnel, déchet) : position + orientation, état de JEU.
// Le mesh n'est qu'une vue qui recopie le corps (render/views.js). UE5 : FTransform de l'acteur.
class Body { constructor(pos) { this.position = pos ? pos.clone() : new THREE.Vector3(); this.rotation = { x: 0, y: 0, z: 0 }; } }

