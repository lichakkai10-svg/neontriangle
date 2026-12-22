import { bus } from "../core/EventBus.js";

export const SKILLS = {
  driving: "駕駛",
  stamina: "體力",
  strength: "力量",
  shooting: "槍法",
  flying: "飛行",
};

const MAX_LEVEL = 10;
const levelOf = (xp) => Math.min(MAX_LEVEL, Math.floor(Math.sqrt(xp / 12)));
const xpFor = (lv) => lv * lv * 12;

/** GTA SA 式「用就升」屬性成長。 */
export class Stats {
  constructor(data) {
    this.xp = Object.fromEntries(Object.keys(SKILLS).map((k) => [k, 0]));
    this.respect = 0;
    if (data) this.load(data);
  }

  load(d) {
    for (const k of Object.keys(this.xp)) this.xp[k] = d.xp?.[k] ?? 0;
    this.respect = d.respect ?? 0;
  }

  toJSON() {
    return { xp: { ...this.xp }, respect: this.respect };
  }

  level(skill) {
    return levelOf(this.xp[skill]);
  }

  /** 0..1：到下一級的進度 */
  progress(skill) {
    const lv = this.level(skill);
    if (lv >= MAX_LEVEL) return 1;
    const a = xpFor(lv);
    const b = xpFor(lv + 1);
    return (this.xp[skill] - a) / (b - a);
  }

  gain(skill, amount) {
    if (amount <= 0) return;
    const before = this.level(skill);
    this.xp[skill] += amount;
    const after = this.level(skill);
    if (after > before) bus.emit("stat:levelup", { skill, name: SKILLS[skill], level: after });
  }

  addRespect(n) {
    this.respect += n;
    bus.emit("respect:change", this.respect);
  }
}
