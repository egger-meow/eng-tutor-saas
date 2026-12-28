# 紙屬英文 Golden Week 1 第三輪定向複審與修訂

請直接執行編輯、驗證及獨立複審，交付離線候選稿。全程禁止上架。

## 工作邊界

1. 在 eng-tutor-saas 的 review/golden-r3 分支工作，先確認分支、HEAD、工作區和遠端狀態。若多人並行，另開隔離 worktree，以本分支為基底。不得覆蓋他人變更。不得推送 main、dev、合併、操作任何正式資料庫、Storage、CI 部署、generation release 或執行 golden:publish。不要讀取金鑰或真實學生資料。
2. 遵守 AGENTS.md。先完整讀 docs/SPEC-TOC.md，再讀 docs/pipeline/PRINCIPLES.md、SPEC #8、#53–67、#72–87、#180、#193、#199、#204、#205、#210 及 docs/eng-tutor-upstream.md。對照 packages/generator/curriculum/constitution.md 的 Practice progression、現行 manifest、docs/golden-week1-expansion.md、packages/worker/src/golden-week1-editions.ts、golden-week1-library.ts、相應測試及學生端 QuestionRenderer 和 QuestionTools。沿用目前合約，不改編譯器、前端、驗證器、估時公式或公用提示。如果發現通用問題，另列阻塞、重現方式與建議，不用教材文字掩蓋。
3. 舊基準為 c93e247 的 R2，保留 docs/golden-week1-r2-review-2026-12-28.json、R2 tracker、R1 及歷史上架內容。docs/golden-week1-r3-affected.json 是本輪交接快照，不能當成核准。用 loadLocalGoldenPackets 和 computeCanonicalSha256 逐一重算 canonicalSource，與 R2 verdicts 及交接快照交叉核對。先報告任何漂移及來源，絕不把未知修改算成已審。
4. 起始為 57 個家族、228 個版本。應有 118 個變更版本，包括 57 個 m90、57 個 m120、Beatbox 與 Speedrun 各自的 Base 和 m60。其餘 110 個只做雜湊及依賴核對，不重審無關內容。以實際編譯結果為準。任何新變更連帶影響其他時長，都加入待審並說明理由。不要只抽樣，不要把家族通過直接複製到各時長。

## 審稿與修正

5. 逐家族比對 R2 與現在的編譯結果，檢查受影響的任務或題目及必要上下文。共用題可集中精讀一次，每版仍須獨立檢查排列、引導、題號、前後銜接、答案、估時與輸出。不可只看 editions JSON 或用關鍵字、分數、結構檢查代替語意審查。
6. 每個變動任務要實際作答，核對 titleZh、missionTagZh、instructionsZh、題幹、選項與真正要執行的操作。辨別主旨、語境、因果、排序和短寫。禁止把閱讀理解說成重組句子。核對 m90 最後的遷移以及 m120 最後的單字、標題、情境應用。段落引用須對得上學生看見的原文，不靠家長答案才能完成。
7. 驗證主課從 Q1 循序漸進，延伸不能突然增加難字、全文搜尋或手機長打。Support 延伸零書寫，Standard 延伸至多 3 題書寫，Challenge 至多 4 題。核對國八漫畫速度線 m120 的整體負擔（含主課和隔天複習），確實有必要才改。保留主課與複習分開交卷，勿新增固定分鐘承諾。逐版重算工作量，沿用 SPEC #205。
8. 重點查 g8-standard-beatbox-duet-v1 的 Q3 應對準第一段 walked out，g9-standard-speedrun-route-v1 的 Q2 應對準第二段兩條路線跑步秒數，並實算門等五秒時的勝負。確認各自四版的 cap-plan 錨點及原文。g8-support-night-market-omelet-v2-m120 的 line3 應為番薯粉與水的比例，對照第 1、2 段、正解與解析，勿混入醬汁甜鹹。
9. 逐題審 18 個 Challenge m120 的 writing.evidence。孩子應讀懂問題、選出能支持判斷的最短原文詞組。檢查答非所問、多解、選段不清、抄開場、題幹洩答及標準答案不是原文的情形。修時同步改 prompt、answer、explanationZh。若其他等義原文也可接受，詳解說明判準。核對 39 個 Standard／Challenge m120 的 writing.headline，題幹有該文章專屬角度，範例自然且八個英文單字以內，允許合理不同答案。避免照翻題幹就完成。
10. 針對受影響題，檢查四個選項、唯一最佳答案、誘答合理性、大小寫及標點洩答、段落語意、跨句證據、教過的單字與文法、事實及 CAP 授權來源。用學生實際可見資料檢查互動。單格選詞點選或拖放後句子讀得通，箭頭表示的完整選項仍為單選。只有明示字母卡和唯一位置的 sequence 才能拖放排列。保留真實書寫，不以答案推選項。明示段落才能提供局部對照。
11. 直接修正發現的錯誤，僅改必要的原稿或 editions 欄位。修選擇題須同步維護 choices 對應語意鍵、itemType、四選項、answer、explanationZh、完整 CAP plan、文章證據和先例。禁止硬套題號、塞重複提示、刪題湊時數、改估時數字或放寬檢查。修改前先移除確定受影響的過期 approvedHashes。編輯期間保留待審原稿 isActive=false。若碰到遠端舊 slug 不得覆寫正式版本，列為未來發布時須處理的版本問題。

## 驗證、獨立審查及交付

12. 用 repo 的驗證流程檢查每個最終受影響版本。跑 pnpm exec vitest run packages/worker/src/golden-week1、pnpm typecheck、node scripts/test-question-tools.mjs。透過 validateGoldenPacketEnvelope 逐版渲染並檢查學生及家長雙 PDF，禁止 skipPdf。記錄每版最終 SHA、估時、Schema、Finisher、CAP 和 PDF 結果。實際查看每個年級與程度的代表頁、修正題與長題跨頁，區分程式驗證和人工目視。PDF 僅存 output/pdf/。無法完成的項目如實列出。
13. 將最終編譯稿、原文、前後文、題目、解答與檢查結果交給未參與該稿撰寫的獨立唯讀 Critic。先獨立作答再比對解答。逐版留下 slug、實際 hash、審查者識別、判決、具體證據與剩餘風險。若退件，定點修、重算所有連帶版本、重跑驗證和獨立複審。無獨立審查能力就標 pending，不得自我簽核或捏造紀錄。
14. 僅在客觀驗證及獨立複審全部通過後，才可將該衍生版最終 hash 寫回本機 approvedHashes。這只代表離線內容核准。兩份變動 Base 的核准另記在 R3 報告，維持 isActive=false 等待另行授權。不得修改原交接快照，請新增 docs/golden-week1-r3-review.json、docs/golden-week1-r3-tracker.json。再載入全庫，比對所有最終雜湊、依賴與核准，驗證未變動版本完整保留。
15. 僅提交本輪教材與審查紀錄，推送目前的 review 分支，禁止 force push。最後用繁中列出實際變更清單、受影響及新增連帶數量、三程度具體前後案例、每項驗證、退件及待審、仍須人判斷的事項、commit 和遠端回讀。清楚確認未上架。
