import * as THREE from "three";
import { buildCarMesh } from "../models/Vehicles.js";

const IDLE = { axisX: 0, axisY: 0, held: () => false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 帶「上一步姿態」的可插值實體，配合固定步長做平滑渲染。 */
export class Actor {
  constructor() {
    this.group = new THREE.Group();
    this.position = new THREE.Vector3();
    this.heading = 0; // 弧度；前方向量 = (sin h, 0, cos h)
    this.speed = 0;
    this._pp = new THREE.Vector3();
    this._ph = 0;
    this.renderPos = new THREE.Vector3();
    this.renderHeading = 0;
  }

  snapshot() {
    this._pp.copy(this.position);
    this._ph = this.heading;
  }

  /** 渲染前呼叫：依 alpha 在上一步與當前步之間插值 */
  interpolate(alpha) {
    this.renderPos.lerpVectors(this._pp, this.position, alpha);
    let d = this.heading - this._ph;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.renderHeading = this._ph + d * alpha;
    this.group.position.copy(this.renderPos);
    this.group.rotation.y = this.renderHeading;
  }

  teleport(x, z, heading = this.heading, y = 0) {
    this.position.set(x, y, z);
    this.heading = heading;
    this.snapshot();
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }
}

// ---------------------------------------------------------------- 玩家（步行）
export class Player extends Actor {
  constructor() {
    super();
    this.radius = 0.5;
    this.maxHp = 100;
    this.hp = 100;
    this.stamina = 5;
    this.exhausted = false;
    this.sprinting = false;
    // 較精細嘅人體比例（外套、褲、頭、髮）
    const jacket = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.65 });
    const jeans = new THREE.MeshStandardMaterial({ color: 0x2a3b55, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe3b896, roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.8 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.28), jacket);
    torso.position.y = 1.12;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin);
    head.position.y = 1.62;
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    cap.position.y = 1.64;
    for (const sx of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.20), jeans);
      leg.position.set(sx, 0.42, 0);
      leg.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), jacket);
      arm.position.set(sx * 2.4, 1.10, 0);
      this.group.add(leg, arm);
    }
    this.group.add(torso, head, cap);
  }

  maxStamina(stats) {
    return 4 + stats.level("stamina") * 1.2;
  }

  update(dt, input, world, stats) {
    this.snapshot();
    const turn = 2.8;
    const maxSt = this.maxStamina(stats);
    this.stamina = Math.min(this.stamina, maxSt);

    const wantSprint = input.held("boost") && input.axisY > 0.2;
    if (this.exhausted && this.stamina > 1.2) this.exhausted = false;
    this.sprinting = wantSprint && !this.exhausted && this.stamina > 0;
    if (this.sprinting) {
      this.stamina -= dt;
      stats.gain("stamina", dt * 1.2);
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.exhausted = true;
      }
    } else {
      this.stamina = Math.min(maxSt, this.stamina + dt * 1.3);
    }

    const walk = 5.0;
    const run = this.sprinting ? 1.7 : 1;
    this.heading -= input.axisX * turn * dt;
    const target = input.axisY * walk * run;
    this.speed += (target - this.speed) * Math.min(1, 12 * dt);
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    world.resolve(this.position, this.radius);
  }

  hurt(dmg) {
    this.hp = Math.max(0, this.hp - dmg);
  }
}

// ---------------------------------------------------------------- 載具
const KIND = {
  sedan: { max: 38, accel: 16, hp: 100 }, // 夜狼 R34
  civ: { max: 30, accel: 12, hp: 70 },
  taxi: { max: 32, accel: 13, hp: 80 },   // 紅冠的士
  minibus: { max: 34, accel: 13, hp: 110 }, // 紅獸小巴
  police: { max: 41, accel: 18, hp: 120 },
  suv: { max: 39, accel: 17, hp: 160 },
};

export class Car extends Actor {
  constructor({ color = 0x00e5ff, kind = "sedan" } = {}) {
    super();
    this.type = "car";
    this.kind = kind;
    this.radius = 1.6;
    this.occupied = false;
    this.ctrl = null; // AI 虛擬輸入
    this.speedCap = Infinity;
    this.skill = 0; // 駕駛等級（只在玩家駕駛時設定）
    this.baseMax = KIND[kind].max;
    this.baseAccel = KIND[kind].accel;
    this.maxHp = KIND[kind].hp;
    this.hp = this.maxHp;
    this.tank = 50;
    this.fuel = 50;
    this.nos = 100;
    this.mods = { engine: 0, tires: 0, armor: 0, nos: false };
    this.wrecked = false;
    this.paint = color;

    const built = buildCarMesh(kind, color);
    this.group.add(built.group);
    this.bodyMat = built.bodyMat;
    this.lightR = built.lightR;
    this.lightB = built.lightB;
    this.wheels = built.wheels;
  }

