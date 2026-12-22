import { bus } from "../core/EventBus.js";

/** 場上所有載具（車／機）的登記處。 */
export class Fleet {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  add(v) {
    this.list.push(v);
    this.scene.add(v.group);
    return v;
  }

  remove(v) {
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
    this.scene.remove(v.group);
  }

  nearest(pos, maxDist, filter = () => true) {
    let best = null;
    let bd = maxDist;
    for (const v of this.list) {
      if (!filter(v)) continue;
      const d = Math.hypot(v.position.x - pos.x, v.position.z - pos.z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  /** 地面車輛之間嘅圓形碰撞：推開 + 按相對速度扣血 */
  collide() {
    const cars = this.list.filter((v) => v.type === "car");
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const push = (min - d) / 2;
        a.position.x -= nx * push;
        a.position.z -= nz * push;
        b.position.x += nx * push;
        b.position.z += nz * push;
        const va = a.speed * (Math.sin(a.heading) * nx + Math.cos(a.heading) * nz);
        const vb = b.speed * (Math.sin(b.heading) * nx + Math.cos(b.heading) * nz);
        const rel = va - vb;
        if (rel > 4) {
          const dmg = (rel - 4) * 1.1;
          a.damage(dmg);
          b.damage(dmg);
          a.speed *= 0.6;
          b.speed *= 0.75;
          bus.emit("vehicle:crash", { a, b, rel });
        }
      }
    }
  }
}
