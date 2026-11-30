# Commerce V3 Phase 1：Web 促銷與優惠券

更新：2026-11-30。分支 `feat/v3-promotions`；依作者要求不 commit／push，留給 reviewer 提交。依據配對 API 的 `COMMERCE_V3_API_CONTRACT.md` §1 與 `PromotionPayloads`／`CheckoutPayloads`／訂單 View DTO 實作；沒有修改 API repo。

## 已實作

- §1.5／§1.6 所有 Web 端點的型別化 client；購物車報價使用 repeated `couponCodes`／`couponIds` query，下單使用相同陣列與伺服器總額。
- 結帳：優惠碼 chips、本人可用券（各最多 3 個）、變更重新報價、套用／拒絕原因、總折抵與子單折抵；未知下單沿用既有 sessionStorage 原操作，409 重新報價。報價失敗停止下單。
- `/shop/coupons`：三個分類（保留中歸可使用分類但標示「訂單保留中」，撤銷券歸已過期分類並標示「已撤銷」）、領券中心。未知領券保留原 requestId，ACK 後讀取失敗只重讀。
- 公開 `/shop/promotions`、會員中心／商店導覽連結。
- 現貨／預購顧客訂單詳情的優惠折抵與本人分攤，包含 SKU、商品／運費及回沖狀態。
- `/admin/promotions` 與 `/admin/promotions/:id`：依 `promotions.*` 權限掛載列表／詳情與隱藏寫入；八類優惠、適用／排除 ID、公開商品搜尋、時段／對象／限制、CODE 初始碼、啟用／暫停／結束、加碼、發券、SKU 試算、統計與稽核、員工訂單折扣查詢。
- 員工寫入以快照 closure 保留 UUID／內容／目標／expectedVersion；未知結果鎖住其他寫入並可重試，409 重讀且顯示原因，ACK 後只讀取。未確認操作只留頁面記憶體，離頁會提醒先核對。
- `tests/promotions.test.ts`：repeated query、優惠顯示、八類驗證與限制、隱藏欄位清除、編輯 DTO、狀態分類、原操作與權限來源檢查。

## 驗證

- `npm.cmd test`：14 項通過，0 失敗（含 8 項新增促銷測試）。PowerShell 禁用 `npm.ps1`，使用既有 `npm.cmd` 執行相同 npm scripts。
- `npm.cmd run build`：vue-tsc 與 Vite production build 通過。
- `git diff --check` 通過；`src/assets/`、`package-lock.json` 未變更，無新增依賴。
- 瀏覽器驗證未完成：已準備忽略路徑 `work/promotions-browser.mjs` 的 production dist＋合約 fixture harness，但 Chrome GPU 子程序遭環境拒絕存取（exit -1073741790），瀏覽器退出。沒有瀏覽器 pass 證據，也沒有連真實 API 或 DB。
- build 仍有既有 simplebar 非 module、userInfo 靜態／動態匯入、主 chunk 大小警告。

## 待補

- [ ] 在可用瀏覽器與明確隔離的 V35 API／DB 驗收：桌面／手機、八類建立與編輯、三碼／三券限制、領券／各員工寫入的未知 ACK 同 body 重試、409、預算／名額競爭、訂金預購折尾款、取消／退款分攤與權限差異。
- [ ] **直接購買／直接預購套用優惠**：§1.3 明確不在本階段支援；目前以原價、免運下單，三個相關畫面均提示優惠僅適用購物車。需未來後端合約擴充後再做。
- [ ] 會員生日／等級對象等待 Phase 2；目前表單顯示尚未開放，不能建立。
- [ ] reviewer 提交與 PR CI；本輪不 commit、不 push、不部署。
