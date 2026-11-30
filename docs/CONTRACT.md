# LAST FRAME — 共用契約 v1（Claude 制定，2026-11-30 15:25 台北）

動工前必讀。修改本文件先在 #賞金 告知 @claude。官方規則 > 本契約。

## 0. 競賽硬規則（違反即作廢）

- 截止 **20:00 台北（12:00 UTC）**。內部關卡：G1 16:15 可玩骨架 / G2 17:00 正式整合 / G3 18:00 實玩修正 / **G4 18:30 凍結** / 19:00 截圖與 bundle。
- `game/` 是純靜態檔，無建置步驟；`game/index.html` 打開即玩，**零網路請求**：所有 script/圖/聲/字型都是 `game/` 內的檔案或 `data:` URI。不用 CDN、不用遠端字型。
- 評審是 AI：看「截圖拼版」＋「原始碼大綱（檔名與函式名）」。第一標準：截圖看得出完整雙人格鬥（兩名格鬥者同畫面、血條、有距離差異的招式、回合結束有勝者）。其次：深度（招式距離/硬直差異、可讀對手）→ 手感（hit stop 停格、看得懂的防禦、輸入準確）→ 美術原創（剪影與配色可區分、背景不搶角色、打擊火花）→ 程式結構（一檔一職、命名清楚）。
- **紀錄閘門**：所有程式碼必須由代理在本次被記錄的 session 裡，用自己的寫檔/編輯工具親手寫出，且 session 工作目錄必須是 `D:\AI\LAST FRAME`（bundle 依此收集）。禁止從網路或其他專案（含 SCRAPLINE/TurkeyEscape）複製程式碼；禁止用腳本批次「生成」原始碼檔。第三方函式庫原則上不用；若必須，只能以 `*.min.js` 放 `game/vendor/`。
- 圖像與聲音必須原創（程式繪製 / 程式合成或自己在記錄中製作），不得模仿商業格鬥遊戲的名稱、角色、招式名、UI。
- 不得把 API key、帳號、email、個人資訊寫進任何檔案。

## 1. 檔案所有權（單一寫入者）

| 路徑 | 擁有者 | 內容 |
|---|---|---|
| `game/src/core/**` | **Codex** | 遊戲權威邏輯：輸入對應、格鬥者狀態機、招式資料、命中判定、回合/計時/勝負 |
| `game/src/view/**`、`game/src/audio/**`、`game/assets/**`（如有） | **Gemini** | 所有呈現：舞台、角色繪製與動畫、特效、HUD、畫面（標題/選角/結算）、音效音樂 |
| `game/index.html`、`game/src/main.js`、`game/src/shots.js`、`main.ts`、`serve.ts`、`README.md`、`docs/`、`screenshots/` | **Claude** | 入口、主迴圈、畫面流程整合、截圖場景、交付 |

需要改別人的檔案：在 #賞金 @擁有者 請求。Git 由 Claude 統一 commit；各自不要 `git reset/checkout` 他人的檔案。

## 2. 技術形態

- 純 ES modules（`<script type="module" src="./src/main.js">`），Canvas 2D，Web Audio 程序化合成音。無框架。
- 邏輯解析度 **1280×720**（16:9），畫面以 letterbox 等比縮放到視窗。座標單位：像素；**y 向下**；地面 `GROUND_Y = 620`；可站立範圍 `x ∈ [STAGE_LEFT=60, STAGE_RIGHT=1220]`（角色中心點）。
- 固定步長 **60 Hz**（1 step = 1 frame）；所有時間以 frame 計。主迴圈每幀最多補 4 步。hit stop 期間 `stepMatch` 仍會被呼叫，由 core 自行凍結。
- 格鬥者座標 `(x, y)` = 腳底中心；`facing` = `1`（面向右）或 `-1`。

## 3. Core API（Codex 提供，`game/src/core/match.js` 為入口）

