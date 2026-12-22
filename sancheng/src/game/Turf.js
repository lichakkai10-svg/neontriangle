import { bus } from "../core/EventBus.js";
import { PLACES, GANGS } from "../data/places.js";

export const PLAYER_COLOR = 0x40ff80;
const HOLD_SECS = 3;
const WAVES = 3;
const INCOME_EVERY = 60; // 秒
const INCOME_PER_TURF = 300;

/** 幫派地盤：噴漆佔領 → 三波幫派戰 → 被動收入。 */
export class Turf {
  constructor({ combat, view }) {
    this.combat = combat;
    this.view = view;
    this.turfs = PLACES.filter((p) => p.kind === "turf");
    this.owner = Object.fromEntries(this.turfs.map((t) => [t.id, t.gang])); // gang id 或 "player"
    this.hold = 0;
    this.holdFrac = 0;
    this.war = null;
    this.incomeT = 0;
    this._applyColors();
  }

  load(d) {
    if (d?.owner) for (const t of this.turfs) if (d.owner[t.id]) this.owner[t.id] = d.owner[t.id];
    this._applyColors();
  }

  toJSON() {
    return { owner: { ...this.owner } };
  }

  reset() {
    this.cancelWar("reset");
    for (const t of this.turfs) this.owner[t.id] = t.gang;
    this.incomeT = 0;
    this._applyColors();
  }

  get playerCount() {
    return Object.values(this.owner).filter((o) => o === "player").length;
  }

  _applyColors() {
    for (const t of this.turfs) this.view.setTurfOwner(t.id, this.owner[t.id] === "player" ? PLAYER_COLOR : GANGS[t.gang].color);
  }

  at(pos) {
    return this.turfs.find((t) => Math.hypot(pos.x - t.x, pos.z - t.z) < t.r);
  }

  cancelWar(reason) {
    if (!this.war) return;
    this.combat.clear("turf");
    this.war = null;
    bus.emit("turf:warEnd", { won: false, reason });
  }

  _spawnWave() {
    const t = this.war.turf;
    const n = 2 + this.war.wave;
    const gang = GANGS[t.gang];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      this.combat.spawn(gang.name, t.x + Math.sin(a) * (t.r + 8), t.z + Math.cos(a) * (t.r + 8), {
        hp: 45 + 12 * this.war.wave,
        aggro: true,
        aggroRange: 100,
        tag: "turf",
        melee: i % 3 === 2,
      });
    }
    bus.emit("turf:wave", { wave: this.war.wave, total: WAVES, count: n });
  }

  /** @param ctx {playerPos, onFoot, useHeld, dead, blocked} */
  update(dt, ctx) {
    // 收租
    if (this.playerCount > 0) {
      this.incomeT += dt;
      if (this.incomeT >= INCOME_EVERY) {
        this.incomeT = 0;
        bus.emit("turf:income", this.playerCount * INCOME_PER_TURF);
      }
    }

    const t = this.at(ctx.playerPos);
    this.current = t ?? null;

    if (this.war) {
      const w = this.war;
      if (ctx.dead) return this.cancelWar("掛咗");
      if (Math.hypot(ctx.playerPos.x - w.turf.x, ctx.playerPos.z - w.turf.z) > w.turf.r + 60) return this.cancelWar("離開地盤");
      if (this.combat.count("turf") === 0) {
        if (w.wave >= WAVES) {
          this.owner[w.turf.id] = "player";
          this._applyColors();
          this.war = null;
          bus.emit("turf:warEnd", { won: true, turf: w.turf });
        } else {
          w.wave++;
          this._spawnWave();
        }
      }
      this.hold = 0;
      this.holdFrac = 0;
      return;
    }

    const capturable = t && this.owner[t.id] !== "player" && ctx.onFoot && !ctx.blocked;
    if (capturable && ctx.useHeld) {
      this.hold += dt;
      if (this.hold >= HOLD_SECS) {
        this.hold = 0;
        this.war = { turf: t, wave: 1 };
        this._spawnWave();
        bus.emit("turf:warStart", t);
      }
    } else this.hold = Math.max(0, this.hold - dt * 2);
    this.holdFrac = this.hold / HOLD_SECS;
  }
}
