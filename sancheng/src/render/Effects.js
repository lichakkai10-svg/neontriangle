import * as THREE from "three";

/** 爆炸、彈道線等簡易特效（物件池化不必要，數量很少）。 */
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.9 });
  }

  explode(pos, size = 6) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), this.fireMat.clone());
    m.position.copy(pos).add(new THREE.Vector3(0, 1.5, 0));
    this.scene.add(m);
    this.items.push({ mesh: m, t: 0, life: 0.9, grow: size, kind: "boom" });
  }

  tracer(a, b, color = 0xfff2a0) {
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true }));
    this.scene.add(line);
    this.items.push({ mesh: line, t: 0, life: 0.08, kind: "line" });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = it.t / it.life;
      if (k >= 1) {
        this.scene.remove(it.mesh);
        it.mesh.geometry.dispose();
        it.mesh.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      if (it.kind === "boom") {
        it.mesh.scale.setScalar(0.5 + it.grow * k);
        it.mesh.material.opacity = 0.9 * (1 - k);
      } else it.mesh.material.opacity = 1 - k;
    }
  }
}
