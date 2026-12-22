import * as THREE from "three";
import { PLACES, GANGS } from "../data/places.js";
import { containerTex, signTex } from "../models/Textures.js";

function labelSprite(text, color = "#ffffff") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(0,0,0,.6)";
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

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o });
const box = (w, h, d, c, x, y, z, o) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === "number" ? std(c, o) : c);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** 地點的精細 3D 地標建築：車房、油站、醫院、警署、拳館、葵涌貨櫃碼頭吊機、機場控制塔。 */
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
        new THREE.MeshBasicMaterial({
          color: p.kind === "turf" ? GANGS[p.gang].color : col,
          transparent: true,
          opacity: p.kind === "turf" ? 0.22 : 0.14,
          depthWrite: false,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.19;
      g.add(disc);
      if (p.kind === "turf") this.turfDiscs.set(p.id, disc);
    }

    // 半透明引導光柱
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 36, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: p.kind === "turf" ? GANGS[p.gang].color : col,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 18;
    g.add(beam);
    this.beams.push(beam);

    const label = labelSprite(p.name, p.kind === "turf" ? "#" + GANGS[p.gang].color.toString(16).padStart(6, "0") : "#fff");
    label.position.y = p.kind === "airport" ? 19 : 13;
    g.add(label);

    const glassMat = std(0x1b344c, { roughness: 0.12, metalness: 0.85 });

    switch (p.kind) {
      case "garage": {
        // 夜狼車房：開放式雙車位捲閘＋霓虹燈牌＋車廠頂棚
        g.add(
          box(20, 5.6, 12, 0x262c36, 0, 2.8, -8),
          box(20.6, 0.5, 13, 0x181c24, 0, 5.8, -7.8),
          box(18, 0.35, 0.4, 0x00e5ff, 0, 5.4, -1.5, { emissive: 0x00e5ff, emissiveIntensity: 1.2 }),
          // 兩個黑色捲閘口
          box(5.4, 3.6, 0.4, 0x10141c, -4.5, 1.8, -2.0),
          box(5.4, 3.6, 0.4, 0x10141c, 4.5, 1.8, -2.0),
          // 霓虹招牌
          box(7.2, 2.2, 0.3, new THREE.MeshBasicMaterial({ map: signTex("夜狼車房", "#0c1428", "#00f6ff", "#ff2d95") }), 0, 7.2, -2.0),
        );
        break;
      }
      case "gas": {
        // 加油站：大型遮雨頂棚、四支撐柱、雙加油機島、收費亭與油價牌
        g.add(
          box(16, 0.7, 10, 0xf2f4f8, 0, 5.4, 0),
          box(16.2, 0.35, 10.2, 0xd82828, 0, 5.85, 0),
          box(0.55, 5.2, 0.55, 0x8e96a2, -6.5, 2.6, -3.5),
          box(0.55, 5.2, 0.55, 0x8e96a2, 6.5, 2.6, -3.5),
          box(0.55, 5.2, 0.55, 0x8e96a2, -6.5, 2.6, 3.5),
          box(0.55, 5.2, 0.55, 0x8e96a2, 6.5, 2.6, 3.5),
          // 便利小亭
          box(7, 3.4, 5, 0xd8dde4, 0, 1.7, -9),
          box(5.4, 1.6, 0.2, glassMat, 0, 1.9, -6.45),
        );
        for (const x of [-3.2, 3.2]) {
          g.add(box(1.1, 1.9, 0.8, 0xd22020, x, 0.95, 0), box(0.8, 0.45, 0.85, 0x111820, x, 1.5, 0));
        }
        break;
      }
      case "hospital": {
        // 廣華醫院：雙層底座＋急症室雨棚＋玻璃幕牆＋大型紅十字
        g.add(
          box(24, 11, 13, 0xebedf2, 0, 5.5, -8),
          box(24.4, 0.6, 13.4, 0xcbd2dc, 0, 11.2, -8),
          box(10, 0.5, 5, 0x2a8f6a, 0, 3.6, -0.5),
          box(0.4, 3.6, 0.4, 0xd0d6de, -4.4, 1.8, 1.6),
          box(0.4, 3.6, 0.4, 0xd0d6de, 4.4, 1.8, 1.6),
          box(16, 2.4, 0.3, glassMat, 0, 7.6, -1.45),
          box(4.8, 1.2, 0.35, 0xdd2020, 0, 9.6, -1.4, { emissive: 0xaa1111, emissiveIntensity: 0.6 }),
          box(1.2, 4.8, 0.35, 0xdd2020, 0, 9.6, -1.4, { emissive: 0xaa1111, emissiveIntensity: 0.6 }),
        );
        break;
      }
      case "police": {
        // 油麻地警署：藍白主樓＋階梯門廊＋天台警示燈
        g.add(
          box(22, 8.5, 13, 0xe8edf4, 0, 4.25, -8),
          box(22.2, 1.6, 13.2, 0x1d4b9c, 0, 7.2, -8),
          box(8, 3.8, 3, 0x1d4b9c, 0, 1.9, -0.8),
          box(6, 2.6, 0.3, glassMat, 0, 1.6, 0.72),
          box(2.2, 0.7, 0.7, 0x2266ff, 0, 9.0, -2.5, { emissive: 0x2266ff, emissiveIntensity: 1.0 }),
        );
        break;
      }
      case "gym": {
        // 強身拳館：磚紅立面＋發光招牌
        g.add(
          box(16, 6.2, 11, 0x5c3a28, 0, 3.1, -7),
          box(16.4, 0.5, 11.4, 0x2a2420, 0, 6.4, -7),
          box(6.5, 2.0, 0.3, new THREE.MeshBasicMaterial({ map: signTex("強身拳館", "#261206", "#ffbe3d", "#ff5e1a") }), 0, 5.2, -1.4),
        );
        break;
      }
      case "pier": {
        // 葵涌貨櫃碼頭：波紋貨櫃疊放 + 大型岸邊橋式吊機（STS Gantry Crane）
        const styles = [
          ["#b03a2e", "EVERGO"],
          ["#235a9e", "HKPORT"],
          ["#258a58", "PACIFIC"],
        ];
        for (let i = 0; i < 6; i++) {
          const mat = new THREE.MeshStandardMaterial({ map: containerTex(...styles[i % 3]), roughness: 0.6, metalness: 0.35 });
          g.add(box(2.5, 2.6, 11.5, mat, -12 + i * 3.4, 1.3, -10));
          if (i % 2 === 0) g.add(box(2.5, 2.6, 11.5, mat, -12 + i * 3.4, 3.9, -10));
        }
        // 橋式吊機門架（雙側腳柱 + 橫樑 + 前伸吊臂 + 駕駛室）
        const craneY = 0xe2a822;
        for (const z of [-13, -3]) {
          g.add(box(1.1, 24, 1.1, craneY, 10, 12, z), box(1.1, 24, 1.1, craneY, 18, 12, z));
          g.add(box(9, 1.2, 1.1, craneY, 14, 15, z));
        }
        g.add(
          box(1.1, 1.4, 11, craneY, 10, 23.5, -8),
          box(1.1, 1.4, 11, craneY, 18, 23.5, -8),
          box(30, 1.6, 2.2, craneY, 6, 24.4, -8), // 主吊臂
          box(3.2, 2.4, 2.6, 0x22262e, 4, 22.0, -8), // 操作室
        );
        break;
      }
      case "turf": {
        // 幫派塗鴉牆＋霓虹燈牌
        const gang = GANGS[p.gang];
        const hexStr = "#" + gang.color.toString(16).padStart(6, "0");
        g.add(
          box(0.4, 3.6, 7, 0x2d323c, 0, 1.8, -5),
          box(0.5, 1.8, 5.4, new THREE.MeshBasicMaterial({ map: signTex(gang.name, "#14101a", hexStr, hexStr) }), 0.05, 2.3, -5),
        );
        break;
      }
      case "airport": {
        // 赤鱲角機場：直升機坪 + 航站樓（弧形金屬屋頂＋大片幕牆）+ 控制塔
        const pad = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: 0x353b46 }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.1;
        g.add(
          pad,
          box(2.4, 0.1, 11, 0xf4f4f4, -3.4, 0.14, 0),
          box(2.4, 0.1, 11, 0xf4f4f4, 3.4, 0.14, 0),
          box(7.2, 0.1, 2.4, 0xf4f4f4, 0, 0.14, 0),
          // 航站樓
          box(30, 8.5, 14, 0xb8c4d4, 26, 4.25, 12),
          box(28, 5.5, 0.3, glassMat, 26, 4.6, 4.9),
          box(32, 1.4, 16, 0x3d4859, 26, 9.2, 12),
          // 機場控制塔
          box(4.5, 24, 4.5, 0xd8dfe8, 46, 12, 12),
          box(7.4, 3.4, 7.4, glassMat, 46, 25.4, 12),
          box(8.0, 0.8, 8.0, 0x3a4250, 46, 27.5, 12),
          box(0.3, 5.0, 0.3, 0xff3333, 46, 30.2, 12, { emissive: 0xff2222, emissiveIntensity: 1.0 }),
        );
        break;
      }
    }
    this.group.add(g);
    g.userData.place = p;
  }

  /** 跑道中線與邊燈（沿 z=-240 道路） */
  addRunway() {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 0.05, 0.8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40);
    const edgeL = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe488 }), 80);
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      mat4.makeTranslation(-230 + i * 12, 0.1, -240);
      m.setMatrixAt(i, mat4);
      mat4.makeTranslation(-230 + i * 12, 0.18, -246.5);
      edgeL.setMatrixAt(i * 2, mat4);
      mat4.makeTranslation(-230 + i * 12, 0.18, -233.5);
      edgeL.setMatrixAt(i * 2 + 1, mat4);
    }
    m.instanceMatrix.needsUpdate = true;
    edgeL.instanceMatrix.needsUpdate = true;
    this.group.add(m, edgeL);
  }

  setTurfOwner(id, color) {
    const d = this.turfDiscs.get(id);
    if (d) d.material.color.setHex(color);
  }

  update(time) {
    for (const b of this.beams) b.material.opacity = 0.11 + 0.05 * Math.sin(time * 2.5);
  }
}
