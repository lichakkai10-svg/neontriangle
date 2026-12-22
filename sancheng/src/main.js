import * as THREE from "three";
import { bus } from "./core/EventBus.js";
import { GameLoop } from "./core/GameLoop.js";
import { StateMachine, GameState } from "./core/StateMachine.js";
import { InputManager } from "./core/Input.js";
import { DebugPanel } from "./core/DebugPanel.js";
import { RenderCore } from "./render/RenderCore.js";
import { CameraRig } from "./render/CameraRig.js";
import { Effects } from "./render/Effects.js";
import { PlacesView } from "./render/PlacesView.js";
import { World, districtAt } from "./game/World.js";
import { Player, Car } from "./game/Actors.js";
import { Helicopter, Plane } from "./game/Aircraft.js";
import { Fleet } from "./game/Fleet.js";
import { Stats } from "./game/Stats.js";
import { Save } from "./game/Save.js";
import { Police } from "./game/Police.js";
import { Traffic } from "./game/Traffic.js";
import { Combat } from "./game/Combat.js";
import { Turf } from "./game/Turf.js";
import { Missions } from "./game/Missions.js";
import { Hud, renderStats } from "./ui/Hud.js";
import { Minimap } from "./ui/Minimap.js";
import { Shop } from "./ui/Shop.js";
import { PLACES, AIRPORT, PLAYER_SPAWN, CAR_SPAWN } from "./data/places.js";

const $ = (id) => document.getElementById(id);
const HOSPITAL = PLACES.find((p) => p.id === "hospital");
const POLICE_ST = PLACES.find((p) => p.id === "police");

// ================================================================= 初始化
const core = new RenderCore($("game-canvas"));
const input = new InputManager();
const state = new StateMachine(GameState.MENU);
const debug = new DebugPanel($("debug-panel"));
const rig = new CameraRig(core.camera);
const world = new World(core.scene);
const view = new PlacesView(core.scene);
view.addRunway();
const fx = new Effects(core.scene);
const fleet = new Fleet(core.scene);
const stats = new Stats();
const police = new Police(fleet);
const traffic = new Traffic(fleet, 16);
const combat = new Combat({ scene: core.scene, world, fx, stats, fleet });
const turf = new Turf({ combat, view });
const missions = new Missions({ combat, fleet, police, stats, scene: core.scene });
const hud = new Hud();
const minimap = new Minimap($("minimap"), world);

const player = new Player();
core.scene.add(player.group);

const game = {
  money: 500,
  spend(n) {
    if (n > this.money) return false;
    this.money -= n;
    return true;
  },
  police,
  hud,
};
const shop = new Shop(game);

let myCar = null;
let heli = null;
let plane = null;
let veh = null; // 玩家目前駕駛嘅載具
let prompt = "";
let district = null;
let playTime = 0;
let uiAcc = 0;
let saveAcc = 0;
let started = false;

const key = (k, touch) => (input.isTouch ? `點「${touch}」` : `按 ${k}`);

// ================================================================= 載具生成
function spawnMyCar(saved) {
  if (myCar) fleet.remove(myCar);
  myCar = new Car({ color: saved?.paint ?? 0x00e5ff, kind: "sedan" });
  myCar.teleport(CAR_SPAWN.x, CAR_SPAWN.z, CAR_SPAWN.heading);
  if (saved?.mods) Object.assign(myCar.mods, saved.mods);
  myCar.fuel = saved?.fuel ?? myCar.tank;
  fleet.add(myCar);
}
function spawnHeli() {
  if (heli) fleet.remove(heli);
  heli = new Helicopter();
  heli.teleport(AIRPORT.heli.x, AIRPORT.heli.z, AIRPORT.heli.heading);
  fleet.add(heli);
}
function spawnPlane() {
  if (plane) fleet.remove(plane);
  plane = new Plane();
  plane.teleport(AIRPORT.plane.x, AIRPORT.plane.z, AIRPORT.plane.heading);
  fleet.add(plane);
}

