/** 可開關的效能除錯面板：FPS、Draw Call、三角面、座標。 */
export class DebugPanel {
  constructor(el) {
    this.el = el;
    this.visible = false;
    this._acc = 0;
  }

  toggle() {
    this.visible = !this.visible;
    this.el.hidden = !this.visible;
  }

  /** 每幀呼叫；內部以 0.25 秒節流更新文字以免 DOM 開銷 */
  update(frameDt, info) {
    if (!this.visible) return;
    this._acc += frameDt;
    if (this._acc < 0.25) return;
    this._acc = 0;
    const p = info.position;
    this.el.textContent =
      `FPS        ${info.fps.toFixed(0)}\n` +
      `Frame      ${(info.frameMs).toFixed(1)} ms\n` +
      `Draw calls ${info.drawCalls}\n` +
      `Triangles  ${info.triangles}\n` +
      `Updates/fr ${info.updates}\n` +
      `State      ${info.state}  (${info.mode})\n` +
      `Pos        ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`;
  }
}
