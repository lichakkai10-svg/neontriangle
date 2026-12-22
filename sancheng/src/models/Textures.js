import * as THREE from "three";

const cache = new Map();
const cached = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
};

function makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 柏油路面貼圖（細微顆粒、車轍磨損） */
export function asphaltTex() {
  return cached("asphalt", () =>
    makeCanvas(256, 256, (g, w, h) => {
      g.fillStyle = "#22252c";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const v = 26 + ((i * 37) % 28);
        g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        g.fillRect((i * 73) % w, (i * 139) % h, 2, 2);
      }
      // 淡淡車輪胎痕
      g.fillStyle = "rgba(0,0,0,0.12)";
      g.fillRect(46, 0, 26, h);
      g.fillRect(184, 0, 26, h);
    }),
  );
}

/** 行人路地磚貼圖（香港灰磚格子） */
export function sidewalkTex() {
  return cached("sidewalk", () =>
    makeCanvas(256, 256, (g, w, h) => {
      g.fillStyle = "#6c717a";
      g.fillRect(0, 0, w, h);
      const step = 32;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const d = ((x * 7 + y * 13) % 18) - 9;
          g.fillStyle = `rgb(${112 + d},${116 + d},${122 + d})`;
          g.fillRect(x + 1, y + 1, step - 2, step - 2);
        }
      }
      g.strokeStyle = "rgba(30,34,40,0.45)";
      g.lineWidth = 2;
      for (let i = 0; i <= w; i += step) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
      }
    }),
  );
}

