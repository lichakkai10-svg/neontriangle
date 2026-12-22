import { SKILLS } from "../game/Stats.js";

const $ = (id) => document.getElementById(id);
const pct = (v) => `${Math.max(0, Math.min(1, v)) * 100}%`;

/** HUD：數值條、通緝星、任務框、提示與 toast。 */
export class Hud {
  constructor() {
    this.el = {
      money: $("hud-money"),
      stars: $("hud-stars"),
      hp: $("bar-hp"),
      st: $("bar-stamina"),
      fuel: $("bar-fuel"),
      nos: $("bar-nos"),
      car: $("bar-car"),
      rowFuel: $("row-fuel"),
      rowNos: $("row-nos"),
      rowCar: $("row-car"),
      rowSt: $("row-stamina"),
      speed: $("hud-speed"),
      speedVal: $("hud-speed-val"),
      alt: $("hud-alt"),
      prompt: $("hud-prompt"),
      hold: $("hold-bar"),
      mission: $("mission-box"),
      mTitle: $("mission-title"),
      mText: $("mission-text"),
      mTimer: $("mission-timer"),
      toasts: $("toasts"),
      banner: $("banner"),
      mode: $("hud-mode"),
      district: $("hud-district"),
    };
    this._bannerT = 0;
  }

  toast(text, kind = "") {
    const d = document.createElement("div");
    d.className = `toast ${kind}`;
    d.textContent = text;
    this.el.toasts.appendChild(d);
    setTimeout(() => d.remove(), 3300);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  banner(text, kind = "", ms = 2600) {
    this.el.banner.textContent = text;
    this.el.banner.className = kind;
    this.el.banner.hidden = false;
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => (this.el.banner.hidden = true), ms);
  }

  setStars(n, flashing) {
    let h = "";
    for (let i = 0; i < 5; i++) h += i < n ? `<b class="${flashing ? "flash" : ""}">★</b>` : "★";
    this.el.stars.innerHTML = h;
  }

  /** @param s {money, hp, stamina, fuel, nos, carHp, vehicle, speedKmh, alt, prompt, hold, mission, mode} */
  update(s) {
    const e = this.el;
    e.money.textContent = `HK$${Math.round(s.money).toLocaleString()}`;
    e.hp.style.setProperty("--v", pct(s.hp));
    e.st.style.setProperty("--v", pct(s.stamina));
    e.rowSt.hidden = !!s.vehicle;
    const car = s.vehicle === "car";
    e.rowFuel.hidden = !car;
    e.rowCar.hidden = !s.vehicle;
    e.rowNos.hidden = !(car && s.hasNos);
    if (s.vehicle) e.car.style.setProperty("--v", pct(s.carHp));
    if (car) {
      e.fuel.style.setProperty("--v", pct(s.fuel));
      e.nos.style.setProperty("--v", pct(s.nos));
    }
    e.speed.hidden = !s.vehicle;
    if (s.vehicle) {
      e.speedVal.textContent = Math.round(s.speedKmh);
      e.alt.textContent = s.alt > 1.5 ? `高度 ${Math.round(s.alt)}m` : "";
    }
    e.mode.textContent = s.mode;
    if (s.prompt) {
      e.prompt.hidden = false;
      e.prompt.textContent = s.prompt;
    } else e.prompt.hidden = true;
    e.hold.hidden = !(s.hold > 0.01);
    if (!e.hold.hidden) e.hold.firstElementChild.style.width = pct(s.hold);

    if (s.mission) {
      e.mission.hidden = false;
      e.mTitle.textContent = `${s.mission.title}`;
      e.mText.textContent = s.mission.text + (s.mission.count != null ? `（${s.mission.count}）` : "");
      e.mTimer.textContent = s.mission.timer != null ? `${Math.max(0, Math.ceil(s.mission.timer))} 秒` : "";
    } else e.mission.hidden = true;
  }
}

export function renderStats(panel, stats, extra) {
  let h = "";
  for (const [k, name] of Object.entries(SKILLS)) {
    h += `<div>${name} Lv.${stats.level(k)}</div><div class="meter"><i style="width:${stats.progress(k) * 100}%"></i></div><div>${Math.floor(stats.xp[k])} xp</div>`;
  }
  h += `<div>聲望</div><div></div><div>${stats.respect}</div>`;
  if (extra) h += extra;
  panel.innerHTML = h;
}
