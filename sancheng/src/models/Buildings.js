import * as THREE from "three";
import { facadeTex, signTex } from "./Textures.js";

const unitBox = () => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  return g;
};

function facadeMat(style, roughness, metalness, emiIntensity = 0.7) {
  const { map, emissiveMap } = facadeTex(style);
  return new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap,
    emissiveIntensity: emiIntensity,
    roughness,
    metalness,
  });
}

const SIGNS = [
  ["牡丹樓", "#280a16", "#ffd54a", "#ff3d5a"],
  ["旺記冰室", "#0b1e2e", "#00f6ff", "#ffd54a"],
  ["裕昌大押", "#240808", "#ffdd55", "#ff2222"],
  ["信旺中心", "#0e1630", "#7df9ff", "#b05bff"],
  ["葡式餅家", "#2c1a08", "#ffe49e", "#ff9f3d"],
  ["華西夜市", "#1d0928", "#ff66cc", "#00e5ff"],
];

/**
 * 以 InstancedMesh 批次生成港澳台三地精細建築群：
 * - 主樓身（四套區域立面 PBR + 發光窗）
 * - 基座／騎樓商場 Podium
 * - 天台結構（機房、水箱、天線）
 * - 街頭突出霓虹招牌（戲仿品牌）
 *
 * @param {Array<{x:number,z:number,w:number,d:number,h:number,district:string,seed:number}>} lots
 */
export function buildCityBuildings(lots) {
  const group = new THREE.Group();
  const geo = unitBox();

  // 分組：香港摩天樓、香港唐樓、澳門拱廊、台灣磁磚樓
  const buckets = { hk_tower: [], hk_tonglau: [], mo_arcade: [], tw_tile: [] };
  for (const lot of lots) {
    if (lot.district === "hk") {
      (lot.h >= 34 ? buckets.hk_tower : buckets.hk_tonglau).push(lot);
    } else if (lot.district === "mo") {
      buckets.mo_arcade.push(lot);
    } else {
      buckets.tw_tile.push(lot);
    }
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();

  // 1) 主樓身（按區域材質分批，每批只佔 1 Draw Call）
  const specs = [
    ["hk_tower", 0.25, 0.55, 0.85, [0xb8d4f0, 0x9ab8d8, 0xd4e2f0]],
    ["hk_tonglau", 0.82, 0.08, 0.72, [0xe6dfd3, 0xd9cfc0, 0xcfd6d2]],
    ["mo_arcade", 0.72, 0.08, 0.65, [0xf6e0b5, 0xf2c8c4, 0xf2efe6]],
    ["tw_tile", 0.76, 0.10, 0.70, [0xe2d6c8, 0xd0c6bc, 0xdce0e4]],
  ];

  for (const [key, rough, metal, emi, tintList] of specs) {
    const arr = buckets[key];
    if (!arr.length) continue;
    const mat = facadeMat(key, rough, metal, emi);
    const mesh = new THREE.InstancedMesh(geo, mat, arr.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    arr.forEach((b, i) => {
      const podiumH = Math.min(4.6, b.h * 0.28);
      m.compose(
        new THREE.Vector3(b.x, podiumH, b.z),
        q,
        new THREE.Vector3(b.w * 0.94, Math.max(2, b.h - podiumH), b.d * 0.94),
      );
      mesh.setMatrixAt(i, m);
      col.setHex(tintList[Math.floor(b.seed * tintList.length)]);
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  // 2) 地舖基座 / 騎樓 Podium（全城共用 1 Draw Call）
  const podMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.12 });
  const pods = new THREE.InstancedMesh(geo, podMat, lots.length);
  pods.castShadow = true;
  pods.receiveShadow = true;

  // 3) 簷口 / 女兒牆屋頂線腳（令樓宇輪廓有層次，唔再似單純盒仔）
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a404c, roughness: 0.6, metalness: 0.25 });
  const trims = new THREE.InstancedMesh(geo, trimMat, lots.length);

  // 4) 天台設備（電梯機房 / 水箱 / 鐵皮加蓋）
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6c7380, roughness: 0.7, metalness: 0.25 });
  const roofs = new THREE.InstancedMesh(geo, roofMat, lots.length);

  // 5) 摩天樓避雷針／天線
  const spireGeo = new THREE.CylinderGeometry(0.06, 0.18, 1, 6);
  spireGeo.translate(0, 0.5, 0);
  const spireMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e0, metalness: 0.8, roughness: 0.3 });
  const towers = buckets.hk_tower;
  const spires = towers.length ? new THREE.InstancedMesh(spireGeo, spireMat, towers.length) : null;

  lots.forEach((b, i) => {
    const podiumH = Math.min(4.6, b.h * 0.28);
    // 基座
    m.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.w, podiumH, b.d));
    pods.setMatrixAt(i, m);
    col.setHex(b.district === "mo" ? 0xefe6d4 : b.district === "tw" ? 0x484d57 : 0x3b404b);
    pods.setColorAt(i, col);

    // 屋頂線腳
    m.compose(new THREE.Vector3(b.x, b.h, b.z), q, new THREE.Vector3(b.w * 0.98, 0.8, b.d * 0.98));
    trims.setMatrixAt(i, m);

    // 天台機房／水箱
    const rw = b.w * (0.28 + (b.seed % 0.2));
    const rd = b.d * (0.28 + ((b.seed * 7) % 0.2));
    const rh = 2.2 + (b.seed * 13) % 3.2;
    const ox = (b.seed - 0.5) * b.w * 0.22;
    const oz = (((b.seed * 17) % 1) - 0.5) * b.d * 0.22;
    m.compose(new THREE.Vector3(b.x + ox, b.h + 0.8, b.z + oz), q, new THREE.Vector3(rw, rh, rd));
    roofs.setMatrixAt(i, m);
  });

  if (spires) {
    towers.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h + 3, b.z), q, new THREE.Vector3(1, 9 + (b.seed * 11) % 8, 1));
      spires.setMatrixAt(i, m);
    });
    spires.instanceMatrix.needsUpdate = true;
    group.add(spires);
  }

  pods.instanceMatrix.needsUpdate = true;
  pods.instanceColor.needsUpdate = true;
  trims.instanceMatrix.needsUpdate = true;
  roofs.instanceMatrix.needsUpdate = true;
  group.add(pods, trims, roofs);

  // 6) 街頭霓虹／戲仿招牌（貼喺樓宇低層外牆，按 6 款招牌各 1 Draw Call）
  const signGeo = new THREE.BoxGeometry(3.8, 1.4, 0.26);
  const signBuckets = SIGNS.map(() => []);
  for (const b of lots) {
    if (b.h > 42 || b.seed < 0.42) continue;
    const idx = Math.floor((b.seed * 97) % SIGNS.length);
    const faceZ = b.seed < 0.7;
    const side = (Math.floor(b.seed * 31) % 2) ? 1 : -1;
    const sx = faceZ ? b.x : b.x + side * (b.w * 0.5 + 0.16);
    const sz = faceZ ? b.z + side * (b.d * 0.5 + 0.16) : b.z;
    const ry = faceZ ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    signBuckets[idx].push({ x: sx, y: Math.min(5.8, b.h * 0.45), z: sz, ry });
  }
  SIGNS.forEach((spec, idx) => {
    const list = signBuckets[idx];
    if (!list.length) return;
    const tex = signTex(...spec);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const inst = new THREE.InstancedMesh(signGeo, mat, list.length);
    const rot = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    list.forEach((s, i) => {
      rot.setFromAxisAngle(up, s.ry);
      m.compose(new THREE.Vector3(s.x, s.y, s.z), rot, one);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  });

  return group;
}
