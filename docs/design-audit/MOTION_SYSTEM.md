# 紙屬英文動效規格

[首頁實測](DESIGN_AUDIT.md) · [原型操作](PATTERN_LIBRARY.md) · [共用 CSS](experiments/paper.css)

**先讓人看出狀態改了，再決定需要多大的動作。** 學生作答的選取、核對、錯答解釋必須能在一張靜態截圖裡看懂。進場、透視和翻頁只提供空間線索，不負責傳遞答案。

## 參考網站的時間與位移

下表以桌機實測為主。毫秒是動畫物件回報的 duration，取樣時間另見 JSON 的 ms。多條同時執行，不能把時長相加當等待時間。getTiming 顯示 linear 也不能推斷每對關鍵影格之間的速度完全一致。

|操作與畫面|技術證據|PaperBond 的取捨|
|---|---|---|
|K · [載入](references/k1440-intro.jpg) 到 [首屏](references/k1440-top.jpg)|[取樣](references/k1440-motion.json) 2580ms 已有主標節點但視覺仍以綠幕與進度為主。大字標為 SVG，不等於載入一個超大網頁字型|捨棄整頁遮罩，正文先排好。只讓標題兩行錯開 70ms|
|K · [聯絡入口](references/k1440-hover.jpg)|滑入後約 87、210、792ms，SVG 水平偏移約 .53、15.22、0px。arrowRollRight 600ms，另有文字 transform transition 600ms，曲線 (.77,0,.18,1)。[hover 陣列](references/k1440-motion.json)|紙屬英文的箭頭最多向右 4px，文字留在原位。避免短按就觸發一輪滾字|
|K · [主選單](references/k1440-menu.jpg)|點右上按鈕，fixed 層 clip-path 與兩條線的 transform 各 800ms，同曲線，頁首文字換色 500ms。這是選單開合的證據|四個實驗保留相同頁首及底線，採普通頁面連結。沒有模仿全站換頁或假裝跨頁狀態延續|
|K · [捲動後的頁首](references/k1440-wheel.jpg)|[frames](references/k1440-motion.json) 的 header y 依序 −60、−53、0、0。[另一輪](references/k1440-detail.json) 捕捉到 fixed 與 revealHeader 800ms|避免雙重捲軸。閱讀區如需保留工具列，應讓瀏覽器管理捲動、預留錨點與鍵盤焦點空間|
|K · [逐行進場](references/k1440-reveal.jpg) → [就位](references/k1440-revealed.jpg)|內層 y=710 時，相隔 1363ms 的兩次量測，導言第二個 .line 的投影高度從 23 增到 50，matrix3d 的 y 分量從 37.39 變 .31。另有 animUnderline 800ms。不能從兩點推導完整時長|中文按語意切整行，英文段落不切字、不翻轉。放大、重排或搜尋文字都不需重建逐字節點|
|K · [服務展開](references/k1440-open.jpg)|按鈕 hover 陰影與 transform 600ms。點擊後背景與線條透明度 450ms，下一個按鈕 y 從 498 到 541 再到 865。展開插入了閱讀空間|用原生 details，展開即排版，只動畫新文字與符號。收合無等待|
|K · [選課 1](references/k1440-walk4.jpg) → [2](references/k1440-walk5.jpg) → [3](references/k1440-walk6.jpg)|在內層 y=3168、3960、4752，課程子層 top 都是 59，y=5544 才退到 −59。[行程](references/k1440-motion.json) 證實 sticky 有所屬區段邊界|只在 03 的短引句使用 sticky。四段說明留在正常文流，進度由位置決定|
|K · [疊照](references/k1440-walk9.jpg)與[字帶](references/k1440-walk12.jpg)|[矩陣](references/k1440-extra.json) 內兩側照片向相反方向展開，y=7000 外層 x 約 ±61.82px。字帶為 crawling-line，30s 和 40s，終點 translate3d 的 x 為 −100%|取前後紙張的關係，不讓教材文字跑馬或大幅傾斜|
|L · [產品出場](references/l1440-intro.jpg) → [完成](references/l1440-top.jpg)|[約 2924ms](references/l1440-motion.json) 同時取到 rise 與 riseBlur 1600、堆層 peel 1200、側欄與面板 fadeIn 800、shine sweep 500 和 flash 1500。這些是動畫名稱與時長，無法僅憑名稱推算濾鏡半徑|只保留底紙與視角關係。字面不加光暈、濾鏡或閃光|
|L · [滑動框體](references/l1440-wheel.jpg)|[關鍵影格](references/l1440-focus.json) 與 [range](references/l1440-motion.json) 一致。前 64px 讓左右裁切 8→0、上角 12→0。輸入列在 0–900px 捲動中由 y+40 回到 0。捲 360 後實測 +24，符合 40 × (1 − 360 / 900)。兩者都是 ScrollTimeline，頁首父層另用 sticky|保留固定閱讀軸。學生輸入框不得跟著視差走|
|L · [首屏按鈕](references/l1440-hover.jpg)與[選單](references/l1440-menu.jpg)|CTA 底色 #e5e5e6 → #f7f7f7 → #fff，160ms (.25,.46,.45,.94)，transform 維持 none。Product 導覽觸發器背景與文字為 100ms，不能據此推斷浮層本身也只用 100ms|操作按鈕先換色，位移限附屬箭頭。觸控不要求先懸停|
|L · [圖卡原狀](references/l1440-card-rest.jpg) → [懸停](references/l1440-card.jpg)|第一輪只看寬於 32px 的部分節點，未抓到色差。補查[所有後代與偽元素](references/l1440-focus.json)，箭頭由 #8a8f98 變 #f7f8f8，透明底變 #28282c。原狀宣告 160ms，懸停終態的 transition 未保留相同時長|把回饋給最小有意義的元素。選項加左線和 radio，題目保持不動|

