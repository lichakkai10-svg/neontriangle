# 三城風雲 × 霓虹三角（P2：GTA 核心系統垂直切片）

Three.js（jsDelivr CDN）+ 原生 ES Modules，**零建置、100% 獨立資料夾**，可直接喺 CodeSandbox 或任何靜態伺服器運行。

- **CodeSandbox 一鍵開啟**：`https://codesandbox.io/s/github/lichakkai10-svg/neontriangle/tree/sancheng-phase2/sancheng`
- **本機運行**：於 `sancheng/` 目錄執行 `npm start`（或 `python3 -m http.server 8080`），開啟 `index.html`（加 `?cheat=1` 可啟用測試快捷鍵）。

完整整合藍圖見 [`docs/MASTER_PLAN.md`](./docs/MASTER_PLAN.md)。

## 結構
```
sancheng/
  index.html            canvas#game-canvas + HUD / 小地圖 / 車房 / 觸控 / 狀態畫面
  styles/style.css      全螢幕、禁滾動／選取／雙擊縮放 + GTA 式 HUD
  docs/MASTER_PLAN.md   《三城風雲 × 霓虹三角》整合總計劃
  assets/               模型、貼圖（預留）
  src/main.js           組裝入口、互動與主迴圈
  src/data/             places.js（地點與幫派）、missions.js（8 格任務資料）
  src/core/             EventBus, GameLoop(固定步長), StateMachine, Input, DebugPanel
  src/render/           RenderCore(場景/燈光/霧), CameraRig(步行/駕車/飛行 Lerp), Effects, PlacesView
  src/ai/               Nav.js（格子路網導航與防卡位）
  src/game/             World, Actors(Player/Car/Ped), Aircraft(直升機/小飛機), Fleet,
                        Stats(屬性成長), Save(localStorage), Traffic(港澳靠左/台灣靠右),
                        Police(通緝與警車), Combat(射擊/近戰), Turf(地盤佔領), Missions(任務引擎)
  src/ui/               Hud, Minimap, Shop(夜狼車房)
```

## 已實作系統（P1 + P2）
- **引擎底層（P1）**：固定步長主迴圈、三套追蹤鏡頭（步行／駕車／飛行）、統一輸入（鍵盤＋觸控＋滑鼠）、效能除錯面板、事件匯流排與狀態機。
- **屬性成長**：駕駛、體力、力量、槍法、飛行（Lv.0–10，「用就升」）＋ 聲望，暫停畫面可查看進度條。
- **載具／入油／車房**：油箱與耗油、加油站長按 F 入油、夜狼車房改裝（引擎／輪胎／防彈／氮氣／維修／噴漆換牌降星）、路上搶車。
- **搶飛機**：赤鱲角機場停放「海鷹直升機」與「雲雀小飛機」，偷機即觸發通緝。
- **通緝與車流**：熱度 0–100 → 通緝級 1–5、警車路網追捕與甩警；AI 車流於港澳靠左、台灣靠右行駛。
- **幫派地盤**：5 個地盤（東星／疊碼仔／角頭），長按 F 噴漆觸發 3 波幫派戰，勝利後每分鐘收租。
- **故事任務**：S1「葵涌交收」、S2「漆咸道突圍」，附 8 格任務說明，失敗可重試。
- **存檔**：`localStorage` 自動存檔（現金、屬性、地盤、已完成任務、座駕改裝與油量），主選單支援「繼續遊戲」。

## 操作
- `WASD`／方向鍵：移動／駕駛（飛機：俯仰與傾斜）
- `Shift`：衝刺／氮氣／飛機加油門／直升機下降
- `Space`：煞車／直升機上升／飛機減油門
- `E`：上下車、進車房、拳館、醫院、接任務
- `F`（長按）：入油、噴漆佔領地盤、接收任務物資
- `J`／滑鼠左鍵：開槍（自動瞄準）／近身出拳
- `P`／`Esc`：暫停（查看屬性與存檔）
- `F3`／`` ` ``：切換除錯面板
