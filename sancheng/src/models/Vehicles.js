import * as THREE from "three";

// 共用基礎材質（減少 GPU 狀態切換）
const MAT = {
  glass: new THREE.MeshStandardMaterial({ color: 0x101c28, roughness: 0.08, metalness: 0.92 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.65, metalness: 0.25 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.18, metalness: 0.92 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.05 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.25, metalness: 0.85 }),
  headlight: new THREE.MeshBasicMaterial({ color: 0xfff7d6 }),
  taillight: new THREE.MeshBasicMaterial({ color: 0xff2233 }),
  amber: new THREE.MeshBasicMaterial({ color: 0xffaa1a }),
  plate: new THREE.MeshBasicMaterial({ color: 0xf4f0d8 }),
  redRoof: new THREE.MeshStandardMaterial({ color: 0xb81824, roughness: 0.32, metalness: 0.35 }),
  silverRoof: new THREE.MeshStandardMaterial({ color: 0xd5dce4, roughness: 0.3, metalness: 0.65 }),
};

// 共用輪胎＋五輻輪圈幾何
function makeWheel(radius = 0.38, width = 0.28) {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, MAT.tire);
  tire.castShadow = true;
  const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, MAT.rim);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.04, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, MAT.trim);
  g.add(tire, rim, hub);
  return g;
}

/**
 * 由側面 2D 輪廓擠出（ExtrudeGeometry）生成流線車身：
 * pts 座標系為 [z（前正後負）, y（離地高度）]，最後旋轉令 +Z 為車頭、居中於 X=0。
 */
function extrudeProfile(pts, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
  });
  // Extrude 預設沿 +Z 擠出；把 X(原z) 映射到 +Z，Z(擠出寬度) 映射到 X
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const box = (w, h, d, m, x, y, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
};

