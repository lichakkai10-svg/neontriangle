import * as THREE from "three";
import { sidewalkTex } from "./Textures.js";

/**
 * 都市基建（全部 InstancedMesh 批次渲染，保持高 FPS）：
 * - 行人路地磚與路緣（每個街區外框）
 * - 路口斑馬線
 * - 雙邊路燈（燈柱＋彎臂＋發光 LED 燈頭）
 * - 路口紅綠燈（燈柱＋三色燈箱）
 * - 候車亭與港式橙色垃圾桶
 */
export function buildInfrastructure({ worldHalf, block, road, reserved }) {
  const group = new THREE.Group();
  const blocks = Math.floor((worldHalf * 2) / block);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);

  // 1) 街區行人路平台（離地 0.16m，地磚貼圖）
  const padSize = block - road; // 46m
  const swTex = sidewalkTex();
  swTex.repeat.set(8, 8);
  const swGeo = new THREE.BoxGeometry(padSize, 0.16, padSize);
  const swMat = new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.88, metalness: 0.04 });
  const swList = [];
  for (let bx = 0; bx < blocks; bx++) {
    for (let bz = 0; bz < blocks; bz++) {
      const cx = -worldHalf + bx * block + block / 2;
      const cz = -worldHalf + bz * block + block / 2;
      // 機場區域唔鋪普通行人路
      if (reserved.some(([rx, rz]) => rx === cx && rz === cz && rx <= -150 && rz === -210)) continue;
      swList.push([cx, cz]);
    }
  }
  const sidewalks = new THREE.InstancedMesh(swGeo, swMat, swList.length);
  sidewalks.receiveShadow = true;
  swList.forEach(([cx, cz], i) => {
    m.makeTranslation(cx, 0.08, cz);
    sidewalks.setMatrixAt(i, m);
  });
  sidewalks.instanceMatrix.needsUpdate = true;
  group.add(sidewalks);

  // 2) 路口斑馬線（每個十字路口四邊各 5 條白線）
  const crossN = blocks + 1;
  const stripePositions = [];
  for (let ix = 0; ix < crossN; ix++) {
    for (let iz = 0; iz < crossN; iz++) {
      const x = -worldHalf + ix * block;
      const z = -worldHalf + iz * block;
      for (let s = -2; s <= 2; s++) {
        const off = s * 1.9;
        // 沿 Z 路的南北斑馬線
        if (iz < crossN - 1) stripePositions.push([x + off, z + road / 2 + 1.8, 0]);
        if (iz > 0) stripePositions.push([x + off, z - road / 2 - 1.8, 0]);
        // 沿 X 路的東西斑馬線
        if (ix < crossN - 1) stripePositions.push([x + road / 2 + 1.8, z + off, Math.PI / 2]);
        if (ix > 0) stripePositions.push([x - road / 2 - 1.8, z + off, Math.PI / 2]);
      }
    }
  }
  const stripeGeo = new THREE.BoxGeometry(0.9, 0.03, 3.0);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe6e8ec });
  const stripes = new THREE.InstancedMesh(stripeGeo, stripeMat, stripePositions.length);
  stripePositions.forEach(([x, z, ry], i) => {
    q.setFromAxisAngle(up, ry);
    m.compose(new THREE.Vector3(x, 0.05, z), q, one);
    stripes.setMatrixAt(i, m);
  });
  stripes.instanceMatrix.needsUpdate = true;
  group.add(stripes);

  // 3) 路燈（每條街區邊緣放置，避開路口）
  const lampList = [];
  const edge = road / 2 + 0.9;
  for (let bx = 0; bx < blocks; bx++) {
    for (let bz = 0; bz < blocks; bz++) {
      const cx = -worldHalf + bx * block + block / 2;
      const cz = -worldHalf + bz * block + block / 2;
      if (cx <= -150 && cz === -210) continue; // 機場跑道旁唔擺路燈
      const halfPad = block / 2 - edge;
      // 每個街區 4 支路燈（四邊中點）
      lampList.push([cx - halfPad, cz, 0]);           // 朝西 (-X)
      lampList.push([cx + halfPad, cz, Math.PI]);     // 朝東 (+X)
      lampList.push([cx, cz - halfPad, -Math.PI / 2]);// 朝北 (-Z)
      lampList.push([cx, cz + halfPad, Math.PI / 2]); // 朝南 (+Z)
    }
  }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b5360, roughness: 0.45, metalness: 0.7 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4aa });

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6);
  poleGeo.translate(0, 3.1, 0);
  const armGeo = new THREE.BoxGeometry(1.8, 0.1, 0.1);
  armGeo.translate(-0.85, 6.15, 0);
  const headGeo = new THREE.BoxGeometry(0.65, 0.12, 0.28);
  headGeo.translate(-1.55, 6.06, 0);

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampList.length);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, lampList.length);
  const heads = new THREE.InstancedMesh(headGeo, lampGlowMat, lampList.length);
  lampList.forEach(([x, z, ry], i) => {
    q.setFromAxisAngle(up, ry);
    m.compose(new THREE.Vector3(x, 0.16, z), q, one);
    poles.setMatrixAt(i, m);
    arms.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
  });
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  group.add(poles, arms, heads);

  // 4) 十字路口紅綠燈（每個主要內路口放置兩組對角）
  const tlList = [];
  for (let ix = 1; ix < crossN - 1; ix++) {
    for (let iz = 1; iz < crossN - 1; iz++) {
      const x = -worldHalf + ix * block;
      const z = -worldHalf + iz * block;
      tlList.push([x + edge, z + edge, 0]);
      tlList.push([x - edge, z - edge, Math.PI]);
    }
  }
  const tlPoleGeo = new THREE.CylinderGeometry(0.09, 0.11, 4.4, 6);
  tlPoleGeo.translate(0, 2.2, 0);
  const tlBoxGeo = new THREE.BoxGeometry(0.38, 1.05, 0.38);
  tlBoxGeo.translate(0, 4.1, 0);
  const tlRedGeo = new THREE.BoxGeometry(0.2, 0.2, 0.42);
  tlRedGeo.translate(0, 4.4, 0);
  const tlGrnGeo = new THREE.BoxGeometry(0.2, 0.2, 0.42);
  tlGrnGeo.translate(0, 3.8, 0);

  const tlPoles = new THREE.InstancedMesh(tlPoleGeo, poleMat, tlList.length);
  const tlBoxes = new THREE.InstancedMesh(tlBoxGeo, new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.6 }), tlList.length);
  const tlReds = new THREE.InstancedMesh(tlRedGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a }), tlList.length);
  const tlGrns = new THREE.InstancedMesh(tlGrnGeo, new THREE.MeshBasicMaterial({ color: 0x22ee66 }), tlList.length);
  tlList.forEach(([x, z, ry], i) => {
    q.setFromAxisAngle(up, ry);
    m.compose(new THREE.Vector3(x, 0.16, z), q, one);
    tlPoles.setMatrixAt(i, m);
    tlBoxes.setMatrixAt(i, m);
    tlReds.setMatrixAt(i, m);
    tlGrns.setMatrixAt(i, m);
  });
  [tlPoles, tlBoxes, tlReds, tlGrns].forEach((inst) => (inst.instanceMatrix.needsUpdate = true));
  group.add(tlPoles, tlBoxes, tlReds, tlGrns);

  // 5) 港式橙色垃圾桶（每條街角放置，增添街頭生活感）
  const binList = [];
  for (let i = 0; i < lampList.length; i += 3) {
    const [x, z, ry] = lampList[i];
    binList.push([x + Math.sin(ry) * 2.2, z + Math.cos(ry) * 2.2]);
  }
  const binGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.88, 8);
  binGeo.translate(0, 0.44, 0);
  const binMat = new THREE.MeshStandardMaterial({ color: 0xe66a1e, roughness: 0.55 });
  const bins = new THREE.InstancedMesh(binGeo, binMat, binList.length);
  binList.forEach(([x, z], i) => {
    m.makeTranslation(x, 0.16, z);
    bins.setMatrixAt(i, m);
  });
  bins.instanceMatrix.needsUpdate = true;
  group.add(bins);

  // 6) 候車亭（每隔兩個街區放一座，含頂棚＋玻璃背板＋長椅）
  const stopList = [];
  for (let i = 0; i < swList.length; i += 4) {
    const [cx, cz] = swList[i];
    if (reserved.some(([rx, rz]) => rx === cx && rz === cz)) continue;
    stopList.push([cx, cz + padSize / 2 - 1.4]);
  }
  if (stopList.length) {
    const roofG = new THREE.BoxGeometry(4.4, 0.12, 1.6);
    roofG.translate(0, 2.5, 0);
    const backG = new THREE.BoxGeometry(4.2, 2.2, 0.08);
    backG.translate(0, 1.3, -0.7);
    const stopRoofs = new THREE.InstancedMesh(roofG, poleMat, stopList.length);
    const stopGlass = new THREE.InstancedMesh(
      backG,
      new THREE.MeshStandardMaterial({ color: 0x7cb8d8, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.6 }),
      stopList.length,
    );
    stopList.forEach(([x, z], i) => {
      m.makeTranslation(x, 0.16, z);
      stopRoofs.setMatrixAt(i, m);
      stopGlass.setMatrixAt(i, m);
    });
    stopRoofs.instanceMatrix.needsUpdate = true;
    stopGlass.instanceMatrix.needsUpdate = true;
    group.add(stopRoofs, stopGlass);
  }

  return group;
}