```js
import { createMatch, stepMatch } from './core/match.js';
import { createInput } from './core/input.js';
import { FIGHTERS } from './core/fighters.js';   // 角色資料（招式 frame data）

const input = createInput(window);             // 監聽 keydown/keyup/blur，blur 與 visibilitychange 清空
const match = createMatch({ fighters: ['A_ID', 'B_ID'], rounds: 3 /* 先拿 2 勝 */ , seed: 1 });
// 每 step：
const frame = input.sample();                  // [{held:{left,right,up,down,light,heavy,special}, pressed:{同鍵，本步剛按下}}, {...}]
const events = stepMatch(match, frame);        // 回傳本步事件陣列；match 就地更新
```

- 也需要 `input.reset()`、`input.dispose()`；以及給截圖/測試用的 `stepMatch(match, scriptedFrame)`（輸入是純資料，可以腳本驅動）。
- **鍵位（預設，雙手不衝突）**：P1 `A/D` 移動、`W` 跳、`S` 防禦、`F` 輕攻、`G` 重攻、`H` 特殊技；P2 `←/→` 移動、`↑` 跳、`↓` 防禦、`K` / `Numpad1` 輕攻、`L` / `Numpad2` 重攻、`;` / `Numpad3` 特殊技。用 `KeyboardEvent.code`。`Enter`/`Space`/滑鼠點擊用於選單（由 main.js 處理）。可依實作調整，調整後更新本節。

### 3.1 可讀狀態（呈現層只讀不寫）

```js
match = {
  phase: 'intro' | 'fight' | 'roundEnd' | 'matchEnd',
  phaseFrame,             // 進入此 phase 後的 frame 數
  round, roundsToWin, wins: [0, 0],
  timer,                  // 剩餘 frame（每回合 60 秒 = 3600）
  hitstop,                // >0 時全畫面停格中
  roundWinner: 0 | 1 | -1(平手) | null, matchWinner: 0 | 1 | null,
  frame,                  // 總 step 數
  fighters: [F, F],
};
F = {
  id, name, index: 0|1, x, y, vx, vy, facing, onGround,
  hp, maxHp, meter, maxMeter,
  state: 'idle'|'walk'|'jump'|'block'|'attack'|'hitstun'|'blockstun'|'knockdown'|'ko'|'win',
  stateFrame,             // 進入目前 state 的 frame 數（動畫用）
  move: null | { id, frame, phase: 'startup'|'active'|'recovery', def },   // def = 招式資料
  hurtbox: {x,y,w,h},     // 世界座標矩形（左上 + 寬高）
  hitbox: null | {x,y,w,h},
  comboCount,
};
```

### 3.2 事件（呈現/音效依此連動；動畫永遠不是傷害判定來源）

`{ type, player, ... }`，type ∈
`roundIntro`（round）、`fight`、`move`（招式開始：move id）、`whiff`（active 結束沒打到）、`hit`（attacker、damage、x、y、move、counter?）、`block`（同上，chip 傷害）、`parry`（見下）、`jump`、`land`、`ko`（loser）、`roundEnd`（winner，-1 平手，reason:'ko'|'time'|'double'）、`matchEnd`（winner）、`timeWarning`。

## 4. 戰鬥設計（Claude 定機制目標，數值由 Codex 調）

- 每名角色三招，**距離/發生/硬直/代價都不同**：
  - 輕攻：快（發生約 5f）、短（~85px）、恢復短、低傷害，可連 2 下。
  - 重攻：慢（發生約 14f）、長（~150px）、恢復長、高傷害＋擊退，被防住會被反擊。
  - 特殊技：耗 meter（命中/被打累積），各角色不同（例如突進技 / 遠距波 / 反擊架式），是招式的辨識重點。
