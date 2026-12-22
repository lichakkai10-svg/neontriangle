import { bus } from "./EventBus.js";

export const GameState = Object.freeze({
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  RESULT: "result", // 任務結算
  SHOP: "shop", // 車房改裝
});

/** 允許的狀態轉換表 */
const TRANSITIONS = {
  [GameState.MENU]: [GameState.PLAYING],
  [GameState.PLAYING]: [GameState.PAUSED, GameState.RESULT, GameState.MENU, GameState.SHOP],
  [GameState.SHOP]: [GameState.PLAYING, GameState.PAUSED],
  [GameState.PAUSED]: [GameState.PLAYING, GameState.RESULT, GameState.MENU],
  [GameState.RESULT]: [GameState.MENU, GameState.PLAYING],
};

export class StateMachine {
  constructor(initial = GameState.MENU) {
    this.state = null;
    this.enter(initial, null);
  }

  is(state) {
    return this.state === state;
  }

  can(next) {
    return !!TRANSITIONS[this.state]?.includes(next);
  }

  go(next, data) {
    if (!this.can(next)) {
      console.warn(`[State] illegal transition ${this.state} -> ${next}`);
      return false;
    }
    const prev = this.state;
    bus.emit("state:exit", { state: prev, next });
    this.enter(next, prev, data);
    return true;
  }

  enter(next, prev, data) {
    this.state = next;
    document.body.dataset.state = next;
    bus.emit("state:enter", { state: next, prev, data });
    bus.emit("state:change", { state: next, prev, data });
  }
}
