/** 地點資料（純資料）。座標 = 街區中心（皆為 60 的倍數 ± 30），整個街區預留為空地。 */

export const GANGS = {
  hk: { id: "hk", name: "東星", color: 0xff3d3d, city: "香港" },
  mo: { id: "mo", name: "疊碼仔", color: 0xffc23d, city: "澳門" },
  tw: { id: "tw", name: "角頭", color: 0x3dd6ff, city: "台灣" },
};

/**
 * kind: garage 車房 | gas 加油站 | hospital 醫院 | police 警署 | gym 拳館 |
 *       airport 機場 | turf 幫派地盤 | mission 任務起點 | pier 碼頭
 */
export const PLACES = [
  { id: "garage", kind: "garage", name: "夜狼車房", x: -30, z: 30, r: 16, color: 0x00e5ff },
  { id: "hospital", kind: "hospital", name: "廣華醫院", x: 30, z: -30, r: 16, color: 0xffffff },
  { id: "police", kind: "police", name: "油麻地警署", x: -30, z: -30, r: 16, color: 0x3d7bff },
  { id: "gym", kind: "gym", name: "強身拳館", x: 30, z: 30, r: 14, color: 0xff9f3d },

  { id: "gas1", kind: "gas", name: "加油站", x: -150, z: 30, r: 16, color: 0x7dff7d },
  { id: "gas2", kind: "gas", name: "加油站", x: 90, z: -90, r: 16, color: 0x7dff7d },
  { id: "gas3", kind: "gas", name: "加油站", x: 210, z: 150, r: 16, color: 0x7dff7d },

  { id: "airport", kind: "airport", name: "赤鱲角機場", x: -210, z: -210, r: 30, color: 0xb0c4ff, extra: [[-150, -210]] },

  { id: "turf_hk1", kind: "turf", gang: "hk", name: "東星地盤・旺角", x: -150, z: -150, r: 20 },
  { id: "turf_hk2", kind: "turf", gang: "hk", name: "東星地盤・深水埗", x: -90, z: 150, r: 20 },
  { id: "turf_mo1", kind: "turf", gang: "mo", name: "疊碼仔地盤・新口岸", x: 30, z: 90, r: 20 },
  { id: "turf_tw1", kind: "turf", gang: "tw", name: "角頭地盤・艋舺", x: 150, z: -150, r: 20 },
  { id: "turf_tw2", kind: "turf", gang: "tw", name: "角頭地盤・夜市", x: 210, z: 30, r: 20 },

  { id: "pier", kind: "pier", name: "葵涌貨櫃碼頭", x: -210, z: 150, r: 20, color: 0xffd54a },
];

/** 預留（不生成建築）的街區中心 */
export function reservedBlocks() {
  const out = [];
  for (const p of PLACES) {
    out.push([p.x, p.z]);
    for (const e of p.extra ?? []) out.push(e);
  }
  return out;
}

export const AIRPORT = {
  heli: { x: -210, z: -210, heading: 0 },
  plane: { x: -200, z: -240, heading: Math.PI / 2 }, // 沿 z=-240 的道路起飛（+X 方向）
};

export const PLAYER_SPAWN = { x: 0, z: -6, heading: 0 };
export const CAR_SPAWN = { x: 0, z: 6, heading: 0 };
