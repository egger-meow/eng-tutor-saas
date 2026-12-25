# 孩子 LINE 綁定教學截圖清單（給 Skydive 補拍）

本清單對應 `/guide#study-desk` 與實機教學圖文，請於正式環境（`https://paperbond.jjmowlab.com` 與 LINE 官方帳號 `@931kxayl`）實機擷取以下 5 張畫面，統一存放於 `apps/web/public/images/guides/`（切勿包含真實學生姓名、Email 或個資，建議使用測試帳號或馬賽克處理）：

| 編號 | 建議檔名 | 擷取畫面 | 關鍵顯示元素 |
| --- | --- | --- | --- |
| 1 | `child-bind-step1-parent-code.png` | 家長端（網頁總覽或 LINE OA） | 顯示 6 碼綁定碼大字、「複製綁定教學訊息」與「用 LINE 傳給孩子」按鈕 |
| 2 | `child-bind-step2-child-welcome.png` | 小孩手機加入 `@931kxayl` 歡迎卡 | 清楚看到「🎒 我是小孩，要綁定帳號」按鈕 |
| 3 | `child-bind-step3-enter-code.png` | 小孩輸入 6 碼綁定碼 | 顯示「請直接輸入 6 位數綁定碼」引導卡與小孩送出 6 碼的對話氣泡 |
| 4 | `child-bind-step4-child-ready.png` | 小孩綁定成功與直開教材卡 | 顯示「打開本週教材」按鈕與無家長選項的兒童書桌入口 |
| 5 | `child-bind-step5-parent-notice.png` | 家長收到綁定完成通知＋雙按鍵教材卡 | 顯示「已同步送到孩子 LINE」確認提示與 2 個精簡按鈕 |

## 截圖規格建議
- 手機畫面建議使用直向 `390×844`（iPhone 常見尺寸），維持高對比與清晰圓角邊框。
- 補拍完成並放入 `apps/web/public/images/guides/` 後，即可直接嵌入 `apps/web/src/components/public/StudyDeskFlow.tsx` 的 3 步驟卡片中。