// ================================================================= 進出載具
function enter(v) {
  if (veh || !v || v.wrecked || v.crashed) return;
  veh = v;
  v.occupied = true;
  if (v.type === "car") {
    v.skill = stats.level("driving");
    v.speedCap = Infinity;
    if (v.traffic) {
      delete v.traffic;
      v.ctrl = null;
      police.addHeat(8, "偷車");
      hud.toast("搶車！", "bad");
    } else if (v.police) {
      police.addHeat(20, "偷警車");
      hud.toast("搶警車！", "bad");
    }
  } else if (!v.stolen) {
    v.stolen = true;
    police.addHeat(45, "偷機");
    hud.toast("偷機！機場特警出動", "bad");
  }
  player.group.visible = false;
  player.speed = 0;
  bus.emit("player:enterVehicle", v);
}

function canExit(v) {
  if (v.type === "car") return Math.abs(v.speed) < 8;
  return v.position.y < 1.5 && Math.abs(v.speed) < 12;
}

function exitVehicle(force = false) {
  const v = veh;
  if (!v) return;
  if (!force && !canExit(v)) return;
  v.occupied = false;
  v.skill = 0;
  const side = new THREE.Vector3(Math.cos(v.heading), 0, -Math.sin(v.heading)).multiplyScalar(v.type === "air" ? 4.5 : 2.4);
  player.teleport(v.position.x + side.x, v.position.z + side.z, v.heading);
  world.resolve(player.position, player.radius);
  player.group.visible = true;
  veh = null;
  bus.emit("player:exitVehicle", v);
}

// ================================================================= 重置／存檔
function collectSave() {
  return {
    v: 1,
    money: game.money,
    stats: stats.toJSON(),
    turf: turf.toJSON(),
    missions: missions.toJSON(),
    car: myCar ? { mods: myCar.mods, paint: myCar.paint, fuel: myCar.fuel } : null,
  };
}
function saveGame() {
  if (!started) return;
  Save.write(collectSave());
}

function resetWorld(data) {
  game.money = data?.money ?? 500;
  stats.load(data?.stats ?? {});
  turf.reset();
  if (data?.turf) turf.load(data.turf);
  if (missions.active) missions.fail("reset");
  missions.load(data?.missions);
  veh = null;
  player.group.visible = true;
  player.hp = player.maxHp;
  player.stamina = player.maxStamina(stats);
  player.teleport(PLAYER_SPAWN.x, PLAYER_SPAWN.z, PLAYER_SPAWN.heading);
  player.speed = 0;
  spawnMyCar(data?.car);
  spawnHeli();
  spawnPlane();
  police.clear();
  combat.clear();
  if (!traffic.cars.length) traffic.init(player.position);
  rig.snap();
  started = true;
}

function respawn(at, label) {
  exitVehicle(true);
  player.hp = player.maxHp;
  player.stamina = player.maxStamina(stats);
  player.teleport(at.x, at.z + 14, Math.PI);
  player.speed = 0;
  police.clear();
  combat.clear("turf");
  hud.banner(label, label === "拉咗" ? "busted" : "");
}

function wasted() {
  const fee = Math.min(450, game.money);
  game.money -= fee;
  respawn(HOSPITAL, "掛咗");
  hud.toast(`送院治療，醫療費 HK$${fee}`, "bad");
}

bus.on("player:busted", () => {
  if (state.state !== GameState.PLAYING) return;
  const fine = Math.floor(game.money * 0.1);
  game.money -= fine;
  if (missions.active) missions.fail("拉咗");
  respawn(POLICE_ST, "拉咗");
  hud.toast(`被捕，罰款 HK$${fine}`, "bad");
});

