import * as THREE from "three";
import { bus } from "../core/EventBus.js";
import { Ped } from "./Actors.js";

const rand = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 步行戰鬥：玩家手槍（自動瞄準）／拳頭，敵方幫派 AI，車輛輾人。 */
export class Combat {
  constructor({ scene, world, fx, stats, fleet }) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.stats = stats;
    this.fleet = fleet;
    this.peds = [];
    this.cool = 0;
    this.firing = false;
  }

  spawn(team, x, z, opts = {}) {
    const p = new Ped(team, opts.hp ?? 60);
    p.teleport(x, z, Math.random() * 6.28);
    p.aggro = !!opts.aggro;
    p.aggroRange = opts.aggroRange ?? 38;
    p.keep = opts.melee ? 1.2 : rand(7, 11);
    p.range = opts.melee ? 1.6 : 17;
    p.tag = opts.tag ?? null; // 任務／地盤標記
    this.scene.add(p.group);
    this.peds.push(p);
    return p;
  }

  count(tag) {
    return this.peds.filter((p) => p.alive && (tag ? p.tag === tag : true)).length;
  }

  clear(tag) {
    for (let i = this.peds.length - 1; i >= 0; i--) {
      if (!tag || this.peds[i].tag === tag) {
        this.scene.remove(this.peds[i].group);
        this.peds.splice(i, 1);
      }
    }
  }

  _kill(p, by) {
    p.alive = false;
    this.scene.remove(p.group);
    const cash = Math.round(rand(40, 260));
    bus.emit("ped:killed", { ped: p, cash, by });
  }

  hurt(p, dmg, by = "player") {
    if (!p.alive) return;
    p.hp -= dmg;
    p.aggro = true;
    if (p.hp <= 0) this._kill(p, by);
  }

  /** 玩家（步行）攻擊 */
  playerAttack(dt, player, input) {
    this.cool -= dt;
    if (!input.held("fire") || this.cool > 0) return;
    const shootLv = this.stats.level("shooting");
    const strLv = this.stats.level("strength");

    // 找目標：前方錐形內最近敵人
    let target = null;
    let bd = 42;
    for (const p of this.peds) {
      if (!p.alive) continue;
      const dx = p.position.x - player.position.x;
      const dz = p.position.z - player.position.z;
      const d = Math.hypot(dx, dz);
      const ang = Math.abs(wrap(Math.atan2(dx, dz) - player.heading));
      if (d < bd && ang < 1.0) {
        bd = d;
        target = p;
      }
    }
    const from = new THREE.Vector3(player.position.x, 1.3, player.position.z);

    if (target && bd < 1.9) {
      // 近身出拳
      player.heading = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
      this.hurt(target, 14 * (1 + 0.08 * strLv));
      this.stats.gain("strength", 1.5);
      this.cool = 0.45;
      return;
    }
    this.cool = 0.28;
    if (target) {
      player.heading += wrap(Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z) - player.heading) * 0.8;
      const acc = Math.min(0.95, 0.6 + 0.04 * shootLv) - Math.max(0, bd - 20) * 0.01;
      const hit = Math.random() < acc;
      const to = new THREE.Vector3(target.position.x, 1.2, target.position.z);
      if (!hit) to.add(new THREE.Vector3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5)));
      this.fx.tracer(from, to);
      if (hit) {
        this.hurt(target, 24 * (1 + 0.06 * shootLv));
        this.stats.gain("shooting", 1);
      } else this.stats.gain("shooting", 0.3);
    } else {
      const to = from.clone().add(new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading)).multiplyScalar(40));
      this.fx.tracer(from, to);
    }
  }

  /** @param ctx {player, playerPos, playerVeh, airborne} */
  update(dt, ctx) {
    const pp = ctx.playerPos;
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (!p.alive) {
        this.peds.splice(i, 1);
        continue;
      }
      p.snapshot();
      const dx = pp.x - p.position.x;
      const dz = pp.z - p.position.z;
      const dist = Math.hypot(dx, dz);
      if (!p.aggro && dist < p.aggroRange) p.aggro = true;
      if (!p.tag && dist > 220) {
        this.scene.remove(p.group);
        this.peds.splice(i, 1);
        continue;
      }
      let speed = 0;
      if (p.aggro && !ctx.airborne) {
        p.heading = Math.atan2(dx, dz);
        if (dist > p.keep) speed = 4.8;
        p.cool -= dt;
        if (dist < p.range && p.cool <= 0) {
          p.cool = rand(0.8, 1.4);
          const melee = p.range < 3;
          const moving = ctx.playerVeh ? Math.abs(ctx.playerVeh.speed) > 12 : false;
          const chance = melee ? 0.8 : moving ? 0.18 : 0.5;
          if (Math.random() < chance) {
            if (!melee) this.fx.tracer(new THREE.Vector3(p.position.x, 1.3, p.position.z), new THREE.Vector3(pp.x, 1.1, pp.z), 0xff6a5a);
            if (ctx.playerVeh) ctx.playerVeh.damage?.(melee ? 3 : 2.5);
            else ctx.player.hurt(melee ? 6 : 7);
          }
        }
      }
      p.position.x += Math.sin(p.heading) * speed * dt;
      p.position.z += Math.cos(p.heading) * speed * dt;
      this.world.resolve(p.position, p.radius);
    }

    // 車輛輾人
    for (const v of this.fleet.list) {
      if (v.type !== "car" || Math.abs(v.speed) < 5) continue;
      for (const p of this.peds) {
        if (!p.alive) continue;
        if (Math.hypot(p.position.x - v.position.x, p.position.z - v.position.z) < v.radius + 0.4) {
          this.hurt(p, Math.abs(v.speed) * 5, v.occupied ? "player" : "ai");
          v.speed *= 0.9;
        }
      }
    }
  }

  interpolate(alpha) {
    for (const p of this.peds) p.interpolate(alpha);
  }
}
