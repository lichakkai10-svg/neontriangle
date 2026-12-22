import * as THREE from "three";
import { PLACES, GANGS } from "../data/places.js";

function labelSprite(text, color = "#ffffff") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(0,0,0,.55)";
  g.fillRect(0, 24, 512, 80);
  g.font = "bold 52px 'Noto Sans TC','Microsoft JhengHei',sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(16, 4, 1);
  return s;
}

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
const box = (w, h, d, c, x, y, z, o) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c, o));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** 地點的 3D 外觀：地面標記、光柱、名稱、簡易建物；地盤圈會依擁有者變色。 */
export class PlacesView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.turfDiscs = new Map();
    this.beams = [];
    for (const p of PLACES) this._build(p);
  }

  _build(p) {
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    const col = p.color ?? 0xffffff;

    if (p.kind !== "airport") {
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(p.r, 40),
        new THREE.MeshBasicMaterial({ color: p.kind === "turf" ? GANGS[p.gang].color : col, transparent: true, opacity: p.kind === "turf" ? 0.22 : 0.16, depthWrite: false }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.08;
      g.add(disc);
      if (p.kind === "turf") this.turfDiscs.set(p.id, disc);
    }

    // 光柱
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: p.kind === "turf" ? GANGS[p.gang].color : col, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.y = 20;
    g.add(beam);
    this.beams.push(beam);

    const label = labelSprite(p.name, p.kind === "turf" ? "#" + GANGS[p.gang].color.toString(16).padStart(6, "0") : "#fff");
    label.position.y = p.kind === "airport" ? 14 : 11;
    g.add(label);

    switch (p.kind) {
      case "garage":
        g.add(box(18, 5, 12, 0x20262e, 0, 2.5, -6), box(14, 0.4, 8, 0x00e5ff, 0, 5.2, -6, { emissive: 0x00e5ff, emissiveIntensity: 0.8 }));
        break;
      case "gas":
        g.add(box(14, 0.5, 8, 0xdddd44, 0, 5, 0), box(0.5, 5, 0.5, 0x888888, -6, 2.5, 3), box(0.5, 5, 0.5, 0x888888, 6, 2.5, 3));
        for (const x of [-3, 3]) g.add(box(1, 2, 1, 0xd22020, x, 1, 0));
        break;
      case "hospital":
        g.add(box(20, 9, 12, 0xeeeeee, 0, 4.5, -7), box(5, 1.2, 0.3, 0xdd2222, 0, 7, -0.8), box(1.2, 5, 0.3, 0xdd2222, 0, 7, -0.8));
        break;
      case "police":
        g.add(box(20, 7, 12, 0x2a4fa8, 0, 3.5, -7), box(8, 0.8, 0.3, 0xffffff, 0, 6, -0.8));
        break;
      case "gym":
        g.add(box(16, 6, 10, 0x4a3320, 0, 3, -6), box(10, 0.8, 0.3, 0xff9f3d, 0, 5, -0.8, { emissive: 0xff9f3d, emissiveIntensity: 0.8 }));
        break;
      case "pier":
        for (let i = 0; i < 6; i++) g.add(box(2.6, 2.6, 12, [0xb03a2e, 0x2e6db0, 0x2eb06d][i % 3], -10 + i * 4, 1.3, -10));
        g.add(box(2, 22, 2, 0xe0b030, 14, 11, -8), box(22, 1.5, 2, 0xe0b030, 4, 22, -8));
        break;
      case "turf":
        g.add(box(0.3, 3, 6, GANGS[p.gang].color, 0, 1.5, -4, { emissive: GANGS[p.gang].color, emissiveIntensity: 0.4 }));
        break;
      case "airport": {
        // 直升機坪 + 航站樓；跑道利用 z=-240 的道路
        const pad = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: 0x3a3f4a }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.1;
        g.add(pad, box(3, 0.1, 12, 0xffffff, -3.5, 0.15, 0), box(3, 0.1, 12, 0xffffff, 3.5, 0.15, 0), box(8, 0.1, 3, 0xffffff, 0, 0.15, 0));
        g.add(box(26, 8, 12, 0x9aa4b8, 22, 4, 12), box(26, 1, 14, 0x445, 22, 8.5, 12));
        break;
      }
    }
    this.group.add(g);
    g.userData.place = p;
  }

  /** 跑道標線（沿 z=-240 道路） */
  addRunway() {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 0.05, 0.8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40);
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      mat4.makeTranslation(-230 + i * 12, 0.1, -240);
      m.setMatrixAt(i, mat4);
    }
    this.group.add(m);
  }

  setTurfOwner(id, color) {
    const d = this.turfDiscs.get(id);
    if (d) d.material.color.setHex(color);
  }

  update(time) {
    for (const b of this.beams) b.material.opacity = 0.14 + 0.06 * Math.sin(time * 2.5);
  }
}
