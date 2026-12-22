# 三城風雲：港澳台開放世界（階段一：引擎底層）

Three.js + 原生 ES Modules，無需建置。於倉庫根目錄執行 `python3 -m http.server 8080`，開啟 `/sancheng/index.html`。

## 結構
```
sancheng/
  index.html          canvas#game-canvas + HUD / 觸控 / 狀態畫面
  styles/style.css    全螢幕、禁滾動／選取／雙擊縮放
  assets/             模型、貼圖（預留）
  src/main.js         組裝入口
  src/core/           EventBus, GameLoop(固定步長), StateMachine, Input, DebugPanel
  src/render/         RenderCore(場景/燈光/霧), CameraRig(第三人稱 Lerp)
  src/game/           World(測試城市), Actors(Player/Car)
```

## 階段一對照（步驟 1–10）
| # | 內容 | 位置 |
|---|------|------|
| 1 | 專案結構 | 資料夾 `src/ assets/ styles/` |
| 2 | 畫布與 HUD | `index.html` |
| 3 | 全螢幕與手勢防護 | `style.css`、`Input._blockGestures` |
| 4 | Three.js 引入 | `index.html` importmap（可改 CDN，供 CodeSandbox 使用） |
| 5 | 固定步長迴圈 | `core/GameLoop.js` |
| 6 | 場景/燈光/霧 | `render/RenderCore.js` |
| 7 | 追蹤攝影機（步行↔駕車） | `render/CameraRig.js` |
| 8 | 輸入管理（鍵盤+觸控） | `core/Input.js` |
| 9 | 除錯面板 F3 / `` ` `` | `core/DebugPanel.js` |
| 10 | 事件匯流排 + 狀態機 | `core/EventBus.js`、`core/StateMachine.js` |

## 操作
WASD／方向鍵移動（A/D 轉向）· E/F 上下車 · Space 煞車（步行為衝刺）· P/Esc 暫停 · F3 除錯。觸控：左半螢幕虛擬搖桿 + 右下按鈕。