// ================================================================= 事件
bus.on("state:enter", ({ state: s, prev }) => {
  input.reset();
  input.clearTaps();
  if (s === GameState.PLAYING && prev === GameState.MENU) resetWorld(pendingLoad ?? null);
  if (s === GameState.PAUSED) {
    renderStats($("stats-panel"), stats, `<div>地盤</div><div></div><div>${turf.playerCount}/${turf.turfs.length}</div><div>已完成任務</div><div></div><div>${missions.completed.size}</div>`);
    saveGame();
  }
  if (s === GameState.SHOP) shop.open(veh);
  if (s === GameState.MENU) {
    $("btn-continue").hidden = !Save.load();
    saveGame();
  }
});

let pendingLoad = null;
$("btn-continue").hidden = !Save.load();
$("btn-continue").onclick = () => {
  pendingLoad = Save.load();
  state.go(GameState.PLAYING);
};
$("btn-start").onclick = () => {
  Save.clear();
  pendingLoad = null;
  state.go(GameState.PLAYING);
};
$("btn-resume").onclick = () => state.go(GameState.PLAYING);
$("btn-quit").onclick = () => state.go(GameState.MENU);
$("btn-shop-close").onclick = () => state.go(GameState.PLAYING);
$("btn-result-ok").onclick = () => state.go(GameState.PLAYING);

bus.on("input:pause", () => {
  if (state.is(GameState.PLAYING)) state.go(GameState.PAUSED);
  else if (state.is(GameState.PAUSED) || state.is(GameState.SHOP)) state.go(GameState.PLAYING);
});
bus.on("input:debug", () => debug.toggle());

bus.on("stat:levelup", ({ name, level }) => hud.toast(`${name} 提升至 Lv.${level}`, "gold"));
bus.on("wanted:change", ({ stars, reason }) => {
  hud.setStars(stars, false);
  if (stars > 0 && reason) hud.toast(`通緝級 ${stars}（${reason}）`, "bad");
  if (stars === 0 && reason === "decay") hud.toast("已甩開警察", "good");
});
bus.on("ped:killed", ({ ped, cash }) => {
  game.money += cash;
  stats.gain("shooting", 2);
  if (ped.tag === "turf") police.addHeat(2, "槍戰");
  hud.toast(`+HK$${cash}`, "good");
});
bus.on("turf:warStart", (t) => hud.toast(`${t.name}：幫派戰開始！`, "bad"));
bus.on("turf:wave", ({ wave, total }) => hud.toast(`第 ${wave}/${total} 波敵人`, "bad"));
bus.on("turf:warEnd", ({ won, turf: t, reason }) => {
  if (won) {
    stats.addRespect(10);
    game.money += 1000;
    hud.banner("地盤佔領", "", 2200);
    hud.toast(`佔領 ${t.name}！每分鐘收租 +HK$300`, "gold");
  } else hud.toast(`佔領失敗（${reason}）`, "bad");
});
bus.on("turf:income", (n) => {
  game.money += n;
  hud.toast(`地盤收入 +HK$${n}`, "good");
});
let hitCool = 0;
bus.on("vehicle:crash", ({ a, b, rel }) => {
  const mine = a === veh ? a : b === veh ? b : null;
  if (!mine || hitCool > 0) return;
  const other = mine === a ? b : a;
  if (other.kind === "police" && rel > 6) {
    police.addHeat(10, "撞警車");
    hitCool = 3;
  } else if (other.kind === "civ" && rel > 8) {
    police.addHeat(3, "肇事");
    hitCool = 3;
  }
});

function showResult(title, ok, m, text) {
  $("result-title").textContent = title;
  $("result-title").style.color = ok ? "#8dff8d" : "#ff5b5b";
  $("mission-meta").innerHTML = Object.entries(m.meta).map(([k, v]) => `<div><b>${k}</b>：${v}</div>`).join("");
  $("result-text").textContent = text;
  if (state.can(GameState.RESULT)) state.go(GameState.RESULT);
}
bus.on("mission:start", (m) => hud.toast(`任務：${m.title}`, "gold"));
bus.on("mission:done", ({ mission, reward }) => {
  game.money += reward.money;
  saveGame();
  showResult("搞掂", true, mission, `${mission.title} 完成！獎勵 HK$${reward.money.toLocaleString()}，聲望 +${reward.respect ?? 0}`);
});
bus.on("mission:fail", ({ mission, reason }) => {
  if (reason === "reset") return;
  showResult("搞砸", false, mission, `${mission.title} 失敗：${reason}。回到起點再接任務即可重試。`);
});

