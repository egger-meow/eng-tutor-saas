# 紙屬英文藍新付款操作

## 發布範圍

前端由 main 的 CI 發布。本分支部署的兩個獨立入口為 newebpay-checkout 與 newebpay-callback。前者用 auth.getUser 驗證家長，後者只處理藍新 POST。三個商店變數限後端使用，名稱與大小寫見 .env.example。

正式切換需協調網站與資料庫。20270101001000 會撤銷舊結帳權限，20270101002000 提供有日期的確認、付款通知、停扣、額度與到期處理。20270101003000 銜接已交卷孩子的第二份申請。三筆需依序套用。先核對正式庫版本，切勿移除其他分支的 migration 歷史。合併時保留最新 LINE 通知邏輯，並依 launch-readiness.md 確認舊金流已結清、公告與契約資料正確。正式刷卡前先確認負責人已同意實際金額與扣款日。

## 暫停新訂單

由維運人員在受控資料庫執行 `update private_generation.billing_sales set enabled=false where singleton;`。確認後改為 `true` 恢復。此開關只阻止產生或重新提供付款表單。已發出的表單仍可能付款，既有委託、通知、對帳與停扣照常運作。

## 單次一元驗證

在有正式商店設定的本機使用 Node 24。`node scripts/newebpay-one-dollar.mjs C:\IDEA\eng-tutor-saas\.env --check` 只檢查藍新付款頁，無刷卡。若商店允許實際小額驗證，改用 `--local` 開啟只限本機的一次性連結，手動進入藍新。卡片資料只在藍新輸入，授權即實付 NT$1，不會自動退款。請在商店後台以 VERIFY 開頭的訂單確認結果。單次模式不建立定期委託、不連到教材訂單、不提供付款回呼，也無法驗證正式方案的入帳與開通。若只需模擬授權，使用藍新測試商店與測試卡，勿將測試卡送入正式商店。

## 一元定期定額驗收

在已連結本專案的工作樹，使用正式商店憑證。先執行下列第一行，只檢查藍新付款頁。第二行僅供負責人決定實刷時使用。開啟本機網址前先記下 PROBE 開頭的訂單編號。送出卡片會立即扣 NT$1，之後每月各 NT$1，共三期。

~~~powershell
node scripts/newebpay-one-dollar.mjs .env --check --period
node scripts/newebpay-one-dollar.mjs .env --local --period
node scripts/newebpay-one-dollar.mjs .env --status PROBE_ID
# 只在後台已確認有首期交易時單次核對，不回填收據或變更委託
node scripts/newebpay-one-dollar.mjs .env --verify-first PROBE_ID
node scripts/newebpay-one-dollar.mjs .env --stop PROBE_ID
~~~

付款後返回首頁，第三行請換成實際編號，確認 verifiedCharges 為 1。若只驗第一期，第四行會真正終止該測試委託，仍需在藍新後台確認。若未收到回呼或結果不明，直接在商店後台核對與終止，切勿重刷。工具只記錄這張驗證單，不會開教材或退款。實際交易不在教材營收內，仍須獨立對帳。

## 提前續購與提醒

20270101004000 和 20270101005000 依序提供接續與營運功能。前約已全繳或確認停扣後，台灣日期到期前 14 天內可提前確認新單。20270101006000 起，到期日前續購月繳用 M + PeriodStartType=3，以到期日的日數設定 PeriodPoint。PeriodFirstdate 僅適用日週期。委託成功核對 DateArray 後顯示預約，首期收到實際授權通知才延長權益。若排程不符、扣款未確認或中途離開，須先在藍新核對原單與委託，禁止另開單重刷。年繳與到期當日續購立即付款。服務與額度從原到期時接續。新服務開始前若辦理立即終止及退費，原權益恢復。原合約過期後則重新購買。

到期前七天、前一天、當日及到期後七天，通知排程於台灣時間 09–19 時段選取符合條件的家長。家長可在訂閱管理關閉。已有待付或新合約、待核對、測試、退費與停止提醒者略過。後台「訂閱與營收」列出通知待查、待付款與逾期單。傳送不明時先查紀錄，避免跨渠道重送。

