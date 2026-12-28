# 交卷 Reviewer

## 本機虛構資料測試

在專案根目錄的 `.env` 填入 `REVIEWER_API_KEY`，執行 `pnpm reviewer:test`。只需 OpenAI API Key，帳號需要有 API 額度及模型使用權。不要把 Key 加到前端或提交到 Git。

| 指令 | 行為 |
| --- | --- |
| `pnpm reviewer:test --offline` | 使用固定的模擬回覆，不讀 Key，不呼叫模型 |
| `pnpm reviewer:test` | 用內建虛構交卷測試，已完成的相同測試會讀取快取 |
| `pnpm reviewer:test --fresh` | 使用新的模擬交卷編號，重新呼叫模型並計費 |

可選設定為 `REVIEWER_ENABLED=false` 停用連線、`REVIEWER_PROVIDER=openai`、`REVIEWER_MODEL=gpt-6.1-terra`。環境變數優先於根目錄的檔案。只讀專用 Key，不借用教材的金鑰。第一版只接 OpenAI，替換模型需要支援 Responses、嚴格結構化輸出和 low reasoning。其他公司需要另加轉接器。

命令會顯示孩子與家長的回饋、作答觀察、交給下一週 Planner 的建議，並實際建立規劃提示詞供檢查。只呼叫 Reviewer。結果存放於 Git 忽略的 `.runtime/reviewer/`。同一交卷、證據、供應商、模型和提示版本共用快取。離線範例使用獨立快取。預設模型以每百萬輸入／輸出 token 1／5 美元粗估單次成功請求，未計快取及重試，其他模型不估價。

遇到 401 請確認 Key，403 或 404 請確認模型權限及名稱，429 請檢查額度與限流。暫時性錯誤最多額外重試一次。EEXIST 表示同一測試有鎖，請等原程序結束。程序若異常中斷，確認已停止再移除對應的殘留 .lock。REVIEW_FAILED 代表連線、輸出驗證或本機讀寫失敗。失敗不寫成功快取。

## 正式交卷

測試入口不讀真實交卷。正式 worker 預設關閉。啟用前先確認未成年學習資料處理授權、供應商帳戶與資料保留條件，包含適用的 Zero Data Retention 要求。store=false 不能代替這項確認。題幹和選項經過篩選仍可能含個資。正式請求省略識別碼、自由作答原文和舊題明細，保留最近三份計數、本次最多十二題的題幹、選項、選擇題選答與答案，以及開放題重複次數。全未答不呼叫模型。

確認上述條件後，在受信任的伺服器環境或根目錄 .env 設定 SUPABASE_URL、SUPABASE_SECRET_KEY、REVIEWER_API_KEY、REVIEWER_ENABLED=true、REVIEWER_LIVE_APPROVED=true。模型和供應商沿用測試設定。執行 `pnpm reviewer:work --watch` 每四秒領取一份，程序應由服務管理器監督。可另用 `pnpm reviewer:work --drain` 單次最多十份。GitHub Actions 的 Submission reviewer 約每十分鐘執行 drain，三個連線值設為 Secrets，兩個開關與選用的模型、供應商設為 Variables。排程可能延遲。只有常駐模式適合期待即時回饋的情境。

worker 每次查詢會更新心跳。最近二十分鐘有心跳才為新主課交卷建立任務，停機超過二十分鐘的交卷不補跑。停止程序並停用排程即可停止呼叫，心跳失效前建立的待辦在二十四小時內重啟仍可處理。任務使用兩分鐘租約，只有明確 429 或 503 才延後一分鐘重試一次。過期租約於下次領取時標記失敗，避免不確定的重複扣款。營運檢查可依 private_generation.submission_reviews 的 state、attempts 和 telemetry 查看，勿匯出 report 或客戶資料。

孩子與家長在主課成果看各自建議。原本的 LINE 完成通知只在 worker 最近有活動時短暫等待，有結果就使用家長建議，否則沿用原文，不補推。未完成或失敗均不影響判分和申請下一份。下次新 claim 只採用來源交卷當時已完成的建議，沿用私人 Note 欄位阻擋搜尋外洩。現有 claim、作業和 Week 1 生成不變。