// ================================================================= 互動
function placeAt(pos) {
  return PLACES.find((p) => Math.hypot(pos.x - p.x, pos.z - p.z) < p.r);
}

function interactions(dt) {
  const pos = veh ? veh.position : player.position;
  const place = placeAt(pos);
  const useHeld = input.held("use");
  const tapE = input.consume("interact");
  prompt = "";

  if (veh) {
    if (place?.kind === "gas" && veh.type === "car") {
      if (veh.fuel >= veh.tank - 0.05) prompt = "油箱已滿";
      else if (Math.abs(veh.speed) > 3) prompt = "停車後入油";
      else {
        prompt = `${input.isTouch ? "長按「長按」" : "按住 F"} 入油（HK$2／L）`;
        if (useHeld) {
          const liters = Math.min(8 * dt, veh.tank - veh.fuel);
          const cost = liters * 2;
          if (game.money >= cost) {
            game.money -= cost;
            veh.fuel += liters;
          } else prompt = "現金不足";
        }
      }
    } else if (place?.kind === "garage" && veh.type === "car") {
      if (Math.abs(veh.speed) < 4) {
        prompt = `${key("E", "上下車")} 進入車房改裝`;
        if (tapE) return void state.go(GameState.SHOP);
      } else prompt = "減速入車房";
    }
    if (tapE) exitVehicle();
    else if (!prompt && !canExit(veh) && veh.type === "air") prompt = "降落後先可下機";
    return;
  }

  // ---- 步行
  const nearVeh = fleet.nearest(player.position, 7, (v) => !v.occupied && !v.crashed && !v.wrecked && (v.type === "air" ? true : Math.hypot(v.position.x - player.position.x, v.position.z - player.position.z) < 4.6));
  if (nearVeh) {
    const name = nearVeh.type === "air"
      ? (nearVeh.kind === "heli" ? "海鷹直升機" : "雲雀小飛機")
      : nearVeh.kind === "police" ? "警車"
      : nearVeh.kind === "taxi" ? "紅冠的士"
      : nearVeh.kind === "minibus" ? "紅獸小巴"
      : nearVeh.kind === "civ" ? "民用房車（搶車）"
      : nearVeh.kind === "suv" ? "黑色 SUV"
      : "夜狼 R34";
    prompt = `${key("E", "上下車")} 駕駛 ${name}`;
    if (tapE) enter(nearVeh);
    return;
  }

  if (!place) return;
  switch (place.kind) {
    case "gym":
      prompt = `${key("E", "上下車")} 練拳（HK$300：力量＋體力）`;
      if (tapE) {
        if (game.spend(300)) {
          stats.gain("strength", 50);
          stats.gain("stamina", 30);
          hud.toast("操完拳！力量、體力經驗提升", "good");
        } else hud.toast("現金不足", "bad");
      }
      break;
    case "hospital":
      if (player.hp < player.maxHp) {
        prompt = `${key("E", "上下車")} 治療（HK$100）`;
        if (tapE && game.spend(100)) {
          player.hp = player.maxHp;
          hud.toast("已治療", "good");
        }
      }
      break;
    case "pier": {
      const m = missions.availableAt("pier");
      if (missions.active) prompt = "";
      else if (m) {
        prompt = `${key("E", "上下車")} 接任務：${m.title}`;
        if (tapE) missions.start(m.id);
      } else prompt = "暫無新任務";
      break;
    }
    case "turf":
      if (turf.owner[place.id] === "player") prompt = "已佔領：每分鐘收租";
      else if (turf.war) prompt = `幫派戰進行中（餘 ${combat.count("turf")} 人）`;
      else prompt = `${input.isTouch ? "長按「長按」" : "按住 F"} 噴漆佔領（${place.name}）`;
      break;
    case "garage":
      prompt = "把車開進來改裝";
      break;
  }
}