/** 建築立面貼圖（回傳 { map, emissiveMap }，令黃昏／夜晚窗戶有真實點燈感） */
export function facadeTex(style) {
  return cached(`facade_${style}`, () => {
    const W = 512, H = 512;
    const cCol = document.createElement("canvas");
    const cEmi = document.createElement("canvas");
    cCol.width = cEmi.width = W;
    cCol.height = cEmi.height = H;
    const g = cCol.getContext("2d");
    const e = cEmi.getContext("2d");
    e.fillStyle = "#000";
    e.fillRect(0, 0, W, H);

    // 固定偽隨機，令每種立面穩定
    let seed = style.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    if (style === "hk_tower") {
      // 香港玻璃幕牆摩天樓
      g.fillStyle = "#263547";
      g.fillRect(0, 0, W, H);
      const cols = 16, rows = 16;
      const cw = W / cols, rh = H / rows;
      for (let r = 0; r < rows; r++) {
        // 樓層結構橫樑
        g.fillStyle = "#1a2430";
        g.fillRect(0, r * rh, W, 6);
        const bandLit = rnd() < 0.45;
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 3, y = r * rh + 7, ww = cw - 6, wh = rh - 10;
          const lit = bandLit ? rnd() < 0.72 : rnd() < 0.16;
          if (lit) {
            const warm = rnd() < 0.35;
            g.fillStyle = warm ? "#ffe4b0" : "#cce8ff";
            e.fillStyle = warm ? "#ffcf80" : "#9bd4ff";
            e.fillRect(x, y, ww, wh);
          } else {
            const b = 55 + Math.floor(rnd() * 35);
            g.fillStyle = `rgb(${b - 12},${b + 8},${b + 28})`;
          }
          g.fillRect(x, y, ww, wh);
        }
      }
    } else if (style === "hk_tonglau") {
      // 香港舊區唐樓：風化混凝土、鐵窗框、冷氣機、晾衫影
      g.fillStyle = "#958d82";
      g.fillRect(0, 0, W, H);
      // 垂直雨漬
      for (let i = 0; i < 40; i++) {
        g.fillStyle = "rgba(40,36,30,0.08)";
        g.fillRect(rnd() * W, 0, 4 + rnd() * 14, H);
      }
      const cols = 8, rows = 8;
      const cw = W / cols, rh = H / rows;
      for (let r = 0; r < rows; r++) {
        // 露台／樓層線腳
        g.fillStyle = "#7a7369";
        g.fillRect(0, r * rh, W, 5);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 10, y = r * rh + 12, ww = cw - 20, wh = rh - 24;
          g.fillStyle = "#2b3036";
          g.fillRect(x - 2, y - 2, ww + 4, wh + 4);
          const lit = rnd() < 0.34;
          if (lit) {
            g.fillStyle = "#ffd995";
            e.fillStyle = "#ffc76e";
            e.fillRect(x, y, ww, wh);
          } else {
            g.fillStyle = "#3c4652";
          }
          g.fillRect(x, y, ww, wh);
          // 窗格十字
          g.fillStyle = "#5a564f";
          g.fillRect(x + ww / 2 - 1, y, 2, wh);
          g.fillRect(x, y + wh / 2 - 1, ww, 2);
          // 冷氣外機（白灰小盒）
          if (rnd() < 0.65) {
            g.fillStyle = "#cbc9c2";
            g.fillRect(x + ww - 14, y + wh - 11, 14, 10);
            g.fillStyle = "#444";
            g.fillRect(x + ww - 12, y + wh - 9, 8, 6);
          }
        }
      }
    } else if (style === "mo_arcade") {
      // 澳門葡式粉黃／粉紅外牆＋綠色百葉拱窗
      g.fillStyle = "#e6cfa0";
      g.fillRect(0, 0, W, H);
      const cols = 8, rows = 8;
      const cw = W / cols, rh = H / rows;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = "#f4ebd8";
        g.fillRect(0, r * rh, W, 7);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 14, y = r * rh + 14, ww = cw - 28, wh = rh - 24;
          // 白色拱框
          g.fillStyle = "#f7f3e8";
          g.fillRect(x - 4, y - 4, ww + 8, wh + 8);
          // 綠色百葉窗翼
          g.fillStyle = "#2d6a4f";
          g.fillRect(x - 7, y, 5, wh);
          g.fillRect(x + ww + 2, y, 5, wh);
          const lit = rnd() < 0.38;
          if (lit) {
            g.fillStyle = "#ffe5a8";
            e.fillStyle = "#ffd070";
            e.fillRect(x, y, ww, wh);
          } else {
            g.fillStyle = "#31424a";
          }
          g.fillRect(x, y, ww, wh);
        }
      }
    } else {
      // 台灣磁磚大樓＋鐵窗格
      g.fillStyle = "#b7a99b";
      g.fillRect(0, 0, W, H);
      // 細小二丁掛磁磚縫
      g.strokeStyle = "rgba(70,60,55,0.18)";
      g.lineWidth = 1;
      for (let y = 0; y < H; y += 16) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      }
      const cols = 8, rows = 8;
      const cw = W / cols, rh = H / rows;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = "#8a7e72";
        g.fillRect(0, r * rh, W, 5);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 9, y = r * rh + 12, ww = cw - 18, wh = rh - 22;
          const lit = rnd() < 0.36;
          if (lit) {
            g.fillStyle = "#fff0c4";
            e.fillStyle = "#ffd98c";
            e.fillRect(x, y, ww, wh);
          } else {
            g.fillStyle = "#35414c";
          }
          g.fillRect(x, y, ww, wh);
          // 台灣鋁窗／鐵窗欄杆
          g.strokeStyle = "#cfd5dc";
          g.lineWidth = 1.5;
          g.strokeRect(x, y, ww, wh);
          for (let gx = x + 6; gx < x + ww; gx += 7) {
            g.beginPath(); g.moveTo(gx, y); g.lineTo(gx, y + wh); g.stroke();
          }
        }
      }
    }

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const emissiveMap = new THREE.CanvasTexture(cEmi);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
    return { map, emissiveMap };
  });
}

/** 貨櫃波紋鋼板貼圖 */
export function containerTex(baseHex = "#b03a2e", code = "EVERGO") {
  return cached(`cont_${baseHex}_${code}`, () =>
    makeCanvas(256, 128, (g, w, h) => {
      g.fillStyle = baseHex;
      g.fillRect(0, 0, w, h);
      // 波紋直條陰影
      for (let x = 0; x < w; x += 8) {
        g.fillStyle = "rgba(0,0,0,0.18)";
        g.fillRect(x, 6, 3, h - 12);
        g.fillStyle = "rgba(255,255,255,0.1)";
        g.fillRect(x + 3, 6, 2, h - 12);
      }
      g.fillStyle = "rgba(255,255,255,0.85)";
      g.font = "bold 28px system-ui, sans-serif";
      g.fillText(code, 22, 58);
      g.font = "12px monospace";
      g.fillText("HK 40HC · 30480KG", 22, 82);
    }),
  );
}

/** 霓虹／店舖招牌貼圖（戲仿品牌） */
export function signTex(text, bg = "#140b24", fg = "#00f6ff", border = "#ff2d95") {
  return cached(`sign_${text}_${bg}_${fg}`, () =>
    makeCanvas(256, 96, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = border;
      g.lineWidth = 6;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = fg;
      g.font = "bold 40px 'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2 + 2);
    }),
  );
}
