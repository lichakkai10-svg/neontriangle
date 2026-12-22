import * as THREE from "three";
import { Actor } from "./Actors.js";
import { WORLD_HALF } from "./World.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LIM = WORLD_HALF + 80;

class Aircraft extends Actor {
  constructor() {
    super();
    this.type = "air";
    this.occupied = false;
    this.crashed = false;
    this.maxHp = 100;
    this.hp = 100;
    this.tiltX = 0;
    this.tiltZ = 0;
    this.stolen = false; // 是否已觸發偷機通緝
  }

  get airborne() {
    return this.position.y > 1.2;
  }

  /** 讓 interpolate 後再套用俯仰／傾斜 */
  interpolate(alpha) {
    super.interpolate(alpha);
    this.group.rotation.order = "YXZ";
    this.group.rotation.x = this.tiltX;
    this.group.rotation.z = this.tiltZ;
  }

  crash() {
    if (this.crashed) return;
    this.crashed = true;
    this.hp = 0;
    this.speed = 0;
    this.group.traverse((o) => {
      if (o.material?.color) o.material = o.material.clone(), o.material.color.setHex(0x1a1a1a);
    });
  }
}

const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.4, ...extra });

// ---------------------------------------------------------------- 直升機「海鷹」
export class Helicopter extends Aircraft {
  constructor() {
    super();
    this.kind = "heli";
    this.radius = 3.2;
    this.vy = 0;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 4.6), mat(0xe8e8ee));
    body.position.y = 1.7;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 1.4), mat(0x1c2a36, { metalness: 0.8, roughness: 0.15 }));
    nose.position.set(0, 1.55, 2.6);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 4.4), mat(0xe8e8ee));
    boom.position.set(0, 2.0, -4.2);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.35, 4.65), mat(0xd22020));
    stripe.position.y = 1.2;
    this.rotor = new THREE.Group();
    this.rotor.position.y = 2.9;
    for (let i = 0; i < 2; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 0.4), mat(0x222222));
      blade.rotation.y = (i * Math.PI) / 2;
      this.rotor.add(blade);
    }
    this.tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.8, 0.35), mat(0x222222));
    this.tail.position.set(0.2, 2.3, -6.3);
    const skidGeo = new THREE.BoxGeometry(0.12, 0.12, 4.4);
    for (const x of [-1.1, 1.1]) {
      const s = new THREE.Mesh(skidGeo, mat(0x222222));
      s.position.set(x, 0.3, 0);
      this.group.add(s);
    }
    body.castShadow = true;
    this.group.add(body, nose, boom, stripe, this.rotor, this.tail);
  }

  update(dt, input, world, stats) {
    this.snapshot();
    if (this.crashed) return;
    const lvl = stats.level("flying");
    const flying = this.occupied;
    const ver = flying ? (input.held("brake") ? 1 : 0) - (input.held("boost") ? 1 : 0) : 0;
    this.vy += (ver * 9 - this.vy) * Math.min(1, 3 * dt);
    this.position.y += this.vy * dt;
    if (this.position.y <= 0) {
      this.position.y = 0;
      if (this.vy < 0) this.vy = 0;
    }
    const air = this.position.y > 0.6;
    const spinTarget = flying || air ? 1 : 0;
    this.spin = (this.spin ?? 0) + (spinTarget - (this.spin ?? 0)) * Math.min(1, 1.2 * dt);
    this.rotor.rotation.y += this.spin * 40 * dt;

    if (flying) {
      this.heading -= input.axisX * 1.6 * (air ? 1 : 0.2) * dt;
      const target = input.axisY * 26 * (air ? 1 : 0.2);
      this.speed += (target - this.speed) * Math.min(1, (1.6 + lvl * 0.1) * dt);
      if (air) stats.gain("flying", dt * 1.0);
    } else {
      this.speed *= 1 - Math.min(1, 2 * dt);
    }
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    this.position.x = clamp(this.position.x, -LIM, LIM);
    this.position.z = clamp(this.position.z, -LIM, LIM);
    this.tiltX = (this.speed / 26) * 0.22; // 前飛時機頭下壓
    this.tiltZ = flying ? input.axisX * 0.18 : 0;

    if (air && world.hitsBuilding(this.position, this.radius, this.position.y + 1)) this.crash();
  }
}