// ================================================================= 主迴圈
function update(dt) {
  if (!state.is(GameState.PLAYING)) return;
  playTime += dt;
  hitCool = Math.max(0, hitCool - dt);

  interactions(dt);
  if (!state.is(GameState.PLAYING)) return; // 進入車房

  // 玩家／載具
  if (veh) {
    player.snapshot();
    player.position.copy(veh.position);
  } else {
    player.update(dt, input, world, stats);
    combat.playerAttack(dt, player, input);
  }
  for (const v of fleet.list) {
    if (v.type === "car") v.update(dt, input, world);
    else v.update(dt, input, world, stats);
    if (v.kind === "police") v.animate(playTime);
  }
  fleet.collide();

  // 玩家載具狀態
  if (veh) {
    if (veh.type === "car") {
      if (Math.abs(veh.speed) > 18) stats.gain("driving", dt * 0.8);
      if (veh.wrecked) {
        hud.toast("座駕報廢！", "bad");
        player.hurt(20);
        exitVehicle(true);
      }
    } else if (veh.crashed) {
      fx.explode(veh.position, 9);
      player.hurt(veh.kind === "plane" ? 90 : 70);
      hud.toast("墜機！", "bad");
      veh.position.y = 0;
      exitVehicle(true);
    }
  }
  // 無人機隻墜毀亦爆炸；損毀航空器一段時間後重生
  for (const a of [heli, plane]) {
    if (a?.crashed && !a.boomed) {
      a.boomed = true;
      fx.explode(a.position, 8);
    }
    if (a?.crashed && !a.occupied) {
      a.deadT = (a.deadT ?? 0) + dt;
      if (a.deadT > 30) a === heli ? spawnHeli() : spawnPlane();
    }
  }

  // 被車撞（步行）
  if (!veh) {
    for (const v of fleet.list) {
      if (v.type !== "car" || Math.abs(v.speed) < 5) continue;
      if (Math.hypot(v.position.x - player.position.x, v.position.z - player.position.z) < v.radius + 0.6 && (player._hitT ?? 0) <= 0) {
        player.hurt(Math.min(30, Math.abs(v.speed) * 1.6));
        player._hitT = 0.7;
        v.speed *= 0.6;
      }
    }
    player._hitT = Math.max(0, (player._hitT ?? 0) - dt);
  }

  const pp = veh ? veh.position : player.position;
  const airborne = veh?.type === "air" && veh.position.y > 6;
  const dead = player.hp <= 0;

  traffic.update(dt, pp);
  police.update(dt, { playerPos: pp, onFoot: !veh, playerSpeed: veh ? Math.abs(veh.speed) : 0, player });
  combat.update(dt, { player, playerPos: pp, playerVeh: veh, airborne });
  turf.update(dt, { playerPos: pp, onFoot: !veh, useHeld: input.held("use"), dead, blocked: !!missions.active });
  missions.update(dt, { playerPos: pp, playerVeh: veh, onFoot: !veh, useHeld: input.held("use"), dead });
  fx.update(dt);
  if (dead) wasted();

  saveAcc += dt;
  if (saveAcc > 20) {
    saveAcc = 0;
    saveGame();
  }
}

const camTarget = { position: new THREE.Vector3(), heading: 0, speed: 0 };
let menuAngle = 0;

