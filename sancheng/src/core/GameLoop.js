/**
 * 固定時間步長主迴圈（Fixed Timestep）。
 * - update(dt)：以固定 dt（預設 1/60 秒）累積執行，確保物理確定性
 * - render(alpha, frameDt)：每個 rAF 呼叫一次，alpha 為步間插值係數 (0..1)
 */
export class GameLoop {
  constructor({ update, render, step = 1 / 60, maxSubSteps = 5 }) {
    this.update = update;
    this.render = render;
    this.step = step;
    this.maxSubSteps = maxSubSteps;
    this.accumulator = 0;
    this.last = 0;
    this.running = false;
    this._raf = 0;
    this._tick = this._tick.bind(this);
    // 除錯用統計
    this.fps = 0;
    this._frames = 0;
    this._fpsTime = 0;
    this.updatesLastFrame = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
  }

  _tick(now) {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._tick);

    // 限制單幀最大時間，避免切分頁回來後「死亡螺旋」
    let frameDt = (now - this.last) / 1000;
    this.last = now;
    if (frameDt > 0.25) frameDt = 0.25;

    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxSubSteps) {
      this.update(this.step);
      this.accumulator -= this.step;
      steps++;
    }
    if (steps === this.maxSubSteps) this.accumulator = 0; // 丟棄無法追上的時間
    this.updatesLastFrame = steps;

    this.render(this.accumulator / this.step, frameDt);

    // FPS（每 0.5 秒取樣）
    this._frames++;
    this._fpsTime += frameDt;
    if (this._fpsTime >= 0.5) {
      this.fps = this._frames / this._fpsTime;
      this._frames = 0;
      this._fpsTime = 0;
    }
  }
}
