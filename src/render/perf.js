// =============================================================================
// 15. PRÉFÉRENCES (sauvegardées dans le navigateur) + MENU PRINCIPAL
// =============================================================================
// Niveaux de performance (Settings › Performance) — Low vise les vieux Mac (Intel HD 4000 / GT 650M)
const PERF = {
  TIERS: {
    low:    { pr: () => Math.min(devicePixelRatio, 1) * 0.8, shadow: 0,    soft: false, bloom: false, msaa: 0, tiltN: 6,  trees: 0.4,  lights: false, fpsCap: 30, label: 'Low' },
    medium: { pr: () => Math.min(devicePixelRatio, 1),       shadow: 1024, soft: false, bloom: true,  msaa: 2, tiltN: 10, trees: 0.75, lights: true,  fpsCap: 0,  label: 'Mid' },
    high:   { pr: () => Math.min(devicePixelRatio, 2),       shadow: 4096, soft: true,  bloom: true,  msaa: 4, tiltN: 16, trees: 1,    lights: true,  fpsCap: 0,  label: 'High' },
  },
  tier: null, fpsCap: 0, lastDraw: 0, n: 0, t0: 0, fps: 60, slowFor: 0, warned: false,
  apply(key) {
    const T = this.TIERS[key] || this.TIERS.medium; if (this.tier === key) return; this.tier = key;
    const pr = T.pr(); if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); resize(); }
    sun.castShadow = T.shadow > 0;
    if (T.shadow && sun.shadow.mapSize.x !== T.shadow) { sun.shadow.mapSize.set(T.shadow, T.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    const type = T.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.type !== type || renderer.shadowMap.enabled !== T.shadow > 0) {
      renderer.shadowMap.type = type; renderer.shadowMap.enabled = T.shadow > 0;
      scene.traverse(o => { const ms = o.material ? [].concat(o.material) : []; ms.forEach(m => m.needsUpdate = true); });
    }
    contact.enabled = T.bloom;
    bloomPass.enabled = T.bloom; tiltPass.uniforms.uN.value = T.tiltN;
    [composer.renderTarget1, composer.renderTarget2].forEach(rt => { if (rt && rt.samples !== T.msaa) { rt.samples = T.msaa; rt.dispose(); } });
    if (WORLD.treeMesh) WORLD.treeMesh.count = Math.floor(WORLD.treeMax * T.trees / 2) * 2;
    WORLD.pointLightsOK = T.lights; WORLD.night = -1; WORLD.setNight?.(State.nightW || 0);
    this.fpsCap = T.fpsCap; this.slowFor = 0;
    document.querySelectorAll('.perf-opt').forEach(b => b.classList.toggle('on', b.dataset.q === key));
  },
  /** Mesure les FPS ; propose le niveau Low si le jeu rame longtemps */
  sample(now) {
    this.n++; if (!this.t0) this.t0 = now;
    if (now - this.t0 < 1000) return;
    this.fps = this.n * 1000 / (now - this.t0); this.n = 0; this.t0 = now;
    const el = document.getElementById('perf-fps'); if (el) el.textContent = Math.round(this.fps) + ' fps';
    if (!Menu.started || document.hidden) return;
    this.slowFor = this.fps < 24 && this.tier !== 'low' ? this.slowFor + 1 : 0;
    if (this.slowFor >= 8 && !this.warned) { this.warned = true; UI.feed('⚡', 'The game is running slowly: switch Performance to Low in Settings', 'warn', { prefs: true }); }
  },
  /** Premier lancement : vieux GPU détectés → Low d'office */
  guess() {
    try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/HD Graphics (3000|4000|5000|5100|5200|6000)|Iris( Pro)? (Graphics )?(5100|5200|6100)|GeForce (GT|GTX) ?[3-7]\d\dM|Radeon (HD|Pro) ?[4-6]\d\d\dM|SwiftShader|llvmpipe/i.test(name)) return 'low';
    } catch (e) {}
    return 'medium';
  },
};
// Keep the minimap, tutorial and time controls usable on laptop displays.
function fitHUD(requested) {
  const supportedWidth = innerWidth > 1580 ? 1580 : innerWidth > 1380 ? 1380 : innerWidth > 1220 ? 1220 : 1160;
  UI.$('hud').style.zoom = Math.min(+requested, innerWidth / supportedWidth, innerHeight / 735);
}
addEventListener('resize', () => fitHUD(Prefs.data.uiScale));
