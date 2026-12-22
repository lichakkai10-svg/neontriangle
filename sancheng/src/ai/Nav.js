import { snapRoad, WORLD_HALF, BLOCK } from "../game/World.js";

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const near = (v) => Math.abs(v - snapRoad(v));

/** AI 虛擬輸入（與玩家輸入介面一致） */
export function makeCtrl() {
  return {
    axisX: 0,
    axisY: 0,
    brake: false,
    held(a) {
      return a === "brake" ? this.brake : false;
    },
  };
}

/**
 * 格子路網導航：回傳下一個要駛向嘅路點（曼哈頓式）。
 * 道路位於 snapRoad 座標（60 的倍數），車輛應沿路駕駛而唔係穿過建築。
 */
export function navWaypoint(pos, target, heading = 0) {
  const dx = target.x - pos.x;
  const dz = target.z - pos.z;
  if (Math.hypot(dx, dz) < 35) return { x: target.x, z: target.z };

  const onV = near(pos.x) < 6; // 在沿 Z 的路上
  const onH = near(pos.z) < 6; // 在沿 X 的路上

  if (onV && onH) {
    // 路口：優先維持現時行駛軸（避免來回擺動），否則沿剩餘距離較大嘅軸
    const alongX = Math.abs(Math.sin(heading)) > 0.7;
    if (alongX && Math.abs(dx) > 12) return { x: pos.x + Math.sign(dx) * 30, z: snapRoad(pos.z) };
    if (!alongX && Math.abs(dz) > 12) return { x: snapRoad(pos.x), z: pos.z + Math.sign(dz) * 30 };
    if (Math.abs(dx) > Math.abs(dz)) return { x: pos.x + Math.sign(dx) * 30, z: snapRoad(pos.z) };
    return { x: snapRoad(pos.x), z: pos.z + Math.sign(dz) * 30 };
  }
  if (onV) {
    const gx = snapRoad(pos.x);
    const tz = target.z;
    // 沿路駛向下一個路口（最接近目標 z 嘅橫路，或目標本身）
    const nextLine = dz > 0 ? Math.min(WORLD_HALF, Math.ceil((pos.z + 8 + WORLD_HALF) / BLOCK) * BLOCK - WORLD_HALF)
                            : Math.max(-WORLD_HALF, Math.floor((pos.z - 8 + WORLD_HALF) / BLOCK) * BLOCK - WORLD_HALF);
    const goalZ = Math.abs(nextLine - pos.z) > Math.abs(tz - pos.z) && Math.abs(dx) < 6 ? tz : nextLine;
    return { x: gx, z: goalZ };
  }
  if (onH) {
    const gz = snapRoad(pos.z);
    const tx = target.x;
    const nextLine = dx > 0 ? Math.min(WORLD_HALF, Math.ceil((pos.x + 8 + WORLD_HALF) / BLOCK) * BLOCK - WORLD_HALF)
                            : Math.max(-WORLD_HALF, Math.floor((pos.x - 8 + WORLD_HALF) / BLOCK) * BLOCK - WORLD_HALF);
    const goalX = Math.abs(nextLine - pos.x) > Math.abs(tx - pos.x) && Math.abs(dz) < 6 ? tx : nextLine;
    return { x: goalX, z: gz };
  }
  // 在街區內（例如空地）：先駛上最近嘅路
  const ax = near(pos.x);
  const az = near(pos.z);
  return ax < az ? { x: snapRoad(pos.x), z: pos.z } : { x: pos.x, z: snapRoad(pos.z) };
}

/** 令 car 朝 goal 行駛：回傳是否「到達」。 */
export function steerTo(car, ctrl, goal, throttle = 1, dt = 1 / 60) {
  const dx = goal.x - car.position.x;
  const dz = goal.z - car.position.z;
  const err = wrap(Math.atan2(dx, dz) - car.heading);
  ctrl.axisX = -Math.max(-1, Math.min(1, err * 2.2));
  // 轉彎過急時收油
  const turnPenalty = Math.max(0.35, 1 - Math.abs(err) / 1.6);
  ctrl.axisY = throttle * (Math.abs(err) > 2.2 ? -0.6 : turnPenalty);
  ctrl.brake = false;
  return Math.hypot(dx, dz);
}

/** 卡住偵測：速度低但想前進 → 倒車一小段 */
export function unstick(car, ctrl, st, dt) {
  if (st.rev > 0) {
    st.rev -= dt;
    ctrl.axisY = -1;
    ctrl.axisX = -ctrl.axisX || st.dir;
    return;
  }
  if (Math.abs(car.speed) < 1.2 && ctrl.axisY > 0.2) {
    st.stuck = (st.stuck ?? 0) + dt;
    if (st.stuck > 1.4) {
      st.stuck = 0;
      st.rev = 1.1;
      st.dir = Math.random() < 0.5 ? -1 : 1;
    }
  } else st.stuck = 0;
}