## 實驗如何執行

選用 [既有 motion tokens](../../apps/web/src/components/motion/motion-tokens.ts) 的時間尺度。下表是實驗值，無需在專案新增動畫庫。

|觸發|狀態與終點|時間與曲線|中斷、手機與 reduced motion|
|---|---|---|---|
|01 首次呈現|兩個標題 span 從 opacity .25、y+10 到原位|460ms，第二行延後 70ms，settle (.16,1,.3,1)|不鎖捲動，靜態模式直接顯示兩行|
|01 展開提示|details 原生開合，+ 旋轉 45°，提示進場|280ms，符號 (.2,.9,.3,1)，提示 settle|再次啟用立即收合，焦點仍在 summary。減少動態時直接換成減號|
|02 指向紙面|回正、上移 4px，離開還原|320ms settle，transition 可反向|限細指標且能 hover。窄版、減動模式保留平面紙邊|
|02 切換視角|按鈕 aria-pressed 與紙面 inert、aria-hidden 同步，舊面立即隱藏，新面從下 12px 出現|位移 320ms settle，透明度 200ms ease|切回以最新按鈕為準，焦點留在切換器。手機仍可點，減動直接切換|
|03 捲入下一段|左欄只替換頁碼與引句，右欄上線換色|引句 320ms settle，線條 200ms ease|向上滾可回復。窄、矮、減動及不支援觀察器時，各段直接附原文|
|04 懸停、改選、核對|卡片上移 2px，點選改 radio 與左線，核對後鎖四選項、顯示解釋|200ms lift (.22,1,.36,1)，選取 150ms ease，解釋 280ms settle|觸控按整列。重試清除回饋、焦點回 A。減動無上移，狀態與文字照常|
|共用 CTA|懸停底色加深、箭頭 x+4，按下 y+1|150ms ease、200ms lift、80ms 按壓|放開復位，鍵盤焦點線常駐，減動無平移|

兩站的減動測試只採桌機。[K](references/k1440-reduce-motion.json) 仍取到 600ms 的箭頭與 30/40s 字帶，滾輪終值仍 504。[L](references/l1440-reduce-motion.json) 的穩態取樣只剩 frameSettle，沒有輸入框視差和游標閃爍，CTA 仍換色。PaperBond 的 [減動規則](experiments/paper.css) 同時涵蓋偽元素，敘事頁監聽偏好變動並斷開 observer。

## 工程檢查

1. [CSS sticky](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position) 受捲動祖先限制。先標出哪一層在移動，再比較 sticky 與 [CSS 捲動時間軸](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations)。需連續插值才採時間軸。四段切換用 [IntersectionObserver](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) 足夠。
2. 03 把根觀測範圍縮到畫面中央約 2–3px，回呼按 DOM 順序尋找下緣仍在中心之下的首段，避免快速跳過時使用過時 entry。縮放後等 100ms 重建。原文保留一份可讀語義，左側重複引用設 aria-hidden。不要把每次捲動廣播到 live region。
3. 優先 transform、opacity，陰影不逐幀改半徑。依 [web.dev 動畫效能指南](https://web.dev/articles/animations-guide) 檢查重排與重繪，避免常駐 will-change。這次沒有以主觀順暢宣稱 GPU 合成或 60fps。
4. 以 [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) 控制裝飾性運動。表單結果和視角切換在事件內完成，沒有等待動畫結束才解鎖的分支。沒有背景計時輪播、滾動攔截或強制吸附。