  setPaint(hex) {
    this.paint = hex;
    if (!this.wrecked) this.bodyMat.color.setHex(hex);
  }

  animate(time) {
    if (this.lightR) {
      const on = Math.floor(time * 6) % 2 === 0;
      this.lightR.visible = on;
      this.lightB.visible = !on;
    }
  }

  repair() {
    this.hp = this.maxHp;
    this.wrecked = false;
    this.bodyMat.color.setHex(this.paint);
  }

  /** 撞擊傷害（含防彈、駕駛等級減傷） */
  damage(amount) {
    if (this.wrecked) return;
    const k = (1 - 0.15 * this.mods.armor) * (1 - 0.04 * this.skill);
    this.hp -= amount * k;
    if (this.hp <= 0) {
      this.hp = 0;
      this.wrecked = true;
      this.bodyMat.color.setHex(0x1b1b1b);
      this.ctrl = null;
    }
  }

  update(dt, input, world) {
    this.snapshot();
    const src = this.occupied ? input : this.ctrl ?? IDLE;
    const boosting = this.occupied && src.held("boost") && this.mods.nos && this.nos > 0 && !this.wrecked;
    const engine = 1 + 0.08 * this.mods.engine + 0.025 * this.skill;
    let maxSpeed = Math.min(this.baseMax * engine * (boosting ? 1.35 : 1), this.speedCap);
    const accel = this.baseAccel * (1 + 0.1 * this.mods.engine) * (boosting ? 2.2 : 1);

    const canDrive = !this.wrecked && (!this.occupied || this.fuel > 0);
    const throttle = canDrive ? src.axisY : 0;
    this.speed += throttle * (throttle >= 0 ? accel : accel * 0.75) * dt;
    if (this.speed > maxSpeed) this.speed -= (this.speed - maxSpeed) * Math.min(1, 2 * dt);
    if (src.held("brake")) {
      const dec = 30 * dt;
      this.speed = Math.abs(this.speed) <= dec ? 0 : this.speed - Math.sign(this.speed) * dec;
    }
    // 滾動阻力 + 空氣阻力
    this.speed -= this.speed * 0.35 * dt;
    if (throttle === 0 && !src.held("brake")) {
      const roll = 4 * dt;
      this.speed = Math.abs(this.speed) <= roll ? 0 : this.speed - Math.sign(this.speed) * roll;
    }
    this.speed = clamp(this.speed, -maxSpeed * 0.3, maxSpeed * 1.4);

    if (this.occupied) {
      if (boosting) this.nos = Math.max(0, this.nos - 25 * dt);
      else this.nos = Math.min(100, this.nos + 3 * dt);
      if (Math.abs(this.speed) > 0.2 || throttle !== 0) {
        this.fuel = Math.max(0, this.fuel - (0.02 + Math.abs(this.speed) * 0.0016 * (boosting ? 2.5 : 1)) * dt);
      }
    }

    // 轉向量隨車速遞減，倒車反向
    const tires = 1 + 0.08 * this.mods.tires + 0.03 * this.skill;
    const grip = Math.min(1, Math.abs(this.speed) / 6) * (1 / (1 + Math.abs(this.speed) * 0.03));
    this.heading -= src.axisX * 2.4 * grip * tires * Math.sign(this.speed || 1) * dt;

    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    const before = Math.abs(this.speed);
    if (world.resolve(this.position, this.radius)) {
      if (before > 8) this.damage((before - 8) * 1.2);
      this.speed *= 0.4;
      this.hitWall = true;
    } else this.hitWall = false;
  }
}

// ---------------------------------------------------------------- 行人 / 敵人
const TEAM_COLOR = { 東星: 0xff3d3d, 疊碼仔: 0xffc23d, 角頭: 0x3dd6ff, 傭兵: 0x222222 };

export class Ped extends Actor {
  constructor(team, hp = 60) {
    super();
    this.type = "ped";
    this.team = team;
    this.radius = 0.5;
    this.maxHp = hp;
    this.hp = hp;
    this.alive = true;
    this.cool = Math.random() * 0.8;
    this.speed = 0;
    const mat = new THREE.MeshStandardMaterial({ color: TEAM_COLOR[team] ?? 0x888888, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.95, 4, 8), mat);
    body.position.y = 0.88;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe0b894 }));
    head.position.y = 1.75;
    this.group.add(body, head);
  }
}
