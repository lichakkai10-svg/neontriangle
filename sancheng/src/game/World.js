import * as THREE from "three";
import { reservedBlocks } from "../data/places.js";
import { asphaltTex } from "../models/Textures.js";
import { buildCityBuildings } from "../models/Buildings.js";
import { buildInfrastructure } from "../models/Infrastructure.js";

/** 可重現的偽隨機數 (mulberry32) */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD_HALF = 240; // 地圖半邊長（公尺）
export const BLOCK = 60;
export const ROAD = 14;
/** 吸附到最近的道路中線座標 */
export const snapRoad = (v) => Math.max(-WORLD_HALF, Math.min(WORLD_HALF, Math.round((v + WORLD_HALF) / BLOCK) * BLOCK - WORLD_HALF));
/** 是否靠左行駛（港澳靠左、台灣靠右） */
export const leftHandAt = (x) => x < 80;

/** 依 X 座標切成三個區域 */
export const DISTRICTS = [
  { id: "hk", name: "香港 · 九龍", maxX: -80, color: 0xff3d9a, gang: "東星" },
  { id: "mo", name: "澳門 · 路氹", maxX: 80, color: 0xffc23d, gang: "疊碼仔" },
  { id: "tw", name: "台灣 · 台北", maxX: Infinity, color: 0x3dd6ff, gang: "角頭" },
];
export const districtAt = (x) => DISTRICTS.find((d) => x < d.maxX);

/** 港澳台開放世界：柏油路網、都市基建、三地精細建築群與障礙碰撞盒。 */
export class World {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {{minX:number,maxX:number,minZ:number,maxZ:number,h:number}[]} */
    this.colliders = [];
    this.reserved = reservedBlocks();
    this._buildGround();
    this._buildCity();
    this.group.add(
      buildInfrastructure({
        worldHalf: WORLD_HALF,
        block: BLOCK,
        road: ROAD,
        reserved: this.reserved,
      }),
    );
  }

  _buildGround() {
    const size = WORLD_HALF * 2 + 240;
    const tex = asphaltTex();
    tex.repeat.set(size / 14, size / 14);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.05 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 道路深色瀝青層與雙黃／白虛中線：InstancedMesh 一次畫完
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.85, metalness: 0.08 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2d35e });
    const n = Math.floor((WORLD_HALF * 2) / BLOCK) + 1;
    const roads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.04, 1), roadMat, n * 2);
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 1), lineMat, n * 2);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let k = 0; k < n; k++) {
      const c = -WORLD_HALF + k * BLOCK;
      // 沿 Z 軸的路（固定 x）
      m.compose(new THREE.Vector3(c, 0.02, 0), new THREE.Quaternion(), new THREE.Vector3(ROAD, 1, WORLD_HALF * 2 + ROAD));
      roads.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(c, 0.045, 0), new THREE.Quaternion(), new THREE.Vector3(0.28, 1, WORLD_HALF * 2 + ROAD));
      lines.setMatrixAt(i, m);
      i++;
      // 沿 X 軸的路（固定 z）
      m.compose(new THREE.Vector3(0, 0.02, c), new THREE.Quaternion(), new THREE.Vector3(WORLD_HALF * 2 + ROAD, 1, ROAD));
      roads.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(0, 0.045, c), new THREE.Quaternion(), new THREE.Vector3(WORLD_HALF * 2 + ROAD, 1, 0.28));
      lines.setMatrixAt(i, m);
      i++;
    }
    roads.receiveShadow = true;
    roads.instanceMatrix.needsUpdate = true;
    lines.instanceMatrix.needsUpdate = true;
    this.group.add(roads, lines);
  }

  _buildCity() {
    const rand = rng(20261222);
    const blocks = Math.floor((WORLD_HALF * 2) / BLOCK);
    const lots = [];
    for (let bx = 0; bx < blocks; bx++) {
      for (let bz = 0; bz < blocks; bz++) {
        const cx = -WORLD_HALF + bx * BLOCK + BLOCK / 2;
        const cz = -WORLD_HALF + bz * BLOCK + BLOCK / 2;
        const lot = (BLOCK - ROAD) / 2 - 2.4; // 留出行人路邊距
        const district = districtAt(cx);
        if (this.reserved.some(([rx, rz]) => rx === cx && rz === cz)) continue; // 地點用地
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            if (rand() < 0.12) continue;
            const w = lot * (0.66 + rand() * 0.28);
            const d = lot * (0.66 + rand() * 0.28);
            // 港澳台建築高度分佈差異：香港高密摩天樓、澳門中低葡式、台灣中高大樓
            const baseH = district.id === "hk" ? 14 + rand() * rand() * 68 : district.id === "mo" ? 10 + rand() * 26 : 12 + rand() * 44;
            const x = cx + sx * ((BLOCK - ROAD) / 4 - 0.6);
            const z = cz + sz * ((BLOCK - ROAD) / 4 - 0.6);
            lots.push({ x, z, w, d, h: baseH, district: district.id, seed: rand() });
            this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h: baseH });
          }
        }
      }
    }
    this.group.add(buildCityBuildings(lots));
  }

  /** 空中載具：只有高度低於建築才算撞到 */
  hitsBuilding(pos, radius, y) {
    for (const b of this.colliders) {
      if (y >= b.h) continue;
      if (pos.x < b.minX - radius || pos.x > b.maxX + radius || pos.z < b.minZ - radius || pos.z > b.maxZ + radius) continue;
      return true;
    }
    return false;
  }

  /** 圓形 vs AABB 推出；回傳是否發生碰撞 */
  resolve(pos, radius) {
    let hit = false;
    const lim = WORLD_HALF + ROAD / 2;
    if (Math.abs(pos.x) > lim) { pos.x = Math.sign(pos.x) * lim; hit = true; }
    if (Math.abs(pos.z) > lim) { pos.z = Math.sign(pos.z) * lim; hit = true; }
    for (const b of this.colliders) {
      if (pos.x < b.minX - radius || pos.x > b.maxX + radius || pos.z < b.minZ - radius || pos.z > b.maxZ + radius) continue;
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      let dx = pos.x - cx;
      let dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      hit = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * radius;
        pos.z = cz + (dz / d) * radius;
      } else {
        const l = pos.x - b.minX, r = b.maxX - pos.x, t = pos.z - b.minZ, bt = b.maxZ - pos.z;
        const min = Math.min(l, r, t, bt);
        if (min === l) pos.x = b.minX - radius;
        else if (min === r) pos.x = b.maxX + radius;
        else if (min === t) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
    return hit;
  }
}
