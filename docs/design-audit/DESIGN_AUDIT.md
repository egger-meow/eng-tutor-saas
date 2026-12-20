# PaperBond 設計工程逆向研究

2026-12-20 · Windows · Chromium 151.0.7922.34 · [71 張實測截圖與資料索引](references/index.html) · [四個可離線操作的實驗](experiments/index.html)

**最值得借的是兩種對齊。** Krämer 讓小字、照片、大標反覆回到同幾條欄線，家長容易辨認自己讀到哪一段。Linear 固定產品外框，只讓前景或操作提示變化，視線能留在工作內容。紙屬英文可以把兩者接在同一個問題上——孩子漏讀哪一句，下一次要怎麼練？建議先展示一段可讀英文與一個可核對的答案，再談立體效果。

[設計規格](DESIGN_SYSTEM.md)　[動效規格](MOTION_SYSTEM.md)　[四個模式與操作方法](PATTERN_LIBRARY.md)

|[Krämer Academy](https://kraemeracademy.com/en/)|[Linear](https://linear.app/)|
|---|---|
|![Krämer 桌機首屏，三欄線與底部字標](references/k1440-top.jpg)|![Linear 桌機首屏，公告、操作與產品框](references/l1440-top.jpg)|
|[平板 820](references/k820-top.jpg) · [手機 390](references/k390-top.jpg) · [捲動 792](references/k1440-walk1.jpg)|[平板 820](references/l820-top.jpg) · [手機 390](references/l390-top.jpg) · [捲動 747](references/l1440-01.jpg)|

## 怎麼讀這份研究

**實測**指瀏覽器節點、畫面或時間序列。**自述**指有署名的案例，僅限該版本與作品。**解讀**是我對設計目的的判讀，尚未用訪客研究驗證。**提案**只在 experiments 執行。下表尺寸均為 CSS px，位置四捨五入，顏色來自 computed style，沒有用 JPEG 吸色。

三種 viewport 為 1440×900、820×1180、390×844，DPR 1。後兩種啟用 mobile 與 touch 模擬，仍是同一 Chromium 引擎。新建隔離 context、無登入、未設限速或 CPU 節流，兩站各寬度有並行載入。先等 DOMContentLoaded 後約 10 秒，再記第一組數據。全程保留網站原始行為，未插入或關閉動畫樣式。每站均到頁尾，桌機連續取景，窄版間隔取景。避免把不同時間點的固定欄與延遲進場內容拼成一張長截圖。

## 作者說法與現版證據

|來源|可以採用的資訊|不能外推的結論|
|---|---|---|
|[Communication Arts 對 Obys 的訪談](https://www.commarts.com/webpicks/kraemer-academy)|Olha Olianishyna 與 Viacheslav Olianishyn 談保留辨識度、重整既有識別、讓訪客選課和學員入口分流。作者提及 WordPress、響應式 CSS 與 JS 捲動。現版 body 的 wp 類名也相符|作者對電商使用推測措辭。即使有 WooCommerce 類名也不足以驗證付款服務或資料庫|
|[Obys 在 Codrops 的自述](https://tympanus.net/codrops/2026/05/14/designing-ourselves-the-new-obys-identity-and-website/)|工作室自己先定義 Obys NG 字體，將字標當作跨頁持續的定位點。自家站用 rAF、Web Animations API 與部分原生 WebGL|這是 Obys 自家網站。Krämer 的字體及網格應由本次量測決定，不能移植這份技術清單|
|[Paco Coursey 訪談](https://ui.land/interviews/paco-coursey) · [Community Homepage Q&A](https://www.figma.com/file/SBkJnBwITTA3lkHCb5Oopz/Community-Homepage-Q%26A)|訪談確認設計工程師提供首頁探索稿與問答入口，並描述網站實驗與維護角色|Figma 連接器無法存取檔案，公開讀取也未成功。沒有讀到畫板、原始變數或落選設計。無法將這份檔案與現版逐框比對|
|[Gavin Nelson 的兩張 Linear 首頁渲染](https://www.superellipse.com/work/linear-renders)|透視與玻璃邊緣讓主體分離，調整次要圖示亮度、收斂模型厚度，再精修景深以保住文字。文中也談到 Blender 與實驗中的即時渲染|不能證明當前首頁逐幀運行 Three.js。實測產品文字為 DOM，框與輸入列各有獨立 CSS 動畫|
|[Linear 官方 UI 改版記錄](https://linear.app/now/how-we-redesigned-the-linear-ui)|側欄、分頁和頁首對齊，將主題生成收斂到基色、強調色和對比，保留內容層級。可用來約束家長報告的視覺密度|這篇談產品工作區。此次沒有登入 Linear，首頁樣式也不能當成內部完整規範|

## Krämer Academy ｜一個版心，三種閱讀速度

### 首頁走讀

位置取自 [1440 DOM 快照](references/k1440.json) 的 section 起點。小字讓人快速找入口，大字宣告章節，密集列才交代選擇。目的欄為解讀。

|桌機 y|畫面與結構實測|敘事目的|
|---|---|---|
|0|[載入](references/k1440-intro.jpg) → [綠底首屏](references/k1440-top.jpg)。地點、時間、中央小字標、購物車與選單。主體為校別、統計、聯絡入口、下緣大字標|先辨識學校，再給快速聯絡的出口|
|900|[灰底導言](references/k1440-revealed.jpg)。左側黑白建築、右側大段介紹，下半再拆成小型說明與連結|照片與文字共用欄線，從品牌切換到閱讀|
|1889|[服務索引](references/k1440-walk2.jpg) → [展開](references/k1440-open.jpg)。編號、課型、加號成列|用比較低的閱讀成本看完服務範圍，按需看細節|
|2726|[語言選擇 1](references/k1440-walk4.jpg) → [2](references/k1440-walk5.jpg) → [3](references/k1440-walk6.jpg) → [離場](references/k1440-walk7.jpg)。綠底區高 3878，子元素釘在頁首下|長距離只更換一個選項與大字，製造選課的停頓|
|6605|[標題](references/k1440-walk8.jpg)與[展開的照片](references/k1440-walk9.jpg)。標語中間詞會變，圖疊成扇形|把抽象的國際形象接回場所|
|7926|[企業標誌矩陣](references/k1440-walk10.jpg)，另有企業服務連結|切到組織客戶與可信度|
|9066 → 9907|[橫向重複字帶與引言](references/k1440-walk12.jpg)。灰底大字交給淺底學員評語、切換控制|從企業背書切回個人經驗。重複字帶只適合短口號|
|10748 → 11238|[訂閱列](references/k1440-walk13.jpg) → [聯絡表單](references/k1440-walk14.jpg) → [語言選項與送出](references/k1440-walk15.jpg)|區分低承諾的追蹤和主動詢問，呼應首屏 CTA|
|12601|[聯絡、位置、社群與大字標](references/k1440-walk16.jpg)|以開頭相同的字標收尾，讓頁尾仍能獨立辨識|

### 版面與樣式實測

|取樣|[1440](references/k1440.json)|[820](references/k820.json)|[390](references/k390.json)|
|---|---|---|---|
|實際可捲內容高度|13442|14960|9993|
|首屏資訊網格|3 × 450.66，gap 24，x=20|2 × 378，gap 24，x=20|2 × 163，gap 24，x=20|
|校別 h5 字級 / 行高|48 / 50.4|35.19 / 36.95|26.31 / 27.63|
|服務 h2 字級 / 行高|140 / 140|85.28 / 85.28|47.32 / 47.32|
|底部字標外框 y / 高|632 / 268|1004 / 176|743 / 101|
|課程區段高度，按下一節 y 相減|3879，sticky top 59|4985，sticky top 59|785，[改成清單](references/k390-walk4.jpg)|

* PPNeue 500 用在校別與數據。校別字距約 −.02em，數據 16/17.6。PPEditorialNew 400 的章標字距 −.03em。首屏底部實際為 SVG，不能以 h2 倒推出字標字級。三點顯示尺寸隨寬度變化，不足以還原作者的 clamp 公式。
* 首屏與課程底 #16392d、字 #fff，導言底 #c8c9ce、字 #191917。桌機導言文字 x=493、寬 927，約占兩欄；[820](references/k820-walk1.jpg) 仍保留圖文左右關係，[390](references/k390-walk1.jpg) 改上下。桌機選單展開後主入口採 88px 字，另列帳戶與社群。
* [圓形展開鈕](references/k1440-detail.json) 40×40、半徑 100%，用內側 1px、墨色 20% 的陰影畫線。大面積沒有靠厚陰影分區。首屏保留大塊綠色空間，未觀察到可證實的背景影片播放，不能從 carousel 類名推導媒體內容。

## Linear ｜先展示工作，再解釋工具

### 首頁走讀

以 [1440 DOM 快照](references/l1440.json) 和 [捲動軌跡](references/l1440-scroll.json) 對照。首頁不是一系列同重量的功能卡。明亮推薦語插在資訊密集區段中間，最後才把標題和行動放回中央。

|桌機 y|畫面與結構實測|敘事目的|
|---|---|---|
|0 → 64 → 297|[公告、導覽、兩行主標](references/l1440-top.jpg)。425 處主次 CTA，右側另放新功能|新訪客先讀工作範圍，回訪者能直接登入或看更新|
|553 起|[疊層產品框](references/l1440-wheel.jpg)，左側導覽、專案與浮動輸入區，下接[客戶帶](references/l1440-01.jpg)|在說明功能前，先把工作情境具體化。DOM 中另有疊在框內的 section，沒有當作下一章|
|1560|[四個工作階段與連線](references/l1440-rest.jpg) → [三個能力示例](references/l1440-card-rest.jpg)|把工作步驟和共用資訊來源分成兩個層次|
|2658 → 3812|[AI 工作區與代理示例](references/l1440-04.jpg) → [第一組推薦語](references/l1440-05.jpg)|示範操作後給外部使用者說法，淺色區中斷深色連續閱讀|
|4400|[審查與變更摘要](references/l1440-06.jpg)|由產出轉向理解變更|
|5378|[自動處理與規則](references/l1440-07.jpg)|從單次操作擴大到重複工作|
|6436 → 7101|[整合、MCP、開發者平台](references/l1440-08.jpg) → [第二組推薦語](references/l1440-09.jpg)|把技術延伸留給已理解產品的人|
|7929 → 8353|[置中雙行標題與行動](references/l1440-10.jpg) → [頁尾分類](references/l1440-11.jpg)|以更大字級結束敘事，保留深入探索的路徑|

### 版面與樣式實測

|取樣|[1440](references/l1440.json)|[820](references/l820.json)|[390](references/l390.json)|
|---|---|---|---|
|頁高 / 頁首高|8819 / 73|8755 / 73|9495 / 65|
|主標 x，字級 / 行高|78，44 / 44|34，44 / 44|23，24 / 31.92|
|第一章 x，寬，標題字級 / 行高|48，1344，32 / 40|28，764，32 / 40|16，358，20 / 28|
|展示框 x，寬 × 高|60，1320 × 720|28，764 × 417|24，887 × 484，局部裁切|
|框內兩欄|232 + 1072|134.27 + 620.48|155.89 + 720.39|
|工作階段 / 圖卡|4 × 288，gap 64 / 三欄 gap 1|2 × 374，gap 16 / 兩欄 gap 1|[直接進卡片](references/l390-01.jpg) / 單欄|

* Inter Variable 590 主標字距 −.44px，章標 −.16px。手機主標 −.288px、章標 −.1px。收尾改用 510、72/72、−1.44px。Berkeley Mono 也有載入。章節在桌機與平板上下各留 128px，重複同一條文字起線。平板導覽已收合。手機[操作與文字上下堆疊](references/l390-04.jpg)，不把第一屏的裁圖策略沿用到後續說明。
* 產品底框 #090a0b、20px 圓角、內距 8，浮動層 #131415、21px 圓角、白 8% 內框 1px 與 #08090a 向下 12px 模糊 32px。層間亮度差小，邊緣仍可辨識。正文亮色 #f7f8f8，導覽底線為 1px 白 8%。
* 主按鈕 114×40、15px、水平內距 16、半徑 9999px。五層陰影從近邊到遠處的黑色透明度依序 8%、7%、4%、1%、0%。大面積展示、密集卡列和可點的前景各有自己的深度規則。

## 效果、觸發與技術判定

下列是瀏覽器可見的運作機制。完整逐幀取樣和 PaperBond 取捨見 [MOTION_SYSTEM](MOTION_SYSTEM.md)。這裡的動態取樣為離散時間點。

|操作|已驗證|還不能判定|
|---|---|---|
|K 首次載入與滾輪|[內層容器](references/k1440-motion.json) 高 900、overflow-y auto。輸入 360 後內層依次到 268、448、502、504，外層 scrollY 仍可為 0。頁首從 absolute 變 fixed|類名 lenis、swup-enabled 是線索。沒有證明某個外掛版本或站內換頁實作|
|K 滑過聯絡、點選單、展開服務|SVG 箭頭動畫、文字 transform、選單 clip-path 和按鈕陰影均有時間紀錄。[對照](references/k1440-detail.json)顯示展開會推動後續列|未將每一幀歸因給 JS，未測表單送出|
|K 文字揭示、照片與字帶|[段落](references/k1440-reveal.jpg)中多個行節點各自有 matrix3d。[照片](references/k1440-extra.json)內三張 img 與兩個 SVG，兩側包裝矩陣約由 ±3.2° 到 ±15°。字帶為 CSS 動畫|無法由矩陣區分 GSAP、自寫 rAF 或其他驅動。未觀察到 window.gsap 不能排除打包模組|
|L 捲動、頁首、產品|[關鍵影格](references/l1440-focus.json)與 [timeline](references/l1440-motion.json) 證明外框裁切與前景位移受 CSS ScrollTimeline 驅動。頁首的[父元素為 sticky](references/l1440-detail.json)|目前展示能量到文字、按鈕，不能據此保證每個模擬控件可操作|
|L hover|主按鈕底色、導覽字色及 [Signals 箭頭](references/l1440-card.jpg)有狀態差。Plan 標題[前](references/l1440-rest.jpg)與[後](references/l1440-plan.jpg)未量到相同升起效果|箭頭色變可驗證，沒有證據顯示整張卡會浮起或追蹤滑鼠|
|兩站媒體|初始主文件 K 61 SVG、43 img，L 336 SVG、34 img。兩站各尺寸初查 canvas 和 video 均 0，桌機捲動採樣也為 0|只涵蓋主文件和採樣瞬間，未深入跨域 iframe、離屏繪製或未觸發路徑。不能斷言整站無 WebGL|

## 載入與執行成本

毫秒從 navigation start 算起。FCP 取 Paint Timing，LCP 為觀測截止時最後一個候選，Long tasks 列出數及最長毫秒。CDP Network.loadingFinished 的 encodedDataLength 加總包含文件與已完成請求，MB 按十進制。失敗欄記 loadingFailed 次數，可能含取消。這比對跨來源 [transferSize](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/transferSize) 的 0 值直接相加更容易解釋。

|單次首屏|TTFB|FCP|LCP 候選|DCL / load|長任務 數 / 最大|body 後代|總 MB / Script MB|失敗|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|K 1440|391|764|764|959 / 2071|6 / 84|1287|3.07 / 1.93|5|
|K 820|111|376|376|702 / 2014|5 / 75|1305|3.03 / 1.93|5|
|K 390|388|736|736|960 / 2175|4 / 77|1336|3.06 / 1.93|5|
|L 1440|420|824|2820|827 / 841|2 / 69|3493|3.65 / 1.49|0|
|L 820|25|788|2768|807 / 821|2 / 104|3474|2.78 / 1.43|0|
|L 390|26|620|2544|648 / 665|2 / 71|3474|2.62 / 1.42|0|

1. **首屏指標有盲點。** K 的 [LCP](https://web.dev/articles/lcp) 是校別 h5，但另一次導覽約 2.58s 的[截圖](references/k1440-intro.jpg)仍有進場遮罩。L 的候選為 grain overlay，並非產品內的整段工作已經可用。以實際首段英文和操作首次可見時間補查，不用 LCP 代替可開始答題時間。
2. **窄畫面沒有等比例減少資源。** K 手機 Script 量幾乎相同。L 手機比桌機少約 1.03 MB，但 DOM 規模接近。若 PaperBond 只用 CSS 隱藏重型展示，仍可能付出下載和建樹成本。原型直接使用 HTML、現有 SVG 和本機字體。
3. **延遲成本。** 另一次逐站桌機巡覽，每次 700px、停 650ms，底部再等 1800ms。[K](references/k1440-extra.json) 3.04 → 6.90 MB，5 次失敗仍在；[L](references/l1440-extra.json) 3.55 → 6.75 MB，0 次失敗。K 失敗原因未逐項確認，不能當完整資源預算。L 另一次[輪滾觀測](references/l1440-scroll.json) Image 由 0.82 至 2.43 MB、Script 由 1.49 至 1.93 MB。新增傳輸不能全歸因於捲動，時間與預取也會影響。
4. **限制。** 此為一次實驗室採樣，沒有使用者分位數、INP、真機幀率或受控 A/B 結果。首屏無近期輸入的位移事件，K 單筆四捨五入後最多 0.00001，L 無紀錄。沒有把短視窗累加值當作正式 CLS。不同載入過程造成 TTFB 波動，不能排出勝負。

## 原始資料讀法與重測

在 [索引](references/index.html) 按網站和寬度篩選。檔名 k / l 後接寬度。JSON 保留可檢查的量測摘要，未保存原站 HTML、整張樣式表、認證資料或第三方資產包。

* 無後綴 JSON 的 samples 含代表節點、box [x, y, 寬, 高]、計算後欄寬、字級、顏色、邊框與陰影，省略部分初始值。name 為截短的標籤與類名，不是穩定 selector。dom 為 body 後代數。gsap 為全域版本探測。
* scroll 的 trace 依序為外層 scrollY、頁首 y、第一個 section y、video 數、canvas 數。輪滾步長為高度的 83% 取整，停約 1100ms。K 第一輪發現內層捲動，因此另以 motion.walk 走完整頁。每筆依序為內層 scrollTop、scrollHeight、可見章節的 y、sticky 節點 y 陣列、video 與 canvas 總數。walkN 對應第 N 筆，步長約 88% 視窗，停 950ms。
* motion 與 reduce-motion 的 target 為標籤、y、前景、背景、透明度、transform、transition。animations 為名稱、timeline、時長、曲線、目標、矩陣。detail.nodes 為標籤、類、y、高、定位、透明度、矩陣、transition、下框、overflow。extra 另記完整巡覽、局部圖層，counts 順序為 img、svg、canvas、video。focus 補抓 CSS 關鍵影格與子元素、偽元素的前後差異。
* 重測時在 DevTools 的 Elements 選主標或卡片，再用 `getComputedStyle($0)`、`$0.getBoundingClientRect()` 與 [document.getAnimations()](https://developer.mozilla.org/en-US/docs/Web/API/Document/getAnimations) 查值。分別測正常與減少動態效果。確認實際捲動容器、animation timeline 以及頁首父層，等字型載入再比。截圖、詳查與效能來自不同導覽，不可用兩張圖相減推算精確 FPS。
