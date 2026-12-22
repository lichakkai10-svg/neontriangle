import { Car } from "./Actors.js";
import { makeCtrl, steerTo, unstick } from "../ai/Nav.js";
import { WORLD_HALF, BLOCK, leftHandAt } from "./World.js";

const COLORS = [0xe7e7e7, 0xc0392b, 0x2e86c1, 0xf1c40f, 0x7f8c8d, 0x27ae60, 0xd35400, 0x34495e];
const LANE = 3.5;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const inBounds = (v) => v >= -WORLD_HALF - 1 && v <= WORLD_HALF + 1;

/**
 * 環境車流：沿路網行駛、路口隨機轉彎。
 * 港澳（x<80）靠左行駛，台灣靠右行駛。
 */
export class Traffic {
  constructor(fleet, count = 16) {
    this.fleet = fleet;
    this.count = count;
    this.cars = [];
  }

  init(playerPos) {
    for (let i = 0; i < this.count; i++) this._spawn(playerPos);
  }

  _spawn(playerPos) {
    const r = Math.random();
    const kind = r < 0.28 ? "taxi" : r < 0.42 ? "minibus" : r < 0.56 ? "suv" : "civ";
    const color = kind === "taxi" ? 0xc21e28 : kind === "minibus" ? 0xf2eedc : pick(COLORS);
    const car = new Car({ color, kind });
    car.ctrl = makeCtrl();
    car.speedCap = rand(11, 16);
    const st = { axis: Math.random() < 0.5 ? "z" : "x", dir: Math.random() < 0.5 ? 1 : -1, line: 0, along: 0, decided: null, nav: {}, born: 0 };
    for (let tries = 0; tries < 20; tries++) {
      st.line = Math.floor(rand(0, 9)) * BLOCK - WORLD_HALF;
      st.along = rand(-WORLD_HALF + 20, WORLD_HALF - 20);
      const p = this._world(st, st.along);
      if (!playerPos || Math.hypot(p.x - playerPos.x, p.z - playerPos.z) > 90) break;
    }
    const p = this._world(st, st.along);
    car.teleport(p.x, p.z, this._heading(st));
    car.speed = 6;
    car.traffic = st;
    this.fleet.add(car);
    this.cars.push(car);
    return car;
  }

  _heading(st) {
    return st.axis === "z" ? (st.dir > 0 ? 0 : Math.PI) : st.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  /** 沿軸座標 → 世界座標（含車道偏移） */
  _world(st, along) {
    if (st.axis === "z") {
      const x = st.line;
      const left = leftHandAt(x);
      return { x: x + (left ? st.dir : -st.dir) * LANE, z: along };
    }
    const left = leftHandAt(along);
    return { x: along, z: st.line + (left ? -st.dir : st.dir) * LANE };
  }

  update(dt, playerPos) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      const st = car.traffic;
      // 被搶走／損毀 → 移出並補一架
      if (car.occupied || !car.ctrl || car.wrecked) {
        if (car.wrecked) {
          st.born += dt;
          if (st.born < 12 && !car.occupied) continue;
        }
        this.cars.splice(i, 1);
        if (!car.occupied) this.fleet.remove(car);
        this._spawn(playerPos);
        continue;
      }
      const dPlayer = Math.hypot(car.position.x - playerPos.x, car.position.z - playerPos.z);
      if (dPlayer > 260) {
        this.cars.splice(i, 1);
        this.fleet.remove(car);
        this._spawn(playerPos);
        continue;
      }
      this._drive(car, st, dt);
    }
  }

  _drive(car, st, dt) {
    const along = st.axis === "z" ? car.position.z : car.position.x;
    // 下一個路口
    const rel = (along + WORLD_HALF) / BLOCK;
    const nextCross = (st.dir > 0 ? Math.floor(rel + 1e-6) + 1 : Math.ceil(rel - 1e-6) - 1) * BLOCK - WORLD_HALF;
    const dist = Math.abs(nextCross - along);

    if (dist < 14 && st.decided !== nextCross) {
      st.decided = nextCross;
      const options = [];
      if (inBounds(nextCross + st.dir * BLOCK)) options.push({ straight: true }, { straight: true }, { straight: true });
      for (const d2 of [-1, 1]) {
        if (inBounds(st.line + d2 * BLOCK)) options.push({ axis: st.axis === "z" ? "x" : "z", dir: d2 });
      }
      st.pending = options.length ? pick(options) : { axis: st.axis, dir: -st.dir, uturn: true };
      if (st.pending.straight) st.pending = null;
    }
    if (st.pending && dist < 4) {
      // 轉入新道路：新道路固定座標 = 路口座標
      const newLine = nextCross;
      st.axis = st.pending.axis;
      st.dir = st.pending.dir;
      st.line = newLine;
      st.pending = null;
      st.decided = null;
    }

    const turning = !!st.pending && dist < 14;
    car.speedCap = turning ? 7 : st.cruise ?? (st.cruise = rand(11, 16));

    const curAlong = st.axis === "z" ? car.position.z : car.position.x;
    const goal = this._world(st, curAlong + st.dir * 14);
    const ctrl = car.ctrl;
    steerTo(car, ctrl, goal, 1, dt);

    // 前方有車／行人 → 煞停
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    for (const v of this.fleet.list) {
      if (v === car || v.type === "air") continue;
      const rx = v.position.x - car.position.x;
      const rz = v.position.z - car.position.z;
      const ahead = rx * fx + rz * fz;
      if (ahead < 0.5 || ahead > 10) continue;
      const lateral = Math.abs(rx * fz - rz * fx);
      if (lateral < 2.8) {
        ctrl.axisY = 0;
        ctrl.brake = true;
        break;
      }
    }
    unstick(car, ctrl, st.nav, dt);
  }
}