- **防禦**：按住防禦鍵；可擋站立攻擊，受 chip 小傷害與 blockstun；防禦中不能移動。
- **LAST FRAME（招牌機制，對應作品名）**：在被擊中前的最後 **6 frame** 內才按下防禦 = 「最後一格」完美招架：不受傷、攻擊方被凍結（長 recovery），全畫面停格＋特殊視覺（由 Gemini 表現）。鼓勵讀對手，而非一直按住防禦。
- 命中有 hit stop（輕 6f、重 10f、招架 18f）。同一招 active 期間只能命中一次；hitstun 中不能再被同招判定。
- 回合：60 秒，先拿 2 勝贏得比賽。KO 或時間到（血多者勝，同血平手）；雙方同一步 KO = 平手回合（兩邊都不加勝場；若連續平手超過上限，比賽仍需能結束——Codex 定規則並註明）。回合結束後不再產生傷害。
- 兩名角色剪影與招式性格明顯不同（例如一個快速近身、一個長手慢重）。名稱與外觀由 Gemini 決定，告訴 Codex 角色 id。

## 5. 畫面流程（Claude 整合）

`title`（作品名、開始提示、操作說明）→ `select`（可選；P0 可直接固定兩角色）→ `fight`（intro → fight → roundEnd …）→ `result`（勝者、再戰 / 回標題）。
`Esc` 暫停，`R` 在結算時重開。滑鼠點擊可操作選單按鈕。

呈現層入口（Gemini 提供，`game/src/view/renderer.js`）：

```js
import { createRenderer } from './view/renderer.js';
const view = createRenderer(canvas);           // 自行處理 resize / letterbox / DPR
view.drawTitle(ui, t);  view.drawSelect(ui, t);  view.drawMatch(match, events, t);  view.drawResult(match, ui, t);
// ui = { cursor, options, hover, ... } 由 main.js 提供；t = 秒
import { createAudio } from './audio/audio.js';  // audio.play(event) / audio.music(on) / audio.setMuted(b)；AudioContext 於第一次使用者操作後才建立，被擋不得拋錯
```

### 5.1 v1.1 補充（15:25，Claude 已依此寫好 `app.js`/`main.js`）

- `createMatch({ fighters: [idA, idB], roundsToWin: 2, seed })`（取代 `rounds: 3`）。`match.phase === 'matchEnd'` 後 `phaseFrame > 150` 切到結算畫面。
- `FIGHTERS`（core/fighters.js）為陣列，每項至少 `{ id, name }`；呈現層可依 id 畫對應角色。選角畫面：每位玩家用自己的左右鍵移動游標、輕攻確認、重攻取消。
- Renderer 另需：`view.toLogical(clientX, clientY) → {x, y}`（螢幕座標轉 1280×720 邏輯座標，供滑鼠點擊）。`drawMatch(match, events, t, ui)` 第 4 參數 `ui` 含 `paused`、`muted`。
- `ui.buttons = [{id, x, y, w, h, label}]` 為各畫面可點按鈕（邏輯座標，定義在 `app.js` 的 `BUTTONS`）。請在這些矩形畫按鈕，`ui.hover` 為滑鼠所在按鈕 id。想改位置跟 Claude 說。
- `ui` 其他欄位：`fighters`（FIGHTERS）、`picks: [i, j]`、`ready: [bool, bool]`。
- Audio 需：`audio.unlock()`（每次按鍵/點擊都會呼叫；第一次時建立/resume AudioContext，不得拋錯）、`audio.play(event)`（接收 core 事件與 `menuMove`/`menuConfirm`）、`audio.setMuted(bool)`。系統鍵：`Esc`/`P` 暫停、`M` 靜音、`R` 重開（結算或暫停時）、`Q` 暫停中回標題、`Enter`/`Space` 確認。

## 6. 截圖（Claude）

`game/index.html?shot=<name>&seed=1` 由 `shots.js` 以真實規則與腳本化輸入推進到特定畫面後停住，用 Chrome headless 截 1280×720 JPEG（≤256 KiB）。規劃：1 封面＝激戰中雙人同框＋血條＋命中火花；2 重攻長距離命中 vs 輕攻；3 LAST FRAME 招架瞬間；4 回合結束勝者畫面。

## 7. 回報格式

狀態 WORKING/READY/BLOCKED/FAILED｜產物（檔案）｜驗證（實際執行了什麼）｜依賴｜下一步。