## 真人驗收

1. 使用家長帳號登入新版 /billing，使用未訂閱、非內部測試的授權孩子資料。查看條款及退款方式後再選方案。不要在同一個孩子同時測兩個方案。
2. 月繳核對今天、下兩個月同日或月底，共三期。藍新頁應顯示每期 NT$299，總額 NT$897。首筆刷卡會實扣 NT$299 並建立後兩期的委託。刷卡成功後確認狀態與已付期限。若不想繼續實扣，使用「停止後續扣款」並在藍新確認該筆委託已終止。停扣不退首期。
3. 年繳用已設定 Apple Pay 的相容裝置開啟。確認藍新頁為 NT$2,190 一次付清。Apple Pay 付款面板出現後仍可退出。授權後會實扣全額。
4. 核對付款交易、對應孩子的可用期限及另一孩子不受影響。重新整理與同筆重送不應延長期限。期滿不續約，完整合約或已停扣的訂單在到期後由排程每五分鐘清理。付款權益在截止時間即停止。
5. 退款需先在藍新核對請款狀態並由授權人員辦理。確認原交易、金額及退款完成後，使用 record_billing_refund 登記同一退款編號。立即終止服務需先確認停止後續扣款，再以 close_billing_order 結清。這兩個 RPC 只更新內部紀錄。

## 第二份教材

提前續購不會自動申請。首次確認結帳時已交第一份的孩子，首筆成功入帳會嘗試申請第二份。額度從首筆付款時間起算。後續期款、回到網站與重送通知均不會再觸發。尚未交卷的家庭可在交卷後自行申請。

若排入製作失敗，付款仍然有效。每五分鐘執行一次的 paperbond-retry-paid-week2 會重試到期的工作。若連續失敗，先檢查資料庫警告與原申請狀態，勿請家長再次付款。訂單已關閉或權益已到期時停止重試。

## 對帳

僅限有權限的維運人員。在正確連結 Supabase 的工作樹執行，商店訂單編號必須來自藍新交易明細。年繳使用完整 PB 訂單編號，月繳使用該期實際 OrderNo（含期數）。不要猜單號或輪詢查無資料的交易。

```powershell
node scripts/newebpay-reconcile.mjs C:\IDEA\eng-tutor-saas\.env <商店訂單編號> --check
```

確認金額、交易與商店一致後，將 --check 改為 --apply 可補登查證成功的交易。工具不發起扣款或退款。月繳缺少委託編號時，必須向藍新確認原始委託與首期授權回傳。請勿單憑返回畫面、建立委託、查無訂單或逾時開通或解除保留。

退款經藍新確認後，用以下指令登錄已完成的退款。用實際交易序號、退款序號、整數金額與退款 UTC 時間替換參數。重送相同紀錄不重複計算，不會發起退款、停扣或關閉權益。

~~~powershell
node scripts/newebpay-reconcile.mjs --record-refund TRADE_ID REFUND_ID AMOUNT YYYY-MM-DDTHH:mm:ssZ --confirmed-at-provider
~~~

在受控 SQL 環境檢視待核對項目，不將輸出貼到公開渠道。

```sql
select id, plan, state, confirmed_at, paid_until, review_at, week2_retry_at
from private_generation.billing_orders
where review_at is not null or week2_retry_at is not null
   or (state='pending' and confirmed_at < now()-interval '15 minutes')
   or (state='active' and paid_until<=now())
order by created_at;
```

如確認未付款、無有效委託且舊表單已不可能再請款，由維運人員在鎖定並重新確認訂單仍為 pending 後使用 close_billing_order 結清。當期扣款失敗、授權期數因信用卡到期縮短、缺期、停扣結果不明及遲到付款都需核對藍新後台，避免重複收費。對帳完成後再解除保留。不要將付款表單、通知原文、回呼網址或卡片資訊寫入紀錄。

[藍新官方技術文件](https://www.newebpay.com/website/Page/content/download_api) 提供幕前支付 2.3、定期定額 1.5、變更委託狀態 1.0 及單筆查詢 1.3 的參數。
