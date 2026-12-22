import * as THREE from "three";

/** 帶「上一步姿態」的可插值實體，配合固定步長做平滑渲染。 */
class Actor {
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

  teleport(x, z, heading = this.heading) {
    this.position.set(x, 0, z);
    this.heading = heading;
    this.snapshot();
  }
}

export class Player extends Actor {
  constructor() {
    super();
    this.radius = 0.5;
    const mat = new THREE.MeshStandardMaterial({ color: 0xff2d95, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 10), mat);
    body.position.y = 0.9;
    body.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.35), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    nose.position.set(0, 1.3, 0.4); // 標示面向
    this.group.add(body, nose);
  }

  update(dt, input, world) {
    this.snapshot();
    const turn = 2.8;
    const walk = 5.0;
    const run = input.held("brake") ? 1.7 : 1; // 步行時 Space（觸控：煞車鍵）= 衝刺
    this.heading -= input.axisX * turn * dt;
    const target = input.axisY * walk * run;
    this.speed += (target - this.speed) * Math.min(1, 12 * dt);
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    world.resolve(this.position, this.radius);
  }
}

export class Car extends Actor {
  constructor(color = 0x00e5ff) {
    super();
    this.radius = 1.6;
    this.occupied = false;
    this.maxSpeed = 38; // m/s ≈ 137 km/h
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.2), bodyMat);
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
  }

  update(dt, input, world) {
    this.snapshot();
    if (this.occupied) {
      const throttle = input.axisY;
      const accel = throttle >= 0 ? 16 : 12;
      this.speed += throttle * accel * dt;
      if (input.held("brake")) {
        const dec = 30 * dt;
        this.speed = Math.abs(this.speed) <= dec ? 0 : this.speed - Math.sign(this.speed) * dec;
      }
    }
    // 滾動阻力 + 空氣阻力
    this.speed -= this.speed * 0.35 * dt;
    if (!input.held("brake") && (!this.occupied || input.axisY === 0)) {
      const roll = 4 * dt;
      this.speed = Math.abs(this.speed) <= roll ? 0 : this.speed - Math.sign(this.speed) * roll;
    }
    this.speed = Math.max(-this.maxSpeed * 0.3, Math.min(this.maxSpeed, this.speed));

    if (this.occupied) {
      // 轉向量隨車速遞減，倒車反向
      const grip = Math.min(1, Math.abs(this.speed) / 6) * (1 / (1 + Math.abs(this.speed) * 0.03));
      this.heading -= input.axisX * 2.4 * grip * Math.sign(this.speed || 1) * dt;
    }
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;
    if (world.resolve(this.position, this.radius)) this.speed *= 0.4; // 撞牆減速
  }
}