/** 建立精細 3D 汽車模型，回傳 { group, bodyMat, lightR?, lightB?, wheels[] } */
export function buildCarMesh(kind, color) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: kind === "sedan" ? 0.24 : 0.34,
    metalness: kind === "sedan" ? 0.62 : 0.42,
  });

  // 依車型決定側面輪廓與尺寸
  const isSUV = kind === "suv";
  const isMinibus = kind === "minibus";
  const isSports = kind === "sedan"; // 夜狼 R34
  const isTaxi = kind === "taxi";
  const isPolice = kind === "police";

  let width = 1.92;
  let bodyPts;
  let glassPts;
  let wheelPos;
  let wheelR = 0.37;

  if (isSports) {
    // 夜狼 R34 寬體雙門跑車：低趴、長車頭、斜擋風玻璃、微翹車尾
    width = 1.98;
    bodyPts = [
      [-2.18, 0.30], [2.22, 0.28], [2.26, 0.56], [2.05, 0.82],
      [1.08, 0.90], [0.46, 1.32], [-0.62, 1.32], [-1.36, 0.94],
      [-2.14, 0.92], [-2.22, 0.62],
    ];
    glassPts = [
      [1.00, 0.92], [0.44, 1.28], [-0.58, 1.28], [-1.26, 0.95],
    ];
    wheelPos = [[-0.95, 1.34], [0.95, 1.34], [-0.95, -1.32], [0.95, -1.32]];
  } else if (isSUV) {
    // 戰術／豪華黑色 SUV：高車身、平直車頂
    width = 2.04;
    wheelR = 0.43;
    bodyPts = [
      [-2.22, 0.40], [2.24, 0.40], [2.26, 0.98], [1.98, 1.10],
      [1.05, 1.14], [0.68, 1.76], [-1.72, 1.76], [-2.14, 1.22],
      [-2.24, 0.96],
    ];
    glassPts = [
      [0.98, 1.15], [0.65, 1.70], [-1.66, 1.70], [-2.02, 1.18],
    ];
    wheelPos = [[-1.0, 1.4], [1.0, 1.4], [-1.0, -1.35], [1.0, -1.35]];
  } else if (isMinibus) {
    // 香港紅獸小巴：高方廂體、大前擋風玻璃
    width = 2.0;
    wheelR = 0.39;
    bodyPts = [
      [-2.35, 0.36], [2.35, 0.36], [2.40, 1.10], [2.15, 2.05],
      [-2.25, 2.05], [-2.38, 1.20],
    ];
    glassPts = [
      [2.28, 1.18], [2.08, 1.94], [-2.18, 1.94], [-2.28, 1.18],
    ];
    wheelPos = [[-0.96, 1.42], [0.96, 1.42], [-0.96, -1.38], [0.96, -1.38]];
  } else {
    // 房車／紅冠的士／警車：標準三廂比例
    width = 1.88;
    bodyPts = [
      [-2.14, 0.34], [2.16, 0.34], [2.20, 0.72], [1.96, 0.88],
      [1.04, 0.94], [0.56, 1.44], [-0.74, 1.44], [-1.36, 0.98],
      [-2.10, 0.94], [-2.18, 0.66],
    ];
    glassPts = [
      [0.98, 0.96], [0.54, 1.39], [-0.70, 1.39], [-1.28, 1.00],
    ];
    wheelPos = [[-0.90, 1.32], [0.90, 1.32], [-0.90, -1.30], [0.90, -1.30]];
  }

  // 主車身
  const body = new THREE.Mesh(extrudeProfile(bodyPts, width, 0.08), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 車窗（略寬於車身側壁微凸出，形成真實前後與側面玻璃反光）
  const glass = new THREE.Mesh(extrudeProfile(glassPts, width - 0.14, 0.03), MAT.glass);
  group.add(glass);

  // 底盤深色裙邊
  group.add(box(width - 0.12, 0.18, 4.1, MAT.trim, 0, 0.28, 0));

  // 前後保險桿與進氣格柵
  const frontZ = isMinibus ? 2.40 : isSUV ? 2.26 : isSports ? 2.26 : 2.20;
  const rearZ = isMinibus ? -2.38 : isSUV ? -2.24 : isSports ? -2.22 : -2.18;
  group.add(box(width * 0.62, 0.22, 0.08, MAT.trim, 0, 0.56, frontZ));
  group.add(box(width * 0.58, 0.04, 0.09, MAT.chrome, 0, 0.62, frontZ + 0.01));
  group.add(box(0.46, 0.14, 0.05, MAT.plate, 0, 0.42, frontZ + 0.02));
  group.add(box(0.46, 0.14, 0.05, MAT.plate, 0, 0.56, rearZ - 0.02));

  // 頭燈與尾燈
  const lampY = isSUV ? 0.88 : isMinibus ? 0.84 : 0.68;
  for (const sx of [-1, 1]) {
    group.add(box(0.38, 0.14, 0.08, MAT.headlight, sx * (width * 0.34), lampY, frontZ));
    group.add(box(0.14, 0.12, 0.08, MAT.amber, sx * (width * 0.44), lampY, frontZ - 0.02));
    // 尾燈（夜狼 R34 雙圓尾燈感）
    group.add(box(0.42, 0.14, 0.08, MAT.taillight, sx * (width * 0.34), lampY + 0.06, rearZ));
    // 側後視鏡
    group.add(box(0.22, 0.12, 0.14, bodyMat, sx * (width * 0.52), lampY + 0.38, 0.68));
  }

  // 車輪
  const wheels = [];
  for (const [wx, wz] of wheelPos) {
    const w = makeWheel(wheelR, isSports ? 0.32 : 0.27);
    w.position.set(wx, wheelR, wz);
    group.add(w);
    wheels.push(w);
  }

  // 專屬車型套件
  let lightR = null;
  let lightB = null;
  if (isSports) {
    // 夜狼 R34：GT 大尾翼 + 雙出排氣管 + 前下巴擾流
    group.add(box(width * 0.94, 0.07, 0.34, MAT.trim, 0, 1.24, -1.96));
    for (const sx of [-0.62, 0.62]) group.add(box(0.08, 0.32, 0.22, MAT.trim, sx, 1.08, -1.96));
    group.add(box(width * 0.96, 0.08, 0.24, MAT.trim, 0, 0.26, 2.24));
    for (const sx of [-0.52, -0.34]) group.add(box(0.11, 0.11, 0.22, MAT.chrome, sx, 0.34, -2.24));
  } else if (isTaxi) {
    // 紅冠的士：銀色車頂 + 發光 TAXI 燈箱
    group.add(box(width - 0.22, 0.12, 1.38, MAT.silverRoof, 0, 1.46, -0.1));
    group.add(box(0.56, 0.18, 0.24, MAT.headlight, 0, 1.60, 0.1));
  } else if (isMinibus) {
    // 紅獸小巴：紅色頂條 + 車頭路線牌
    group.add(box(width + 0.02, 0.32, 4.46, MAT.redRoof, 0, 1.94, -0.04));
    group.add(box(1.1, 0.24, 0.06, MAT.amber, 0, 1.90, 2.22));
  } else if (isPolice) {
    // 警車：藍紅側條 + 前防撞架 + 紅藍爆閃警燈
    for (const sx of [-1, 1]) {
      group.add(box(0.04, 0.16, 3.6, new THREE.MeshBasicMaterial({ color: 0x1b5cff }), sx * (width / 2 + 0.01), 0.72, 0));
    }
    group.add(box(1.15, 0.38, 0.14, MAT.trim, 0, 0.56, frontZ + 0.12));
    group.add(box(1.26, 0.08, 0.28, MAT.trim, 0, 1.48, -0.08));
    lightR = box(0.56, 0.16, 0.26, new THREE.MeshBasicMaterial({ color: 0xff2222 }), -0.34, 1.58, -0.08);
    lightB = box(0.56, 0.16, 0.26, new THREE.MeshBasicMaterial({ color: 0x2266ff }), 0.34, 1.58, -0.08);
    group.add(lightR, lightB);
  } else if (isSUV) {
    // SUV 車頂行李架
    for (const sx of [-0.72, 0.72]) group.add(box(0.08, 0.08, 2.1, MAT.trim, sx, 1.82, -0.45));
  }

  return { group, bodyMat, lightR, lightB, wheels };
}
