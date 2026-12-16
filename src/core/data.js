// =============================================================================
// 0. DATA LOADER — catalog.json & scenarios.json (rows = UE5 DataTable rows)
// =============================================================================
async function loadTable(url, embeddedId) {
  try {
    if (location.protocol.startsWith('http')) {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2000);
      const r = await fetch(url, { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
      if (r.ok) { const data = await r.json(); if (Array.isArray(data) && data.length) {
        // fichier externe plus ancien que le build : on complète avec les lignes embarquées manquantes
        try { const emb = JSON.parse(document.getElementById(embeddedId).textContent), have = new Set(data.map(d => d.Name)); emb.forEach(e => { if (!have.has(e.Name)) data.push(e); }); } catch (e) { /* pas de données embarquées */ }
        return data; } }
    }
  } catch (e) { /* fallback below */ }
  return JSON.parse(document.getElementById(embeddedId).textContent);
}
const CATALOG_ROWS = await loadTable('catalog.json', 'catalog-data');
const SCENARIO_ROWS = await loadTable('scenarios.json', 'scenarios-data');
const LAYOUT_DATA = JSON.parse(document.getElementById('layout-data').textContent);
// Histoires (écrites à la main, aucun LLM) : personnalités, phrases et crises
const PERSONA_ROWS = await loadTable('personas.json', 'personas-data');
const STORY_ROWS = await loadTable('stories.json', 'stories-data');
const CRISIS_ROWS = await loadTable('crises.json', 'crises-data');
const CATALOG = Object.fromEntries(CATALOG_ROWS.map(r => [r.Name, r]));
const SCENARIOS = Object.fromEntries(SCENARIO_ROWS.map(r => [r.Name, r]));

