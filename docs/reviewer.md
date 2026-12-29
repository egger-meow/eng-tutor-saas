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

遇到 401 請確認 Key，403 或 404 請確認模型權限及名稱，429 請檢查額度與限流。本機每次執行最多呼叫一次，不自動重試。EEXIST 表示同一測試有鎖，請等原程序結束。程序若異常中斷，確認已停止再移除對應的殘留 .lock。REVIEW_FAILED 代表連線、輸出驗證或本機讀寫失敗。失敗不寫成功快取。

## 正式交卷

正式模式由私人表 `private_generation.reviewer_dispatch` 的 enabled 控制。啟用後所有啟用中孩子的新主課交卷都會排入一筆，不限首週、不要求綁定 LINE。既有交卷、草稿與隔天作業不補跑。交卷交易提交後由 pg_net 喚醒 submission-reviewer，每分鐘另由 pg_cron 喚醒一次，處理錯過的通知、延後重試及心跳。一次最多領一份，無待辦時不呼叫模型。即使心跳中斷仍會保留待辦，超過 24 小時未領取就標記失敗。

啟用前確認未成年學習資料處理授權、供應商帳戶與資料保留條件，包含適用的 Zero Data Retention 要求。store=false 不能代替這項確認。題幹和選項經過篩選仍可能含個資。正式請求資料範圍見下方第 4 版說明。

部署 submission-reviewer 時一併使用同目錄 deno.json，直接共用 packages/worker 的分析和預算程式。更新這些相依檔案後也要重新部署。設定 Edge Secrets 中的 REVIEWER_WAKE_TOKEN 為私人表自動產生的 wake_token，只傳送 60 秒內有效的時間簽章。設定 REVIEWER_API_KEY、REVIEWER_ENABLED=true、REVIEWER_LIVE_APPROVED=true、模型、供應商及下方三項費率與預算，再將私人表 project_ref 設為本專案代號並開啟 enabled。核對 cron.job_run_details、HTTP 200、reviewer_heartbeat.seen_at 與 submission_review_health。停用時關閉 enabled、Edge 和 GitHub 開關並停止任何本機程序。已領取的任務可能完成。

GitHub Actions 的 Submission reviewer 約每十分鐘執行 drain 作備援，排程可能延遲。另可在受信任伺服器設定相同環境參數和 SUPABASE_URL、SUPABASE_SECRET_KEY，使用 `pnpm reviewer:work --watch` 或 `pnpm reviewer:work --drain`。所有執行器共用同一份任務租約和預算。

任務使用兩分鐘租約，只有明確 429 或 503 才延後一分鐘重試一次。過期租約於下次領取時標記失敗，避免不確定的重複扣款。營運檢查可依 private_generation.submission_reviews 的 state、attempts 和 telemetry 查看，勿匯出 report 或客戶資料。

核對供應商用量時，將交卷時間轉為 UTC，對照同一專案與金鑰。正式 worker 會把回應標頭中的 `x-request-id` 存入私人 `telemetry.requestId`（若有），供追查單次請求。舊任務無法回填。模型名稱來自設定，token 數來自回應，`estimatedUsd` 為估算。任務完成不代表費用已核對。遇到差異請保留時間與請求編號。不得自動重送。只有明確授權的單筆重跑才可另行預留預算，保留原紀錄，驗證成功後替換建議，不得重交或重發 LINE。

孩子與家長在主課成果看各自建議。原本的 LINE 完成通知只在 worker 最近有活動時短暫等待，有結果就使用家長建議，否則沿用原文，不補推。未完成或失敗均不影響判分和申請下一份。下次新 claim 只採用來源交卷當時已完成的建議，沿用私人 Note 欄位阻擋搜尋外洩。現有 claim、作業和 Week 1 生成不變。

## 回饋如何產生

第 4 版將本次選錯的題幹、選項、選答、正解和教材原文片段交給模型。模型逐題寫出孩子提示、家長說明與換情境的練習，最多三題。每題必須有選答、答案與可核對的逐字引文。共用的 prepare、evaluate、validate 檢查題目身分、引文、長度和敏感用語，但不能保證模型對因果的解讀正確。錯因是可追問的假設。開放題原文和家庭識別資料不送出。

計分留在伺服器。孩子與家長只讀到各自的文字，LINE 只摘錄第一題家長版，後續規劃只取得有題目依據的焦點與練習建議。格式或引文錯誤會退回本機提示，不標示 AI 分析。舊版策略選擇保留原標籤。頁面每次查詢最多十秒，暫時失敗依序等 2、4、8 秒，再提供手動重試。書桌連結失效時停止查詢。

回饋讓孩子回原題、說出一個依據、隔天再回想。家長先提問、等待，再一起找線索。設計參考 [Wisniewski 等人的回饋統合分析](https://doi.org/10.3389/fpsyg.2019.03087) 與 [Agarwal 等人的課堂提取練習系統性回顧](https://pdf.poojaagarwal.com/Agarwal_etal_2021_EDPR.pdf)。這些研究沒有驗證本產品的效果。後續試用宜檢查孩子能否獨立說出依據，以及換題後還能否運用同一方法。避免以點擊次數或停留時間代替學習成果。

## 正式預算與監控

* REVIEWER_DAILY_MICRO_USD 是全站每日預算，以百萬分之一美元為單位。例如 1000000 表示 1 美元。沒有預設額度。
* REVIEWER_INPUT_USD_PER_MILLION 與 REVIEWER_OUTPUT_USD_PER_MILLION 是實際模型每百萬 token 的美元單價，啟用前須依帳戶費率核對。缺少正值即拒絕啟動。不要直接採用測試估價。
* 每次連線前按請求內容 UTF-8 位元組加 2048 餘裕和輸出上限 2400 token 預留估算金額。第一筆預留鎖定當天的 UTC 上限，費率設定應在所有執行器一致。資料庫依有效租約與嘗試次數原子預留，失敗不退還，重試另計。超額或同日變更上限會停止該次呼叫。這是估算額度，實際帳單仍受供應商計價影響。
* 常駐模式每分鐘、排程每次啟動讀取 submission_review_health。預留達 80%、逾期租約、待領超過 15 分鐘或近一小時有失敗與無效建議時輸出警示，drain 以非零狀態結束。檢查 Actions 執行紀錄和服務管理器的程序存活情況。完全停機時需靠外部監督。勿在監控中呼叫 claim，這會刷新心跳並領取任務。
* 每日清除超過 90 天的分析列和預算帳。原始作答與已凍結教材快照維持原生命週期。此保留期不控制外部供應商或已送出的 LINE 訊息。

## 交卷後如何驗收

題目下的教材講評使用交卷結果附帶的中文解析與常見誤區。主課的 Reviewer 由整份交卷共用一組輪詢，只有已放行的主課題目能顯示同一份結果引用的建議。焦點以外的題目不套用其他題的建議。複習獨立顯示教材講評。自我檢核按鈕只切換當頁提示，不改交卷、成績或下週規劃。

收到 pending 時可以先看教材講評。未排程、已逾時或未啟用時不顯示等待動畫。驗收時，依 [Sky Dive 首週驗收](skydive-week1.md) 檢查教材講評和第二份預告。用隔離的 `node scripts/test-online-materials-browser.mjs` 驗證模擬的等待與返回建議，不需付費 API。
