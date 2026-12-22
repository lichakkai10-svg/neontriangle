import * as THREE from "three";
import { bus } from "./core/EventBus.js";
import { GameLoop } from "./core/GameLoop.js";
import { StateMachine, GameState } from "./core/StateMachine.js";
import { InputManager } from "./core/Input.js";
import { DebugPanel } from "./core/DebugPanel.js";
import { RenderCore } from "./render/RenderCore.js";
import { CameraRig } from "./render/CameraRig.js";
import { World, districtAt } from "./game/World.js";
import { Player, Car } from "./game/Actors.js";

const $ = (id) => document.getElementById(id);

// ---------- 初始化 ----------
const core = new RenderCore($("game-canvas"));
const input = new InputManager();
const state = new StateMachine(GameState.MENU);
const debug = new DebugPanel($("debug-panel"));
const rig = new CameraRig(core.camera);
const world = new World(core.scene);

const player = new Player();
const car = new Car();
core.scene.add(player.group, car.group);

let driving = false;
let district = null;
const hud = {
  mode: $("hud-mode"),
  district: $("hud-district"),
  prompt: $("hud-prompt"),
  speed: $("hud-speed"),
  speedVal: $("hud-speed-val"),
};

function resetWorld() {
  driving = false;
  car.occupied = false;
  player.group.visible = true;
  player.teleport(0, -6, 0);
  player.speed = 0;
  car.teleport(0, 4, 0);
  car.speed = 0;
  rig.setMode("walk");
  rig.snap();
  setHudMode();
}

function setHudMode() {
  hud.mode.textContent = driving ? "駕車" : "步行";
  hud.speed.hidden = !driving;
}

function enterCar() {
  driving = true;
  car.occupied = true;
  player.group.visible = false;
  rig.setMode("drive");
  setHudMode();
  bus.emit("player:enterVehicle", car);
}

function exitCar() {
  driving = false;
  car.occupied = false;
  // 下車：站在車輛左側
  const side = new THREE.Vector3(Math.cos(car.heading), 0, -Math.sin(car.heading)).multiplyScalar(2.4);
  player.teleport(car.position.x + side.x, car.position.z + side.z, car.heading);
  world.resolve(player.position, player.radius);
  player.group.visible = true;
  rig.setMode("walk");
  setHudMode();
  bus.emit("player:exitVehicle", car);
}

// ---------- 狀態與事件 ----------
bus.on("state:enter", ({ state: s, prev }) => {
  input.reset();
  input.clearTaps();
  if (s === GameState.PLAYING && prev === GameState.MENU) resetWorld();
  if (s === GameState.PLAYING && prev === GameState.RESULT) resetWorld();
});

bus.on("input:pause", () => {
  if (state.is(GameState.PLAYING)) state.go(GameState.PAUSED);
  else if (state.is(GameState.PAUSED)) state.go(GameState.PLAYING);
});
bus.on("input:debug", () => debug.toggle());

$("btn-start").onclick = () => state.go(GameState.PLAYING);
$("btn-resume").onclick = () => state.go(GameState.PLAYING);
$("btn-quit").onclick = () => state.go(GameState.MENU);
$("btn-result").onclick = () => state.go(GameState.RESULT, { title: "測試任務", reward: 0 });
$("btn-result-ok").onclick = () => state.go(GameState.MENU);
bus.on("state:enter", ({ state: s, data }) => {
  if (s === GameState.RESULT) $("result-text").textContent = `${data?.title ?? "任務"} 完成（階段一測試結算畫面）`;
});

// ---------- 主迴圈 ----------
function update(dt) {
  if (!state.is(GameState.PLAYING)) return;

  if (input.consume("interact")) {
    if (driving) exitCar();
    else if (player.position.distanceTo(car.position) < 4.5) enterCar();
  }

  if (driving) {
    car.update(dt, input, world);
    player.snapshot();
    player.position.copy(car.position);
  } else {
    player.update(dt, input, world);
    car.update(dt, input, world); // 無人車輛自然滑行停止
  }
  bus.emit("world:update", dt);
}

const camTarget = { position: new THREE.Vector3(), heading: 0, speed: 0 };
let menuAngle = 0;

function render(alpha, frameDt) {
  const t0 = performance.now();
  player.interpolate(alpha);
  car.interpolate(alpha);

  const focus = driving ? car : player;

  if (state.is(GameState.PLAYING) || state.is(GameState.PAUSED)) {
    camTarget.position.copy(focus.renderPos);
    camTarget.heading = focus.renderHeading;
    camTarget.speed = focus.speed;
    // 暫停時凍結攝影機（dt = 0）
    rig.update(state.is(GameState.PLAYING) ? frameDt : 0, camTarget);
  } else {
    // 主選單 / 結算：環繞展示
    menuAngle += frameDt * 0.12;
    core.camera.position.set(Math.sin(menuAngle) * 45, 22, Math.cos(menuAngle) * 45);
    core.camera.lookAt(0, 6, 0);
    rig.snap();
  }

  core.followSun(focus.renderPos);
  core.render();

  // HUD
  if (state.is(GameState.PLAYING)) {
    const d = districtAt(focus.renderPos.x);
    if (d !== district) {
      district = d;
      hud.district.textContent = d.name;
      bus.emit("district:change", d);
    }
    if (driving) {
      hud.speedVal.textContent = Math.round(Math.abs(car.speed) * 3.6);
      hud.prompt.hidden = true;
    } else {
      const near = player.position.distanceTo(car.position) < 4.5;
      hud.prompt.hidden = !near;
      if (near) hud.prompt.textContent = input.isTouch ? "點「上/下車」上車" : "按 E 上車";
    }
  }

  debug.update(frameDt, {
    fps: loop.fps,
    frameMs: performance.now() - t0,
    drawCalls: core.drawCalls,
    triangles: core.triangles,
    updates: loop.updatesLastFrame,
    state: state.state,
    mode: driving ? "drive" : "walk",
    position: focus.renderPos,
  });
}

const loop = new GameLoop({ update, render });
resetWorld();
loop.start();

// 切換分頁自動暫停
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.is(GameState.PLAYING)) state.go(GameState.PAUSED);
});

// 供除錯／後續階段使用
window.__game = { core, input, state, bus, loop, player, car, world, rig };
