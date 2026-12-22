import { bus } from "./EventBus.js";

const KEY_MAP = {
  KeyW: "up", ArrowUp: "up",
  KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  Space: "brake",
  KeyE: "interact", KeyF: "use",
  ShiftLeft: "boost", ShiftRight: "boost",
  KeyJ: "fire",
  KeyP: "pause", Escape: "pause",
  F3: "debug", Backquote: "debug",
};
/** 只在「按下瞬間」觸發一次的動作 */
const TAP_ACTIONS = new Set(["interact", "pause", "debug"]);

/**
 * 統一輸入管理器：鍵盤 (WASD/方向鍵/空白鍵) + 觸控 (虛擬搖桿 + 按鈕)。
 * - axisX：右為正；axisY：前進為正
 * - held(action)：是否持續按住
 * - consume(action)：讀取並清除「單次點按」
 * 點按動作同時會透過事件匯流排送出 `input:<action>`。
 */
export class InputManager {
  constructor() {
    this.keys = new Set();
    this.taps = new Set();
    this.touchHeld = new Set();
    this.joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
    this.isTouch = false;

    window.addEventListener("keydown", (e) => this._key(e, true));
    window.addEventListener("keyup", (e) => this._key(e, false));
    window.addEventListener("blur", () => this.reset());

    this.mouseFire = false;
    this._bindMouse();
    this._bindTouch();
    this._blockGestures();
  }

  reset() {
    this.keys.clear();
    this.touchHeld.clear();
    this.mouseFire = false;
    this._joyEnd();
  }

  _key(e, down) {
    const action = KEY_MAP[e.code];
    if (!action) return;
    e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (TAP_ACTIONS.has(action)) this._tap(action);
    } else {
      this.keys.delete(e.code);
    }
  }

  _tap(action) {
    this.taps.add(action);
    bus.emit(`input:${action}`);
  }

  _keyHeld(action) {
    for (const code of this.keys) if (KEY_MAP[code] === action) return true;
    return false;
  }

  held(action) {
    if (action === "fire" && this.mouseFire) return true;
    return this._keyHeld(action) || this.touchHeld.has(action);
  }

  consume(action) {
    return this.taps.delete(action);
  }

  clearTaps() {
    this.taps.clear();
  }

  get axisX() {
    const k = (this._keyHeld("right") ? 1 : 0) - (this._keyHeld("left") ? 1 : 0);
    return Math.max(-1, Math.min(1, k + this.joy.x));
  }

  get axisY() {
    const k = (this._keyHeld("up") ? 1 : 0) - (this._keyHeld("down") ? 1 : 0);
    return Math.max(-1, Math.min(1, k + this.joy.y));
  }

  _bindMouse() {
    const canvas = document.getElementById("game-canvas");
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) this.mouseFire = true;
    });
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse") this.mouseFire = false;
    });
  }

  // ---------- 觸控 ----------
  _bindTouch() {
    const touchUI = document.getElementById("touch");
    const zone = document.getElementById("joy-zone");
    const base = document.getElementById("joy-base");
    const knob = document.getElementById("joy-knob");
    const RADIUS = 56;

    // 偵測到觸控才顯示觸控介面
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "touch" && !this.isTouch) {
          this.isTouch = true;
          touchUI.hidden = false;
        }
      },
      { capture: true },
    );
    if (matchMedia("(pointer: coarse)").matches) {
      this.isTouch = true;
      touchUI.hidden = false;
    }

    zone.addEventListener("pointerdown", (e) => {
      if (this.joy.id !== null) return;
      zone.setPointerCapture(e.pointerId);
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX;
      this.joy.oy = e.clientY;
      base.style.display = "block";
      base.style.left = `${e.clientX}px`;
      base.style.top = `${e.clientY}px`;
      knob.style.transform = "translate(0,0)";
    });
    zone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox;
      let dy = e.clientY - this.joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS;
        dy = (dy / len) * RADIUS;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const dead = 0.12;
      const nx = dx / RADIUS;
      const ny = -dy / RADIUS; // 螢幕 y 向下，轉成向前為正
      this.joy.x = Math.abs(nx) < dead ? 0 : nx;
      this.joy.y = Math.abs(ny) < dead ? 0 : ny;
    });
    const end = (e) => {
      if (e.pointerId === this.joy.id) this._joyEnd();
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);

    this._joyBase = base;

    // 按鈕
    touchUI.querySelectorAll(".tbtn").forEach((btn) => {
      const action = btn.dataset.action;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add("active");
        if (TAP_ACTIONS.has(action)) this._tap(action);
        else this.touchHeld.add(action);
      });
      const up = () => {
        btn.classList.remove("active");
        this.touchHeld.delete(action);
      };
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
    });
  }

  _joyEnd() {
    this.joy.id = null;
    this.joy.x = 0;
    this.joy.y = 0;
    if (this._joyBase) this._joyBase.style.display = "none";
  }

  /** 阻擋手勢縮放、雙擊縮放、右鍵／長按選單 */
  _blockGestures() {
    const stop = (e) => e.preventDefault();
    ["gesturestart", "gesturechange", "gestureend", "contextmenu", "dblclick"].forEach((t) =>
      document.addEventListener(t, stop),
    );
    document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    let lastTouchEnd = 0;
    document.addEventListener(
      "touchend",
      (e) => {
        const now = Date.now();
        if (now - lastTouchEnd < 300) e.preventDefault();
        lastTouchEnd = now;
      },
      { passive: false },
    );
  }
}
