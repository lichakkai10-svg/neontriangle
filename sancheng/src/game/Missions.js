import { bus } from "../core/EventBus.js";
import { MISSIONS } from "../data/missions.js";
import { Car } from "./Actors.js";
import { makeCtrl, navWaypoint, steerTo, unstick } from "../ai/Nav.js";

const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 資料驅動任務引擎（8 格 meta、可失敗重試）。 */
export class Missions {
  constructor({ combat, fleet, police, stats, scene }) {
    this.combat = combat;
    this.fleet = fleet;
    this.police = police;
    this.stats = stats;
    this.scene = scene;
    this.completed = new Set();
    this.active = null;
    this.step = 0;
    this.holdT = 0;
    this.timer = null;
    this.chasers = [];
    this.missionCar = null;
    this.stepInit = false;
    this.holdFrac = 0;
  }

  load(d) {
    this.completed = new Set(d?.completed ?? []);
  }

  toJSON() {
    return { completed: [...this.completed] };
  }

  /** 該地點可接嘅下一個任務 */
  availableAt(placeId) {
    return MISSIONS.find((m) => m.place === placeId && !this.completed.has(m.id) && m.requires.every((r) => this.completed.has(r)));
  }

  start(id) {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m || this.active) return false;
    this.active = m;
    this.step = 0;
    this.stepInit = false;
    this.holdT = 0;
    this.timer = null;
    bus.emit("mission:start", m);
    return true;
  }

  get current() {
    return this.active?.steps[this.step] ?? null;
  }

  /** 供 HUD／小地圖使用：{text, x,z,r, timer} */
  get objective() {
    const s = this.current;
    if (!s) return null;
    let x = s.x;
    let z = s.z;
    if (s.t === "kill") {
      const e = this.combat.peds.find((p) => p.alive && p.tag === "mission");
      if (e) {
        x = e.position.x;
        z = e.position.z;
      }
    }
    return { text: s.text, x, z, r: s.r ?? 4, timer: this.timer, title: this.active.title, count: s.t === "kill" ? this.combat.count("mission") : null };
  }

  _cleanup() {
    this.combat.clear("mission");
    for (const c of this.chasers) if (!c.occupied) this.fleet.remove(c);
    this.chasers = [];
    this.missionCar = null;
  }

  fail(reason) {
    if (!this.active) return;
    const m = this.active;
    this._cleanup();
    this.active = null;
    bus.emit("mission:fail", { mission: m, reason });
  }

  _complete() {
    const m = this.active;
    this._cleanup();
    this.active = null;
    this.completed.add(m.id);
    for (const [k, v] of Object.entries(m.reward.xp ?? {})) this.stats.gain(k, v);
    this.stats.addRespect(m.reward.respect ?? 0);
    bus.emit("mission:done", { mission: m, reward: m.reward });
  }

  _enter(s, ctx) {
    this.stepInit = true;
    if (s.t === "kill") {
      for (const [x, z] of s.spawn) this.combat.spawn(s.team, x, z, { hp: s.hp, aggro: true, tag: "mission", aggroRange: 80 });
    }
    if (s.t === "driveTo") {
      this.timer = s.time;
      if (s.car) {
        const car = new Car({ color: 0x15151a, kind: "sedan" });
        car.teleport(s.car.x, s.car.z, s.car.heading);
        this.fleet.add(car);
        this.missionCar = car;
      }
      for (let i = 0; i < (s.chasers ?? 0); i++) {
        const c = new Car({ color: 0x0c0c0c, kind: "suv" });
        c.ctrl = makeCtrl();
        c.chaser = { nav: {} };
        c.speedCap = 34;
        const base = s.car ?? ctx.playerPos;
        c.teleport(base.x + (i - 1) * 6, base.z + 40 + i * 14, Math.PI);
        this.fleet.add(c);
        this.chasers.push(c);
      }
      if (s.heat) this.police.addHeat(s.heat, "mission");
    }
  }

  /** @param ctx {playerPos, playerVeh, onFoot, useHeld, dead} */
  update(dt, ctx) {
    if (!this.active) return;
    const s = this.current;
    if (!s) return;
    if (ctx.dead) return this.fail("掛咗");
    if (!this.stepInit) this._enter(s, ctx);

    // 追兵 AI
    for (const c of this.chasers) {
      if (c.wrecked || c.occupied) continue;
      const d = dist2d(c.position, ctx.playerPos);
      const goal = d < 28 ? { x: ctx.playerPos.x, z: ctx.playerPos.z } : navWaypoint(c.position, ctx.playerPos, c.heading);
      steerTo(c, c.ctrl, goal, 1, dt);
      unstick(c, c.ctrl, c.chaser.nav, dt);
    }

    switch (s.t) {
      case "goto":
        if ((!s.foot || ctx.onFoot) && dist2d(ctx.playerPos, s) < s.r) this._next();
        break;
      case "hold":
        if (dist2d(ctx.playerPos, s) < s.r && ctx.useHeld) this.holdT += dt;
        else this.holdT = Math.max(0, this.holdT - dt);
        this.holdFrac = this.holdT / s.secs;
        if (this.holdT >= s.secs) this._next();
        break;
      case "kill":
        if (this.combat.count("mission") === 0) this._next();
        break;
      case "driveTo": {
        this.timer -= dt;
        if (this.timer <= 0) return this.fail("超時");
        if (this.missionCar?.wrecked && ctx.playerVeh !== this.missionCar) return this.fail("座駕報廢");
        if (ctx.playerVeh?.type === "car" && dist2d(ctx.playerPos, s) < s.r) this._next();
        break;
      }
    }
  }

  _next() {
    this.step++;
    this.stepInit = false;
    this.holdT = 0;
    this.holdFrac = 0;
    bus.emit("mission:step", this.step);
    if (this.step >= this.active.steps.length) this._complete();
  }
}
