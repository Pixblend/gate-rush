// Runs the simulation core in Node, without a browser, WebGL or any mesh:
//   node tests/node_sim.mjs [mode] [seed] [seconds]
// It loads the same src/core and src/modes files as the game (rules only), the JSON tables and
// layout.json, plays the scenario in fixed steps and prints a JSON summary. This is the shape a
// game server takes: the same rules as the web and Unreal clients, no rendering.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = f => readFileSync(root + f, 'utf8');
const CORE = ['core/bus.js', 'core/clock.js', 'core/config.js', 'core/layout.js', 'core/grid.js', 'core/economy.js',
  'core/Traffic.js', 'core/sim.js', 'core/flights.js', 'core/passengers.js', 'core/staff.js', 'core/ground.js',
  'core/contracts.js', 'modes/director.js', 'modes/zombies.js', 'modes/ufo.js', 'modes/storm.js', 'modes/rush.js',
  'modes/scenario.js', 'story/text.js', 'story/personas.js', 'story/crises.js', 'story/gazette.js'];

export function createCore() {
  const ctx = vm.createContext({ console, Math, JSON, Map, Set, Object, Array, Number, String, Date, Promise });
  vm.runInContext(read('vendor/three-r160.js') + '\n;globalThis.THREE = __T.THREE;', ctx);   // Vector3 et MathUtils seulement
  const rows = n => JSON.parse(read(n));
  ctx.CATALOG_ROWS = rows('catalog.json'); ctx.SCENARIO_ROWS = rows('scenarios.json'); ctx.LAYOUT_DATA = rows('layout.json');
  ctx.PERSONA_ROWS = rows('personas.json'); ctx.STORY_ROWS = rows('stories.json'); ctx.CRISIS_ROWS = rows('crises.json');
  const code = [
    'const CATALOG = Object.fromEntries(CATALOG_ROWS.map(r => [r.Name, r]));',
    'const SCENARIOS = Object.fromEntries(SCENARIO_ROWS.map(r => [r.Name, r]));',
    'const Views = { kinds: {} };   // pas de vues : aucun mesh, aucune bulle',
    ...CORE.map(f => read('src/' + f).replace(/^export \{[^}]*\};?$/m, '')),
    '({ Sim, Eco, Events, Scenario, SimRNG, Clock, Staff, Grid, Bus, Traffic, Story, Crises })',
  ].join('\n');
  return vm.runInContext(code, ctx, { filename: 'gate-rush-core.js' });
}

export function play(mode = 'standard', seed = 7, seconds = 150) {
  const G = createCore();
  G.SimRNG.fixed = seed; G.Scenario.start(mode); if (G.Scenario.def.EmptyTerminal) G.Sim.starterLayout();   // Normal démarre vide
  const step = h => { if (G.Sim.halted) return; G.Sim.update(h); G.Events.update(h); G.Scenario.update(h); G.Story.update(h); };
  for (let t = 0; t < seconds; t += 0.05) G.Clock.advance(0.05, 1, step);
  return { mode, seed, steps: G.Clock.steps, time: +G.Sim.time.toFixed(3), stats: G.Sim.stats, money: Math.round(G.Eco.money), crises: G.Crises.handled + G.Crises.failed,
    passengers: G.Sim.passengers.map(p => [p.state, p.body.position.x.toFixed(3), p.body.position.z.toFixed(3)]) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [mode, seed, seconds] = process.argv.slice(2);
  const a = play(mode, +(seed ?? 7), +(seconds ?? 150)), b = play(mode, +(seed ?? 7), +(seconds ?? 150));
  if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('Not reproducible'); process.exit(1); }
  if (a.mode !== 'tutorial' && !(a.stats.boarded > 0)) { console.error('No passenger boarded', a.stats); process.exit(1); }
  console.log(JSON.stringify({ ...a, passengers: a.passengers.length }));
}
