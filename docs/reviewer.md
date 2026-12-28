# 交卷 Reviewer 本機測試

在專案根目錄的 `.env` 填入 `REVIEWER_API_KEY`，執行 `pnpm reviewer:test`。只需 OpenAI API Key，帳號需要有 API 額度及模型使用權。不要把 Key 加到前端或提交到 Git。

| 指令 | 行為 |
| --- | --- |
| `pnpm reviewer:test --offline` | 使用固定的模擬回覆，不讀 Key，不呼叫模型 |
| `pnpm reviewer:test` | 用內建虛構交卷測試，已完成的相同測試會讀取快取 |
| `pnpm reviewer:test --fresh` | 使用新的模擬交卷編號，重新呼叫模型並計費 |

可選設定為 `REVIEWER_ENABLED=false` 停用連線、`REVIEWER_PROVIDER=openai`、`REVIEWER_MODEL=gpt-6.1-terra`。環境變數優先於根目錄的檔案。只讀專用 Key，不借用教材的金鑰。第一版只接 OpenAI，替換模型需要支援 Responses、嚴格結構化輸出和 low reasoning。其他公司需要另加轉接器。

命令會顯示孩子與家長的回饋、作答觀察、交給下一週 Planner 的建議，並實際建立規劃提示詞供檢查。只呼叫 Reviewer。結果存放於 Git 忽略的 `.runtime/reviewer/`。同一交卷、證據、供應商、模型和提示版本共用快取。離線範例使用獨立快取。預設模型以每百萬輸入／輸出 token 1／5 美元粗估單次成功請求，未計快取及重試，其他模型不估價。

遇到 401 請確認 Key，403 或 404 請確認模型權限及名稱，429 請檢查額度與限流。暫時性錯誤最多額外重試一次。EEXIST 表示同一測試有鎖，請等原程序結束。程序若異常中斷，確認已停止再移除對應的殘留 .lock。REVIEW_FAILED 代表連線、輸出驗證或本機讀寫失敗。失敗不寫成功快取。

此入口限定虛構資料。沒有連接正式交卷、資料庫、LINE、教材 claim 或發布，也不會把結果寫進既有教材。模型收到的欄位經過篩選，文字檢查仍無法保證完整去識別。正式上線前需另行確認未成年人資料處理條件、授權、耐久任務與回饋顯示權限。
