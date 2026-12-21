# PaperBond 紙屬英文插畫庫 · P3–P5

原創向量繪圖，使用固定的 720 × 400 畫布、剪紙輪廓和網點。沒有外部圖像、字型、學生資料或執行期網路請求。教材整合以發佈合約為準。舊教材不補圖，試讀不參與正式發佈。

## 正式教材與驗收

兩條發布路徑使用同一個 `lesson.mjs`。依學生可見的標題與情境配對中英文主體標籤，再從相容場地挑選。工作識別碼、週次及文章標題與情境固定構圖。安靜的背景保留閱讀焦點。不同文章可能同圖，不承諾跨文章去重。選不到主體時保留文字版。選圖不讀題目、解答或家長資料，作者不需要選圖或填寫新欄位。

`paper-cut/1` 的圖層及選圖規則以雜湊鎖定。更新畫法或規則時保留原版與舊渲染器的對應關係。新版本另開選圖器。禁止直接覆寫舊版測試雜湊。

在儲存庫根目錄用 PowerShell 產出隔離樣張及截圖，輸出位於 `output/pdf/illustrated/`。瀏覽器需已安裝對應的 Playwright 執行檔。

```powershell
$env:PAPERBOND_ART_PROOF='1'
pnpm exec vitest run packages/worker/src/illustrated-publication.test.ts packages/worker/src/consumer-release-policy.test.ts
node scripts/test-illustrated-reading.mjs
node scripts/test-illustrated-reading.mjs --webkit
```

## 使用方式

在 repository 根目錄執行 `node packages/illustrations/build.mjs`。用瀏覽器開啟 `output/illustrations/index.html`。可直接離線使用，不必啟動網站。

- 搜尋中文主體、英文 ID 或場地。按主體縮圖載入示例，或用「主體」選單保留現有相容圖層。
- 例如在籃球場固定場地，按「同主體換景」依序取圖。也可以手動切換至校園，再把籃球換成排球。
- 「配方」下載可重現構圖的 JSON。「載入配方」可在同一版本還原畫面。選擇整張或單層下載 SVG。每個主體各有一張合成範例，放在 `output/illustrations/examples/`。原始素材在 `output/illustrations/layers/`，按圖層分類，以潮汐色票、主體在右側輸出。留白不產生空白檔。可在向量工具以相同畫板原點疊合。
- `catalog.json` 列出主體名稱、分類、可用場地和圖層 ID。所有生成物都在 git 忽略的 output 下。保存原始碼版本與配方一起歸檔，若需要長期固定畫面請一併保存 SVG。

## 層次與擴充

| 順序 | 圖層 | 選項 | 來源 |
| --- | --- | ---: | --- |
| 1 | 天空 | 16 | landscape.mjs |
| 2 | 遠景 | 16 | landscape.mjs |
| 3 | 場地與近地面 | 32 | venues.mjs |
| 4 | 故事細節 | 15 + 留白 | people.mjs |
| 5 | 主體與投影 | 128 | sports、field、workshop、town、people、tales |
| 6 | 前景 | 16 | frames.mjs |
| 7 | 紙紋 | 1 | bank.mjs |

色票 10 組，左右兩式。左右互換時保留主體原方向，避免鐘面與播放符號反轉。組合輸出採獨立 SVG 圖片，嵌入網頁建議使用 img，以隔離漸層和網點的 ID。

新增主體時提供唯一英文代號、繁中名、以空格分隔的場地白名單及原創 SVG 幾何。主體在局部原點繪製，建議控制在 x ±155、y ±135 內。遠景在 y 235 接地，主地標在左半，細節錨點 (205,315)，主體中心 (493,222)。使用 ink.mjs 的色彩代號以支援換色。新增非主體圖層需同步 gallery.html 對應選單名稱。僅允許原始碼中的可信圖形。

## 程式選圖

```js
import { deck, render, options } from './packages/illustrations/bank.mjs'

const series = deck({subject:'basketball', venue:'hoop', seed:42})
const recipe = series.at(9999)
const image = render(recipe)
const foreground = render(recipe, 'frame')
const choices = options(recipe.subject, recipe.venue)
```

可省略篩選條件，或傳入 `topic:'運動'`。seed 為無號 32 位整數。索引從 0 開始，超過 size 會丟出錯誤。固定版本、篩選範圍和 seed 下，每篇使用不同索引即可無放回取圖。依主體與場地輪替，每個場地內用互質步長走過細節、天空、遠景與前景的混合進位索引。避免小分類先耗盡又重覆，均衡序列會在第一組用盡前停止。

依場地相容規則加總各列的天空 × 遠景 × 細節 × 前景，有 30,973,696 組結構配方，未計換色、左右、紙紋。全庫均衡序列 17,694,720 組，固定籃球與籃球場 53,760 組。這是可組合數量，無法保證每一組在視覺上都相差很大。跨序列、重設索引、手動調整都可能重複。未來若要跨批次保證不重複，呼叫端需保存序列版本與下一個索引，或記錄已使用的六個圖層 ID。正式配圖仍需要按故事語意、美術品質及是否暗示答案做審核。

## 驗證

- `node packages/illustrations/verify.mjs --data` 核對每個主體與場地、容量、互質、篩選、越界、錯配、三組萬筆序列及可重現性。
- `node packages/illustrations/verify.mjs` 加跑本機 Playwright Chromium，含桌面與窄螢幕、離線載入、圖層匯出與各主體場地組合。
- `node packages/illustrations/verify.mjs --pixels` 再將全庫及固定籃球場各一萬張以同一色票、方向繪製為 180 × 100，比對像素檢查碼。檢查碼不同表示像素有差異，並不衡量人眼相似度。