function render(alpha, frameDt) {
  const t0 = performance.now();
  player.interpolate(alpha);
  for (const v of fleet.list) v.interpolate(alpha);
  combat.interpolate(alpha);
  view.update(playTime);

  const focus = veh ?? player;
  const playing = state.is(GameState.PLAYING);

  if (playing || state.is(GameState.PAUSED) || state.is(GameState.SHOP)) {
    camTarget.position.copy(focus.renderPos);
    camTarget.heading = focus.renderHeading;
    camTarget.speed = focus.speed;
    rig.setMode(veh ? (veh.type === "air" ? "fly" : "drive") : "walk");
    rig.update(playing ? frameDt : 0, camTarget);
  } else {
    menuAngle += frameDt * 0.12;
    core.camera.position.set(Math.sin(menuAngle) * 45, 22, Math.cos(menuAngle) * 45);
    core.camera.lookAt(0, 6, 0);
    rig.snap();
  }
  core.followSun(focus.renderPos);
  core.render();

  if (playing) {
    const d = districtAt(focus.renderPos.x);
    if (d !== district) {
      district = d;
      hud.el.district.textContent = d.name;
      bus.emit("district:change", d);
    }
    minimap.draw({
      pos: focus.renderPos,
      heading: focus.renderHeading,
      turf,
      objective: missions.objective,
      police: police.cars,
      peds: combat.peds.filter((p) => p.alive),
      vehicles: fleet.list.filter((v) => v.kind === "civ"),
    });
    uiAcc += frameDt;
    if (uiAcc > 0.066) {
      uiAcc = 0;
      hud.setStars(police.stars, police.stars > 0 && police.unseen > 5);
      hud.update({
        money: game.money,
        hp: player.hp / player.maxHp,
        stamina: player.stamina / player.maxStamina(stats),
        vehicle: veh ? (veh.type === "air" ? "air" : "car") : null,
        hasNos: veh?.mods?.nos,
        fuel: veh?.fuel / veh?.tank,
        nos: veh?.nos / 100,
        carHp: veh ? veh.hp / veh.maxHp : 0,
        speedKmh: veh ? Math.abs(veh.speed) * 3.6 : 0,
        alt: veh?.position?.y ?? 0,
        prompt,
        hold: Math.max(turf.holdFrac ?? 0, missions.holdFrac ?? 0),
        mission: missions.objective,
        mode: veh ? (veh.type === "air" ? (veh.kind === "heli" ? "直升機" : "飛機") : "駕車") : "步行",
      });
    }
  }

  debug.update(frameDt, {
    fps: loop.fps,
    frameMs: performance.now() - t0,
    drawCalls: core.drawCalls,
    triangles: core.triangles,
    updates: loop.updatesLastFrame,
    state: `${state.state} v${fleet.list.length} p${combat.peds.length}`,
    mode: veh ? veh.kind : "walk",
    position: focus.renderPos,
  });
}

const loop = new GameLoop({ update, render });
spawnMyCar();
spawnHeli();
spawnPlane();
traffic.init(player.position);
hud.setStars(0);
loop.start();

// 切換分頁自動暫停 + 存檔
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.is(GameState.PLAYING)) state.go(GameState.PAUSED);
});
window.addEventListener("pagehide", saveGame);

// ================================================================= 測試用快捷鍵（網址加 ?cheat=1）
if (new URLSearchParams(location.search).has("cheat")) {
  window.addEventListener("keydown", (e) => {
    if (!state.is(GameState.PLAYING)) return;
    if (e.code.startsWith("Digit")) {
      const p = PLACES[Number(e.code.slice(5)) - 1];
      if (p) {
        const t = veh ?? player;
        t.teleport(p.x, p.z + 10, veh ? veh.heading : 0, veh?.type === "air" ? veh.position.y : 0);
      }
    }
    if (e.code === "KeyK") game.money += 10000;
    if (e.code === "KeyH") police.addHeat(30, "cheat");
    if (e.code === "KeyL") for (const k of Object.keys(stats.xp)) stats.gain(k, 150);
    if (e.code === "KeyG") player.hp = player.maxHp;
  });
}

window.__game = { core, input, state, bus, loop, player, world, rig, fleet, stats, police, turf, missions, combat, game, get veh() { return veh; }, get myCar() { return myCar; }, heli: () => heli, plane: () => plane };
