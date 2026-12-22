import * as THREE from "three";

/** 兩種視角預設：步行（近、低、廣）與駕車（遠、高、隨速度拉遠 FOV） */
const PRESETS = {
  walk:  { distance: 5.5,  height: 2.6, lookHeight: 1.4, fov: 60, lag: 8 },
  drive: { distance: 10.0, height: 4.2, lookHeight: 1.2, fov: 68, lag: 5 },
  fly:   { distance: 18.0, height: 6.0, lookHeight: 2.0, fov: 72, lag: 4 },
};

const damp = (k, dt) => 1 - Math.exp(-k * dt); // 與幀率無關的 Lerp 係數

/** 第三人稱追蹤攝影機，支援步行／駕車視角平滑過渡。 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = "walk";
    this.cur = { ...PRESETS.walk }; // 當前（已插值）參數
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.yaw = 0;
    this._first = true;
  }

  setMode(mode) {
    this.mode = mode;
  }

  /** @param target {{position:Vector3, heading:number, speed:number}} */
  update(dt, target) {
    const goal = PRESETS[this.mode];
    // 參數過渡
    const kp = damp(3, dt);
    for (const k of Object.keys(goal)) this.cur[k] += (goal[k] - this.cur[k]) * kp;

    // 以航向角平滑追隨（處理 ±π 迴繞）
    let dy = target.heading - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * (this._first ? 1 : damp(this.cur.lag * 0.6, dt));

    const back = this.cur.distance + Math.min(Math.abs(target.speed), 40) * 0.05;
    const desired = new THREE.Vector3(
      target.position.x - Math.sin(this.yaw) * back,
      target.position.y + this.cur.height,
      target.position.z - Math.cos(this.yaw) * back,
    );
    const lookGoal = new THREE.Vector3(target.position.x, target.position.y + this.cur.lookHeight, target.position.z);

    if (this._first) {
      this.pos.copy(desired);
      this.look.copy(lookGoal);
      this._first = false;
    } else {
      this.pos.lerp(desired, damp(this.cur.lag, dt));
      this.look.lerp(lookGoal, damp(this.cur.lag * 1.5, dt));
    }

    if (this.pos.y < 1.2) this.pos.y = 1.2; // 攝影機不入地
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);

    const fov = this.cur.fov + Math.min(Math.abs(target.speed) / 40, 1) * 10;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  snap() {
    this._first = true;
  }
}
