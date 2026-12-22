import { PLACES, GANGS } from "../data/places.js";
import { PLAYER_COLOR } from "../game/Turf.js";

const RANGE = 120; // 小地圖半徑（公尺）
const hex = (n) => "#" + n.toString(16).padStart(6, "0");

/** 朝向向上嘅圓形小地圖。 */
export class Minimap {
  constructor(canvas, world) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.world = world;
    this.size = canvas.width;
    this.S = this.size / 2 / RANGE;
  }

  /** @param s {pos, heading, turf, objective, police[], peds[], vehicles[]} */
  draw(s) {
    const g = this.g;
    const half = this.size / 2;
    const S = this.S;
    g.clearRect(0, 0, this.size, this.size);
    g.save();
    g.beginPath();
    g.arc(half, half, half - 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#1a2030";
    g.fillRect(0, 0, this.size, this.size);
    g.translate(half, half);
    g.rotate(s.heading);
    const px = s.pos.x;
    const pz = s.pos.z;
    const m = (wx, wz) => [-(wx - px) * S, -(wz - pz) * S];

    // 建築（道路 = 留白）
    g.fillStyle = "#38425a";
    for (const b of this.world.colliders) {
      if (b.maxX < px - RANGE || b.minX > px + RANGE || b.maxZ < pz - RANGE || b.minZ > pz + RANGE) continue;
      const [x1, y1] = m(b.maxX, b.maxZ);
      const w = (b.maxX - b.minX) * S;
      const h = (b.maxZ - b.minZ) * S;
      g.fillRect(x1, y1, w, h);
    }

    // 地盤圈
    for (const p of PLACES) {
      if (p.kind !== "turf") continue;
      const [x, y] = m(p.x, p.z);
      g.beginPath();
      g.arc(x, y, p.r * S, 0, Math.PI * 2);
      const own = s.turf.owner[p.id];
      g.fillStyle = hex(own === "player" ? PLAYER_COLOR : GANGS[p.gang].color) + "55";
      g.fill();
    }

    const dot = (wx, wz, color, r = 5) => {
      let [x, y] = m(wx, wz);
      const d = Math.hypot(x, y);
      const lim = half - 10;
      if (d > lim) {
        x = (x / d) * lim;
        y = (y / d) * lim;
      }
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = "#000";
      g.lineWidth = 1.5;
      g.stroke();
    };

    // 地點
    const icon = { garage: "#00e5ff", gas: "#7dff7d", hospital: "#ffffff", police: "#3d7bff", gym: "#ff9f3d", airport: "#b0c4ff", pier: "#ffd54a" };
    for (const p of PLACES) if (icon[p.kind]) dot(p.x, p.z, icon[p.kind], 6);

    for (const v of s.vehicles) dot(v.position.x, v.position.z, "#889", 2.5);
    for (const c of s.police) dot(c.position.x, c.position.z, Math.floor(performance.now() / 250) % 2 ? "#ff3030" : "#3060ff", 4);
    for (const p of s.peds) dot(p.position.x, p.position.z, "#ff5050", 3);
    if (s.objective) dot(s.objective.x, s.objective.z, "#ffd54a", 7);
    g.restore();

    // 玩家箭頭（固定在中心，朝上）
    g.save();
    g.translate(half, half);
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#000";
    g.beginPath();
    g.moveTo(0, -10);
    g.lineTo(7, 8);
    g.lineTo(0, 4);
    g.lineTo(-7, 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}
