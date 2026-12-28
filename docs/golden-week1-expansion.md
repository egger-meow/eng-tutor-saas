# Golden Week-1 Expandable Library & Surplus-Token Runbook

黃金第一週題庫採用**無限擴充池 + 兩階段超低價分類路由**架構：
- 核心目標：第一週體驗 `$0`（或極低分類費）且數秒內即時交卷；第二週起維持完整 1 對 1 Author/Critic/Finisher 個人化管線。
- 擴充介面：每當有剩餘 authoring token 時，可隨時產出 1～2 篇新主題教材（含學生卷與家長詳解 PDF），驗證並增量發布進資料庫。

## 1. 檔案目錄與 Envelope 格式

所有 Golden Week-1 教材原始檔放於 `content/golden-week1/<slug>.json`：

```json
{
  "slug": "g8-standard-minecraft-v1",
  "grade": 8,
  "levelTier": "standard",
  "interestCluster": "acg_tech",
  "title": "Minecraft 紅石邏輯與城市規劃",
  "topicTags": ["遊戲", "Minecraft", "程式", "科學與科技"],
  "routingSummary": "適合喜歡沙盒建造、邏輯設計與電玩世界的國二標準程度學生。",
  "isActive": true,
  "canonicalSource": { "...": "完整 Schema 3.0.0 教材 JSON" }
}
```

## 2. 剩餘 Token 擴充流程（每次可只做 1～2 篇）

1. **查看目前缺口與真實學生需求熱點**：
   ```powershell
   pnpm golden:gaps
   pnpm golden:gaps --remote   # 需具備 SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY
   ```
   輸出會列出 9 個 `(grade × levelTier)` 格子的現有篇數、已涵蓋興趣標籤與優先擴充建議（`recommendedNext`）。

2. **用剩餘 Token 產出新包並存為 `content/golden-week1/<slug>.json`**。

3. **本地完整驗證（Schema 3.0.0 + PDF 雙卷渲染 + 版面檢查）**：
   ```powershell
   pnpm golden:validate --slug g8-standard-minecraft-v1
   ```
   快速純結構檢查可加 `--skip-pdf`。

4. **增量發布（上傳雙 PDF 至 `weekly-materials` 並寫入 `golden_week1_templates`）**：
   ```powershell
   pnpm golden:publish --slug g8-standard-minecraft-v1 --dry-run
   pnpm golden:publish --slug g8-standard-minecraft-v1
   ```

## 3. 兩階段分類路由（LLM Router + Deterministic Fallback）

- 當 `(grade, levelTier)` 桶內只有 1 份啟用教材時，**不呼叫任何 LLM**（`single_candidate`）。
- 當桶內有 2 份以上教材時，`start-landing-onboarding` 會將**去識別化**的興趣與避開主題（不含姓名、Email、電話）送給 **Gemini Decision 2**（`gemini-decision-2`，`POST /v1beta/decisions`，`type: "choice"`，支援單次 2～255 選項、`$0.10 / 1M input tokens`、**`$0 output tokens`**、`120–170 ms` 延遲、`1.2s` 超時，可透過 `GOLDEN_ROUTER_MODEL` 覆寫），直接回傳結構化 `choice` 與 `confidence`。
- 若 API Key 未設定、超時（1.2 秒）、發生錯誤或回傳非法的 `choice`，系統自動降級為資料庫 `topic_tags` + `interest_cluster` + `usage_count` 決定性配對，絕不阻斷註冊流程。

## 同篇文章的每週時間版本

每篇原稿只存一份。要加入時間版本，另寫 `content/golden-week1/editions/<slug>.json`，可參考 `g7-support-flipbook-goal-v1.json`。其中 claim 是故意寫錯的筆記，correction 和 whyZh 是訂正與理由，transfer 和 model 是應用題及示範回答，初階的筆記與應用採用下方的選擇題。

載入時由 worker 預先編成三份完整教材。原稿 slug 請保留版本號，尾碼 `-m60`、`-m90`、`-m120` 專供編譯後的版本使用。可用 `pnpm golden:validate --slug g7-support-flipbook-goal-v1-m90` 單獨檢查。60 分鐘版以核對筆記為主，90 分鐘版加入句意、閱讀線索、段落銜接與遷移，120 分鐘版增加鞏固與整合。初階延伸題用點選完成，一般加入短句和下標，進階提早加入跨段整合與證據運用。各版保留主課和複習，實際估時以完整題目重新計算。

### 逐題編修

延伸檔必填 `choices` 物件。編譯器不再把原句機械切割成題，缺少題目會列出需要撰寫的鍵。每個鍵替換同一篇所有使用該題的版本，請勿用顯示題號 E1、E2 當鍵。先對照 `packages/worker/src/golden-week1-editions.ts` 的任務順序。

- `word0` 至 `word5` 為語境詞彙，`ending0` 至 `ending3` 為句意，`link0` 至 `link3` 為段內銜接。
- 選擇題挖空以完整單字為單位，時態與單複數放在選項內，避免由空格旁的字母洩漏答案。
- `line0` 至 `line4` 為句意與理解。初階用五題，另加 `note`、`apply`。一般用前三題，進階只用 `line1`，兩者都要加 `structure` 做跨段整合。
- 每個值含 `prompt`、`itemType`、四個不重複的 `options`、單字母 `answer`、`explanationZh` 和完整 `plan`（CapAssessmentPlan 物件）。可從該版本的 `qualityEvidence.criticalChecks` 找到 `cap-plan:E題號`，解析 evidence JSON 取得原計畫。編修時同步更新命題依據、誘答機制及正確原文錨點。獨立審稿須對照編譯後同組的題幹、實際操作、標題與指引，核對參考題和證據相關性。不得以純回憶標記規避閱讀題證據。未知鍵會使編譯失敗。
- 一般與進階的 120 分鐘版必填 `writing.headline`，進階另填 `writing.evidence`。兩者各含 `prompt`、`answer`、`explanationZh`。標題範例至多八個英文單字。證據題應提出需要判斷的問題，參考答案須是可在原文逐字找到的短語。
- 批次編修前移除受影響版本的舊核准，重新驗證所有共用該題的時長。過往審稿與追蹤檔只代表當時的內容雜湊。

每個版本預設停用。獨立 Critic 審查完整版本、雙卷與估時後，把通過版本的 contentSha256 記入該篇延伸檔的 approvedHashes 物件，鍵為分鐘數字串。只發布已核准的 slug。原稿或編譯內容改變時必須重審，舊雜湊不符會停止載入。不同文章修訂版應使用新 slug。

回寫核准後重新載入題庫再產生追蹤表。用 `pnpm exec tsx scripts/check-golden-tracker.ts docs/golden-week1-r3-tracker.json` 核對當輪檔案的版本、雜湊與本機啟用狀態。後續輪次請換成當輪追蹤表路徑。

上線時先按年級、程度、興趣選文章，同一篇只出現一次。明確避開的主題標籤若有其他選擇會降低優先度。配對完成後才依孩子的 weekly_minutes 選已啟用的同篇版本，自訂時間或缺版時取估時最近的一份。若只有原稿就沿用原稿。這一步只讀資料庫，不呼叫模型、不現場製作 PDF。

R3 上架以追蹤表的 `publicationSlug` 為正式識別碼。將 `-r3` 放在時長尾碼之前，四版共用同一個文章識別碼。保留 `variantSlug` 與核准的 canonical JSON，不改 jobId 或 inputFingerprint。請勿對舊的原稿識別碼直接執行發布。先用新路徑停用入庫、回下載驗證雙卷，再以交易核對並切換整批。已發出的教材保留原路徑。後續改稿另開版本。
