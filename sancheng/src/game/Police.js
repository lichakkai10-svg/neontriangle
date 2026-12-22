import { bus } from "../core/EventBus.js";
import { Car } from "./Actors.js";
import { makeCtrl, navWaypoint, steerTo, unstick } from "../ai/Nav.js";
import { snapRoad, WORLD_HALF } from "./World.js";

export const STAR_THRESHOLDS = [10, 25, 45, 65, 85];
const CARS_FOR_STARS = [0, 1, 2, 3, 5, 7];

const rand = (a, b) => a + Math.random() * (b - a);

/** 熱度 → 通緝級（1–5）；警車追捕、撞擊、甩警。 */
export class Police {
  constructor(fleet) {
    this.fleet = fleet;
    this.heat = 0;
    this.stars = 0;
    this.cars = [];
    this.unseen = 0;
    this.bustTimer = 0;
    this.hitCool = 0;
  }

  static starsFor(heat) {
    return STAR_THRESHOLDS.filter((t) => heat >= t).length;
  }

  addHeat(n, reason = "") {
    if (n <= 0) return;
    this.heat = Math.min(100, this.heat + n);
    this._sync(reason);
  }

  /** 直接降星（噴漆／換車） */
  reduceStars(n) {
    const target = Math.max(0, this.stars - n);
    this.heat = target === 0 ? 0 : STAR_THRESHOLDS[target - 1];
    this._sync("reduce");
  }

  clear() {
    this.heat = 0;
    this._sync("clear");
    this._despawn(true);
  }

  _sync(reason) {
    const s = Police.starsFor(this.heat);
    if (s !== this.stars) {
      this.stars = s;
      bus.emit("wanted:change", { stars: s, heat: this.heat, reason });
    }
  }

  _despawn(all) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (all || c.occupied) {
        this.fleet.remove(c);
        this.cars.splice(i, 1);
      }
    }
  }

  _spawn(playerPos) {
    const car = new Car({ color: 0xf2f2f2, kind: "police" });
    car.ctrl = makeCtrl();
    car.police = { nav: {}, born: 0 };
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = rand(100, 150);
      let x = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, playerPos.x + Math.sin(a) * d));
      let z = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, playerPos.z + Math.cos(a) * d));
      if (Math.random() < 0.5) x = snapRoad(x);
      else z = snapRoad(z);
      if (Math.hypot(x - playerPos.x, z - playerPos.z) < 80) continue;
      car.teleport(x, z, Math.atan2(playerPos.x - x, playerPos.z - z));
      break;
    }
    this.fleet.add(car);
    this.cars.push(car);
  }

  /** @param ctx {playerPos, onFoot, playerSpeed, player} */
  update(dt, ctx) {
    this.hitCool = Math.max(0, this.hitCool - dt);
    const pp = ctx.playerPos;

    // 清理損毀／太遠嘅警車
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const d = Math.hypot(c.position.x - pp.x, c.position.z - pp.z);
      c.police.born += dt;
      if ((c.wrecked && c.police.born > 6) || (this.stars === 0 && d > 60) || d > 320) {
        if (!c.occupied) this.fleet.remove(c);
        this.cars.splice(i, 1);
      }
    }

    if (this.stars === 0) {
      this.unseen = 0;
      return;
    }

    // 補足警車
    const want = CARS_FOR_STARS[this.stars];
    const alive = this.cars.filter((c) => !c.wrecked).length;
    if (alive < want && Math.random() < dt * 0.8) this._spawn(pp);

    // 追捕 AI
    let nearest = Infinity;
    for (const c of this.cars) {
      if (c.wrecked || c.occupied) continue;
      const dx = pp.x - c.position.x;
      const dz = pp.z - c.position.z;
      const dist = Math.hypot(dx, dz);
      nearest = Math.min(nearest, dist);
      c.speedCap = this.stars <= 2 ? 29 : this.stars === 3 ? 35 : 44;
      const goal = dist < 30 ? { x: pp.x, z: pp.z } : navWaypoint(c.position, pp, c.heading);
      steerTo(c, c.ctrl, goal, 1, dt);
      // 近身時唔好衝過頭：步行玩家附近減速
      if (ctx.onFoot && dist < 7) {
        c.ctrl.axisY *= 0.2;
        c.ctrl.brake = dist < 4;
      }
      unstick(c, c.ctrl, c.police.nav, dt);

    }

    // 甩警：離開警察視線一段時間 → 熱度下降
    if (nearest > 75) this.unseen += dt;
    else this.unseen = 0;
    if (this.unseen > 5) this.heat = Math.max(0, this.heat - 7 * dt);
    else if (nearest > 30) this.heat = Math.max(0, this.heat - 0.25 * dt);
    this._sync("decay");

    // 被捕：步行（或停車）被警察貼身
    const stopped = ctx.onFoot || ctx.playerSpeed < 2;
    if (stopped && nearest < 6) this.bustTimer += dt;
    else this.bustTimer = Math.max(0, this.bustTimer - dt * 2);
    if (this.bustTimer > 2.8) {
      this.bustTimer = 0;
      bus.emit("player:busted");
    }
  }
}
