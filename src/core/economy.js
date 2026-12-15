// =============================================================================
// 7. ECONOMY MANAGER + COMBO SYSTEM
// =============================================================================
class EconomyManager {
  reset(start) { this.money = start; this.start = start; this.ledger = { flights: 0, shops: 0, parking: 0, bonuses: 0, upkeep: 0, wages: 0, penalties: 0 }; this.hourIncome = 0; this.lastHourNet = 0; this.history = [{ h: 0, money: start, net: 0 }]; this.hourN = 0; }
  earn(cat, amount, pos, kind = 'gain') {
    amount = Math.round(amount); if (amount <= 0) return 0;
    this.money += amount; this.ledger[cat] += amount; this.hourIncome += amount;
    if (pos) Bus.emit('float', pos, '+' + fmt$(amount), kind); return amount;
  }
  spend(cat, amount, pos, label = '') {
    amount = Math.round(amount); if (amount <= 0) return 0;
    this.money -= amount; this.ledger[cat] += amount; if (cat !== 'upkeep' && cat !== 'wages') this.hourIncome -= amount;
    if (pos) Bus.emit('float', pos, '-' + fmt$(amount) + (label ? ' ' + label : ''), 'loss'); return amount;
  }
  canAfford(n) { return this.money >= n; }
  buildingUpkeep() { let u = CONFIG.economy.baseUpkeepPerHour; for (const it of Grid.items.values()) u += it.def.UpkeepPerHour; return u; }
  upkeepRate() { return this.buildingUpkeep() + Staff.wages(); }
  onHour() {
    const b = this.buildingUpkeep(), w = Staff.wages(); this.spend('upkeep', b); this.spend('wages', w);
    this.lastHourNet = this.hourIncome - b - w; this.hourIncome = 0;
    this.history.push({ h: ++this.hourN, money: Math.round(this.money), net: Math.round(this.lastHourNet), clock: Sim.clockMin, day: Sim.day }); if (this.history.length > 240) this.history.shift();
    return b + w;
  }
  get net() { const L = this.ledger; return L.flights + L.shops + L.parking + L.bonuses - L.upkeep - L.wages - L.penalties; }
}
const Eco = new EconomyManager();

const Combo = {
  count: 0, tier: 0, best: 0,
  get mult() { return CONFIG.combo.tiers[this.tier].mult; },
  reset() { this.count = 0; this.tier = 0; this.best = 0; Bus.emit('combo', false); },
  hit() {
    this.count++; this.best = Math.max(this.best, this.count);
    const tiers = CONFIG.combo.tiers; let t = 0; tiers.forEach((tt, i) => { if (this.count >= tt.at) t = i; });
    const up = t > this.tier; this.tier = t;
    if (up) { Bus.emit('sfx', 'chime', t); Bus.emit('feed', '🔥', `Combo ×${this.mult}! Revenue boosted`, 'gold'); Bus.emit('banner', `🔥 COMBO ×${this.mult}`, `${this.count} happy passengers in a row`, 1400); }
    Bus.emit('combo', up);
  },
  break(reason) {
    if (this.count >= 3) { Bus.emit('feed', '💔', `Combo broken (${reason})`, 'bad'); Bus.emit('shake', 'ui-combo'); }
    this.count = 0; this.tier = 0; Bus.emit('combo', false);
  },
};

