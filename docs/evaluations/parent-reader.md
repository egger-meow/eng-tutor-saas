# 家長教材入口驗收

在儲存庫根目錄使用 package.json 指定的 pnpm 和鎖定版本，依序執行下列命令。瀏覽器測試使用本機回應和合成家庭。保留 5183、5199 給測試，各命令完成後可直接重跑。

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm --filter @paper-english/web typecheck
pnpm --filter @paper-english/web lint
pnpm --filter @paper-english/web build
pnpm exec vitest run apps/web/src
node scripts/test-feedback-flow-browser.mjs
node scripts/test-family-desk-browser.mjs
```

- 預覽連結帶有 `?view=preview`。預覽只掛載題目元件，主課、作業和自我檢核使用 React 記憶體。離開、切到 PDF 或重新整理即清除。正式線上作答由孩子書桌負責。
- 預設進度頁只讀已同步作答。保留需明確確認的紙本完成及交卷後家長操作。孩子未同步的作業留在原本的分頁中，不會被家長模式讀入或移除。
- 每次載入重驗歸屬。只快取同一登入物件最近一份教材內容，驗證教材、孩子與修訂版，絕不快取草稿、作答狀態或 PDF 連結。若連結已指向修訂版，重新取得該版本。PDF 在使用者選擇或缺少線上教材時取得。
- 瀏覽器 Performance 的 `parent-material` 和 `parent-pdf` 記錄資料載入時間，不含繪製。測試分別為兩個讀取請求注入 300 ms 延遲，記錄第一次和第二次操作到可見題目的時間。排程、字型和機器速度都會影響耗時，因此以請求並行、次數及畫面狀態驗收。
- `.runtime/feedback-flow/` 內有各尺寸截圖及 results.json。兩輪試做、載入失敗、重試後都不得寫入答案、送卷、學習事件或進度游標。之後才另測明確選擇紙本完成、補充家長觀察及申請下一份。
- `.runtime/family-desk/` 包含不同寬度及動態偏好的操作截圖。獨立的舊版可編輯閱讀器測試僅存在於本機測試頁，供驗證未儲存離開保護。正式孩子書桌回歸另由 CI 的 test-study-desk-browser.mjs 使用隔離資料庫執行。