// ---------------------------------------------------------------- 小飛機「雲雀」
export class Plane extends Aircraft {
  constructor() {
    super();
    this.kind = "plane";
    this.radius = 3.4;
    this.throttle = 0;
    this.pitch = 0;
    this.roll = 0;
    const white = mat(0xf4f4f8);
    const fus = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 7.4), white);
    fus.position.y = 1.5;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.18, 1.8), mat(0x2f5fd0));
    wing.position.set(0, 1.9, 0.6);
    const tailW = new THREE.Mesh(new THREE.BoxGeometry(4, 0.14, 1.1), mat(0x2f5fd0));
    tailW.position.set(0, 1.9, -3.4);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 1.2), mat(0x2f5fd0));
    fin.position.set(0, 2.5, -3.4);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.9), mat(0x10202a, { metalness: 0.9, roughness: 0.1 }));
    cockpit.position.set(0, 2.2, 0.8);
    this.prop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.08), mat(0x222222));
    this.prop.position.set(0, 1.5, 3.75);
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [x, z] of [[-1, 1], [1, 1], [0, -3]]) {
      const w = new THREE.Mesh(wheelGeo, mat(0x111111));
      w.position.set(x, 0.35, z);
      this.group.add(w);
    }
    fus.castShadow = wing.castShadow = true;
    this.group.add(fus, wing, tailW, fin, cockpit, this.prop);
  }

  update(dt, input, world, stats) {
    this.snapshot();
    if (this.crashed) return;
    const lvl = stats.level("flying");
    const flying = this.occupied;
    if (flying) {
      if (input.held("boost")) this.throttle += 0.5 * dt;
      if (input.held("brake")) this.throttle -= 0.7 * dt;
      this.throttle = clamp(this.throttle, 0, 1);
    } else this.throttle = 0;

    const targetSpeed = this.throttle * 70;
    const wasAir = this.airborne;
    const inertia = wasAir ? 0.5 : 0.35;
    this.speed += (targetSpeed - this.speed) * Math.min(1, inertia * dt);
    if (!wasAir && this.throttle === 0) this.speed *= 1 - Math.min(1, 0.8 * dt); // 地面滑行減速

    const STALL = 26;
    const stall = this.speed < STALL;
    const cmd = flying ? -input.axisY : 0; // S 拉起機頭
    const canPitch = wasAir || this.speed >= 30;
    if (canPitch) this.pitch += cmd * 0.9 * dt;
    if (!cmd) this.pitch -= this.pitch * Math.min(1, (1.2 + lvl * 0.12) * dt);
    if (stall && wasAir) this.pitch -= ((STALL - this.speed) / STALL) * 0.8 * dt;
    if (!canPitch) this.pitch = Math.max(0, this.pitch * 0.9) * 0; // 低速地面：機頭水平
    this.pitch = clamp(this.pitch, -0.7, 0.7);

    const rollTarget = wasAir && flying ? input.axisX * 0.7 : 0;
    this.roll += (rollTarget - this.roll) * Math.min(1, 4 * dt);
    if (wasAir) this.heading -= this.roll * 1.2 * Math.min(1, this.speed / 35) * dt;
    else if (flying) this.heading -= input.axisX * 0.9 * Math.min(1, this.speed / 10) * dt;

    let vy = this.speed * Math.sin(this.pitch);
    if (stall && wasAir) vy -= ((STALL - this.speed) / STALL) * 10;
    const horiz = this.speed * Math.cos(this.pitch);
    this.position.x += Math.sin(this.heading) * horiz * dt;
    this.position.z += Math.cos(this.heading) * horiz * dt;
    this.position.y += vy * dt;
    this.position.x = clamp(this.position.x, -LIM, LIM);
    this.position.z = clamp(this.position.z, -LIM, LIM);

    if (this.position.y <= 0) {
      const hard = wasAir && (vy < -9 || (this.pitch < -0.4 && this.speed > 20));
      this.position.y = 0;
      if (hard) {
        this.crash();
        return;
      }
      if (vy < 0) this.pitch = Math.max(this.pitch, 0);
    }
    if (flying && this.airborne) stats.gain("flying", dt * 1.0);
    this.tiltX = -this.pitch;
    this.tiltZ = this.roll;
    this.prop.rotation.z += (flying ? 60 : 0) * dt * (0.4 + this.throttle);

    if (this.position.y < 60 && world.hitsBuilding(this.position, this.radius, this.position.y + 1)) this.crash();
  }
}
