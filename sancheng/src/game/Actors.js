import * as THREE from "three";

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
    const mat = new THREE.MeshStandardMaterial({ color: 0xff2d95, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 10), mat);
    body.position.y = 0.9;
    body.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.35), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    nose.position.set(0, 1.3, 0.4); // 標示面向
    this.group.add(body, nose);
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

    this.bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.2), this.bodyMat);
    body.position.y = 0.7;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.6, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x10202a, roughness: 0.15, metalness: 0.8 }),
    );
    cabin.position.set(0, 1.3, -0.2);
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    for (const [x, z] of [[-1, 1.3], [1, 1.3], [-1, -1.3], [1, -1.3]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(x, 0.38, z);
      this.group.add(w);
    }
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6c0 });
    for (const x of [-0.7, 0.7]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.1), lampMat);
      l.position.set(x, 0.8, 2.12);
      this.group.add(l);
    }
    body.castShadow = cabin.castShadow = true;
    this.group.add(body, cabin);

    if (kind === "police") {
      this.lightR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.35), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
      this.lightB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.35), new THREE.MeshBasicMaterial({ color: 0x2255ff }));
      this.lightR.position.set(-0.45, 1.7, -0.2);
      this.lightB.position.set(0.45, 1.7, -0.2);
      this.group.add(this.lightR, this.lightB);
    }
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
