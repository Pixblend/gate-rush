// =============================================================================
// LUMIÈRE ET AMBIANCE — soleil, ciel, brouillard, mer, exposition, bloom, nuit.
//     Mélange jour / orage (Events.storm.w) / nuit (State.night, transition ~1,5 s).
//     Purement visuel. UE5 : Sky Atmosphere + Directional Light + Post Process Volume.
// =============================================================================
const Environment = {
  update(dt) {
    const w = Events.storm.w;
    State.nightW = lerp(State.nightW, State.night ? 1 : 0, Math.min(1, dt * 1.6)); if (Math.abs(State.nightW - (State.night ? 1 : 0)) < 0.002) State.nightW = State.night ? 1 : 0;
    const n = State.nightW, flash = Events.modules.get('storm')?.view.flash ?? 0;
    sun.intensity = lerp(lerp(LIGHT.sun, 0.55, w), 0.7, n); sun.color.copy(COLORS.sunClear).lerp(COLORS.sunStorm, w).lerp(COLORS.moon, n);
    rim.intensity = lerp(0.58, 0.28, n);
    const U = WORLD.sky.material.uniforms;
    U.top.value.copy(COLORS.skyTop).lerp(COLORS.skyTopS, w).lerp(COLORS.skyTopN, n); U.mid.value.copy(COLORS.skyMid).lerp(COLORS.skyMidS, w).lerp(COLORS.skyMidN, n); U.bot.value.copy(COLORS.skyBot).lerp(COLORS.skyBotS, w).lerp(COLORS.skyBotN, n);
    hemi.intensity = lerp(lerp(LIGHT.hemi, 0.45, w), 0.32, n) + flash * 2.2;
    scene.background.copy(COLORS.skyClear).lerp(COLORS.skyStorm, w).lerp(COLORS.skyNight, n);
    scene.fog.color.copy(COLORS.fogClear).lerp(COLORS.fogStorm, w).lerp(COLORS.fogNight, n); scene.fog.density = lerp(lerp(LIGHT.fog, LIGHT.fogStorm, w), LIGHT.fogNight, n * (1 - w));
    WORLD.waterMat.color.copy(COLORS.waterClear).lerp(COLORS.waterStorm, w).lerp(COLORS.waterNight, n);
    renderer.toneMappingExposure = lerp(.9,1.03,n);
    scene.environment = n > 0.5 ? ENV.night : w > 0.5 ? ENV.storm : ENV.day;
    // Protect the ivory facade and aircraft paint from broad daylight bloom.
    bloomPass.strength = lerp(.16,.29,n); bloomPass.threshold = lerp(1.22,.93,n);
    WORLD.setNight(n);
  },
};
