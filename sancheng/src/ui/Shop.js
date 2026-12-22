const $ = (id) => document.getElementById(id);

const PAINTS = [
  ["夜藍", 0x00e5ff],
  ["暗黑", 0x15151a],
  ["血紅", 0xd01e2e],
  ["荔枝綠", 0x2ecc71],
  ["銀灰", 0xb8bec8],
  ["金黃", 0xf1c40f],
];

/** 車房改裝介面；回傳購買結果由 game（含 money）處理。 */
export class Shop {
  constructor(game) {
    this.game = game; // {money, spend(n), police, hud}
    this.list = $("shop-list");
    this.moneyEl = $("shop-money");
    this.car = null;
  }

  open(car) {
    this.car = car;
    this.render();
  }

  _item(title, sub, price, onBuy, disabled = false) {
    const d = document.createElement("div");
    d.className = "shop-item";
    d.innerHTML = `<div>${title}<small>${sub}</small></div>`;
    const b = document.createElement("button");
    b.textContent = price > 0 ? `HK$${price.toLocaleString()}` : "已滿";
    b.disabled = disabled || price <= 0 || this.game.money < price;
    b.onclick = () => {
      if (this.game.spend(price)) {
        onBuy();
        this.render();
      }
    };
    d.appendChild(b);
    this.list.appendChild(d);
  }

  render() {
    const car = this.car;
    const g = this.game;
    this.moneyEl.textContent = `現金 HK$${Math.round(g.money).toLocaleString()}`;
    this.list.innerHTML = "";
    if (!car) return;
    const m = car.mods;
    const tier = (key, name, base, desc) =>
      this._item(`${name} Lv.${m[key]}/3`, desc, m[key] >= 3 ? 0 : base * (m[key] + 1), () => (m[key]++, null));
    tier("engine", "引擎", 800, "+8% 極速、+10% 加速");
    tier("tires", "輪胎", 600, "+8% 轉向抓地");
    tier("armor", "防彈車身", 1000, "−15% 撞擊／槍擊傷害");
    this._item("氮氣 (Shift)", "短時間爆發加速", m.nos ? 0 : 1500, () => (m.nos = true));
    const need = Math.ceil((car.maxHp - car.hp) * 8);
    this._item("維修", `車況 ${Math.round((car.hp / car.maxHp) * 100)}%`, need, () => car.repair());
    const paintCost = 400;
    for (const [name, hex] of PAINTS) {
      const wanted = g.police.stars > 0;
      this._item(
        `<span class="swatch" style="background:#${hex.toString(16).padStart(6, "0")}"></span>噴漆・${name}`,
        wanted ? "同時換牌：通緝級 −2" : "外觀",
        paintCost,
        () => {
          car.setPaint(hex);
          if (g.police.stars > 0) {
            g.police.reduceStars(2);
            g.hud.toast("換牌噴漆：通緝級下降", "good");
          }
        },
      );
    }
  }
}
