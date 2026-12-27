# ELPSY Shop Vue 網站交接
## 2026-12-28 發票指令儲存測試

抽出 serializeCheckout，實測含公司、載具、捐贈資料的宅配指令只保存顧客範圍與查單收據，不保留任何發票欄位。補測舊版宅配相容。npm test 170 通過、npm run build 通過。另以 Chrome 桌面與模擬手機操作預購，驗證帶入公司資料、修改載具、切換超取後保留選擇，送單以本機攔截請求驗證。未改受保護檔。待同版審查、驗證及公開站驗收。

## 2026-12-28 結帳頁發票資訊與預設設定

移除頁首連結，CustomerCheckout 與 InvoiceSettings 共用 InvoiceFields。依登入會員帶入預設，個人載具、公司及捐贈動態顯示，切換清空無關欄位。saveDefault 預設關閉，勾選才隨本次下單變更預設。只在 API 明確回傳 writable 時顯示，舊版 API 可正常結帳。含發票資料指令只留記憶體，重整僅用 requestId 核對結果。共用展示帳號另有提醒。無真實發票。未動受保護路徑。

npm test 169 通過、npm run build 通過、i18n 原始樣板文字 0。本機 Windows Chrome 1440×900 及 375×812 手機模擬，以攔截發票及送單請求測試欄位切換、無效資料、是否更新預設、未收到回應原操作重試、重整查詢及偏好儲存。未在展示站建立訂單。待獨立審查、分支驗證與自然部署後複測。

## 2026-12-27 選店審查補強

PickupMap.vue 在廣域拖曳時沿用原排序，避免重複計算上萬筆距離。utils/pickup.ts 明確標示缺少分店名的據點。CustomerCheckout.vue 送單前也核對座標與店號，重載失敗時保留重選提示。先前 Chrome 測試已確認底圖失敗仍可使用清單，已失效門市不送單。npm test 168 項及 npm run build 通過。未動受保護檔案。手機觸控可能擴大圖釘的點擊區，拖動時由地圖接管手勢，輕點仍可選店。Windows Chrome 桌面滑鼠、375px 模擬觸控拖曳與選店複測通過。待新版獨立審查與分支驗證。

## 2026-12-27 全台超商選店地圖

PickupMap.vue、utils/pickup.ts、CustomerCheckout.vue 及 shipping.ts 改用 API 門市目錄。支援地圖群聚與拖曳、品牌及縣市區域、店號和名稱查詢。點「離我最近」才請求定位，瀏覽器以直線距離排序及篩選，定位不寫入訂單。下單前依門市版本單筆重查。配送仍為模擬。顧客與後台標籤同步調整。未修改受保護路徑。

圖資來源為 Geofabrik 台灣擷取檔，© OpenStreetMap contributors（ODbL），選店視窗右下提供資料下載。共 11,824 筆，涵蓋 22 縣市四大品牌。部分店名、店號、地址缺漏，無法代表實際物流服務。每週更新由主機執行，見 figura-api tools/pickup。

npm test 168 項、npm run build 及本機 Windows Chrome 桌面與 375px 模擬通過。驗證 11,824 筆群聚、定位拒絕與模擬座標 1 公里排序、品牌行政區查詢、店號 121792 選店與最近門市。另用全新隔離 MySQL、Redis、Spring Boot 與 Chrome 完成現貨與混合訂單，模擬回應中斷重整後沒有重複下單。待同版獨立審查、分支驗證及自然部署後複測。

## 2026-12-27 配送優先結帳與超商選店

CustomerCheckout 先選配送，宅配核對本人地址，超取使用 pickupContact、pickupStoreId 和門市快照。PickupFields 支援帶入展示資料。PickupMap 依品牌、縣市、行政區或關鍵字篩選，支援拖曳、縮放、點選、最近選店與主動定位排序。底圖依 OpenStreetMap 標準圖磚政策按需載入，附來源標示，圖磚失敗可用相對座標與清單。座標、品牌門市皆為模擬。超取同頁重試限原操作，重整後僅留指令編號和金額供本人查詢，不留姓名、電話或其核對碼，不重送。依賴 API 80264d0 和 4d527fb。未改 package-lock.json 或 src/assets/。

npm test 167 通過，npm run build 成功，既有大檔警告。i18n 模板零遺漏，腳本掃描多一筆台字正規化。Windows 可見 Chrome 獨立暫存設定檔桌面與 375px 模擬手機，使用本機 dist、展示站讀取、門市及地址測試資料，攔截送單。驗證現貨與預購、配送切換、無住址、定位成功與拒絕、底圖失敗、切回宅配只送地址、未知結果重試、重整後只查詢 404 及查到後導向訂單清單。未真機測試，未在公開站建立訂單。初版審查要求移除取貨資料核對碼，已移除。待同版重審、驗證與自動發布後再核對。

## 2026-12-27 收藏比較與購物車到貨分組

SavedComparison、SavedProducts、CustomerFavorites 支援同頁 2–4 款比較。savedOffers 只在本次使用期間比對同 SKU 或批次，登入身分變更時清空，不做背景通知。ProductAlertPanel 依商品調整提醒入口，CustomerCart 依現貨與預計到貨月份區間分組，不變更訂單或計價。桌面與模擬手機驗證訪客 3 款收藏、比較、現貨與預購加車及分組。會員降價、補貨、比較與跨月分組用隔離模擬 API 驗證。 未改後端、package-lock.json 或 src/assets/。npm test 164 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-27 作品系列角色圖鑑

ProductList 在單一完整作品清單嵌入 SeriesShowcase，seriesStories.json 新增八篇原創短故事、主題色與英日文。沿用收藏狀態，僅顯示符合原創設計且全部在一頁的系列。桌面 Chrome 八系列核對角色數、選角，模擬手機測兩系列，測收藏進度與詳情跳轉。 未改後端、package-lock.json 或 src/assets/。npm test 162 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-27 探索與智慧搜尋入口

ShopLayout 在空白搜尋欄顯示 3D、現貨、即將截止、智慧搜尋範例與圖搜，最近五次輸入只留在元件記憶體，帳號與語系切換時清空。桌面及模擬手機測選單底端可點、3D 入口、智慧範例導航、清除搜尋與開關圖搜，未上傳檔案或量測 AI 排序品質。 未改後端、package-lock.json 或 src/assets/。npm test 162 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-27 商品資訊與尺寸導覽

ProductDetail 增加商品介紹、規格、購買須知定位、高度尺、系列及最近瀏覽入口。ProductGallery 改背面標籤，CollectionHero 在內嵌模型拆解後加零件圖例。桌面與模擬手機 375px 測規格定位，另於 360、768px 測拆解標籤、付款與預購說明、夜貓 16 公分與拆解。未提供底座尺寸或配件清單時不推測。 未改後端、package-lock.json 或 src/assets/。npm test 162 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-27 到貨與截單篩選

ProductList、Preorders、TimingFilters、shopTiming 與 ProductCard 新增到貨月、今天及本週截單，清單可選可購買與 3D。額外條件依伺服器排序彙整後分頁，每頁 50 件，上限 10 頁，超限或資料不一致要求縮小範圍或重讀。商品清單依摘要批次，逐批查詢請用預購情報。桌面及模擬 375px 確認三款模型、月份組合、預購抽屜與本週條件。 未改後端、package-lock.json 或 src/assets/。npm test 162 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-27 手機商品頁購買列

ProductDetail 與 ShopLayout 將品名、狀態、售價和單批預購時程提前，底部依商品切換收藏與購買或選擇入口。桌面與模擬手機 320／375／430px 驗證預購、現貨加量後加入訪客購物車，手機另測收藏、導覽恢復。多批次未實測。 未改後端、package-lock.json 或 src/assets/。npm test 157 項及 npm run build 通過，仍有大分包提示。Chrome 使用 Windows 本機可見獨立設定檔、dist 搭配展示 API，未送單、未測真機。下一步核對同 SHA 審查與 verify，快轉後等自動部署複驗。

## 2026-12-26 首頁主題選物與活動入口

CollectionHero、HomeSections、ProductCard 共用 useCatalog.productPrice。首頁三款主打同步帶出價格、預購日期或供貨狀態。ShopHome 只展示已開始、未結束且未額滿的公開活動，失敗省略。ThemeShelf 與 homePicks 按 src/brand/homePicks.json 的設計清單挑選星空、森林、冬日與甜點，每組同作品四款才顯示，使用目錄快照，最終庫存、配額和價格仍以訂單確認為準。主題由網址 theme 記錄，沒有新增個人追蹤。保留 3D、快速預覽與原有交易。未更動後端、package-lock.json、src/assets/。

npm test 157 項及 npm run build 通過，仍有 SimpleBar、分包提示，翻譯稽核模板 0、腳本 30。Windows Chrome 可見視窗獨立設定檔，本機 dist 配展示 API，桌面和模擬手機測 320–1600px，驗證切換主打與拆解、主題四組各四款、快速預覽與收藏、清單篩選、完整系列與返回、公開活動名稱一致。另以模擬回應檢查失效、額滿、未開始及失敗的活動不顯示，320px 英日文與減少動態。未領券、未送單、未測手機真機。下一步核對同 SHA 驗證與獨立審查，快轉後等待自動部署並用 devflow/local/fig-ui-1224/ed.cjs live 複驗。

## 2026-12-26 商品卡快速預覽與詳情互動模型

ProductCard 新增獨立預覽按鈕，ProductPreview 原生對話框可看圖、切圖、收藏並前往商品或預購批次，不代替下單。ProductMedia 沿用 featuredPieces 核對三款設計，點選 3D 才啟動 CollectionHero 內嵌模式。支援拆解、旋轉、配件與重設，切回圖片保留原圖序號，沒有匹配模型的商品只顯示圖片。ProductDetail 單批預購省去重複的批次選擇框。未改後端、package-lock.json、src/assets/ 或交易流程。

npm test 154 項、npm run build 通過，原有分包與 SimpleBar 提示仍在。翻譯稽核模板 0、腳本文字 30。Windows Chrome 可見視窗獨立設定檔，dist 配展示 API。桌面與模擬手機測三款詳情與拆解、圖片切換、快速預覽、收藏、關閉與預購跳轉。另測 320px 模擬英日文及阻擋 3D 載入的圖片備援，桌面展示會員預覽、登出後訪客現貨與預購加入購物車。未送單，未測真機。下一步同 SHA 驗證及獨立審查後快轉，待自動部署以 devflow/local/fig-ui-1224/preview.cjs live 複驗。

## 2026-12-26 訪客收藏、最近瀏覽與商品文案

ShopLayout、useFavorites、SavedProducts 讓未登入者從頁首查看、取消瀏覽器內的收藏（上限 100 件）。deviceLists 檢查商品 ID。登入後沿用會員清單，合併只清除伺服器確認的品項，共用帳號仍先提示。訪客最近瀏覽只存分頁 20 件，登入時清除。會員沿用原紀錄與設定。ProductDetail 並行載入預購資料，避免暫現缺貨表單。簡化商品卡、款式及預購提示，保留 AI 與模擬交易說明。未動後端、package-lock.json、src/assets/。

npm test 153 項、npm run build 通過，保留既有分包與 SimpleBar 提示。翻譯稽核模板 0、腳本文字 30（含辨識展示批次的原文）。Windows Chrome 獨立設定檔可見視窗，桌面及模擬手機 320–1440px 以 dist 配展示 API 測收藏、重整、最近瀏覽與清除、取消共用合併、登入、會員收藏與登出、預購詳情。讀取失敗重試及部分合併用隔離模擬回應驗證。雙分頁連續收藏 9 件曾重複讀取導致 429，SavedProducts 依商品共用請求後，9 件只讀取 9 次，跨頁移除與分頁紀錄隔離通過。未實寫共用收藏、未送單、未測手機真機。下一步核對同 SHA 驗證與獨立審查，自動部署後以 devflow/local/fig-ui-1224/saved.cjs live 複驗。

## 2026-12-26 商店跨頁寬度與商品欄數

ShopLayout 共用 1648px 外框，桌面單側留白 24px，導覽、分類選單、購物保障與頁尾跟著外框對齊。路由 meta.wideStorefront 讓首頁、商品與圖搜、預購、行事曆、優惠活動使用寬版，保留登入、會員與結帳各自原本的內容限制。769–1279px 收合會員與語系設定，仍顯示搜尋框和購物車。ProductList 篩選結果可用寬度達 1080px 時一排五款，預購仍為每頁 12 款、桌面最多四欄。ProductGallery 與預購詳情依顯示寬度選圖。未改後端、資料、權限、package-lock.json 或 src/assets/。

npm test 150 項及 npm run build 通過，仍有 SimpleBar、分包大小提示。Windows Chrome 可見視窗獨立設定檔，本機 dist 配展示 API，桌面及模擬手機切頁比對頁首、導覽與頁尾，涵蓋 320–2560px 多個寬度。另測平板選單、英日文頁首、分類、商品、預購、月曆與手機清單、優惠及展示帳號登入、會員、結帳頁與登出。未送單，未測手機真機。下一步依同一提交驗證與獨立審查結果快轉，待自動部署後以 devflow/local/fig-ui-1224/width.cjs live 複驗。
## 2026-12-26 首頁完整公仔拆解

CollectionHero 與 collectionStage 改為預設顯示完整公仔。figureRig 共用網格、分件位移和導引線，catFigure、sealFigure、camelFigure 建立杏燈巡夜貓 10 件、苔航引水員 8 件、砂鐘小駝 12 件。可轉動、切換正背面、放大、逐步拆裝，保留配件特寫及點燈、磁針、翻轉，切換商品時回到組合狀態。同步繁中、英文、日文。這是依商品圖設計的互動概念模型，未推定實體內構、未替其他商品套用通用公仔。無後端、依賴、package-lock.json、src/assets/ 或資料變更。

npm test 通過 150 項，含 tests/figureRig.test.ts 的三款分件數、位移、有限值和組合復位測試。npm run build 成功，SimpleBar 和分包大小提示仍在，3D 動態模組 gzip 約 156 kB。i18n 稽核模板 0 遺漏，腳本仍為 29 筆。Windows Google Chrome 獨立暫存設定檔可見視窗以本機 dist 和公開展示 API 驗收，桌面及模擬手機測三款、拆解、背面、縮放、重設、配件、減少動態及商品導覽，桌面另測拖曳、鍵盤、捲動、3D 模組失敗時的圖片和商品連結。檢查 320–2560 px 多個寬度及切換英日文。未測真機。下一步核對獨立審查和同提交 verify，依既有自動部署流程切換後再驗收公開首頁，任務與畫面記錄留在本機 devflow/local/fig-ui-1224。

## 2026-12-25 首頁收藏特寫

ShopHome、HomeSections、ShopLayout 改為寬版首頁、分類捷徑、最新上架、截單倒數、熱銷排行與作品圖卡。CollectionHero 動態讀取 collectionStage.js，以 Three.js 呈現提燈、羅盤和砂鐘，提供拆解、拖曳、滑桿、鍵盤、場景操作與桌面捲動。featuredPieces.ts 依既有設計與當次商品配對，不寫死 ID。只展示配件概念，無法載入 3D 時顯示商品圖，沒有配對則用既有輪播。ProductCard、FavoriteButton、ProductGallery、ProductDetail 增加卡片傾斜、收藏回饋、指標放大鏡與購物車成功動畫。購物車動畫以每筆已成功的加入動作獨立觸發，避免交替操作預購與現貨時沿用上一筆成功狀態。保留點擊放大、原交易及驗證。未調整後端、package-lock.json、src/assets/ 或正式資料。

npm test 通過 147 項，包含多語配對、錯配和倒數邊界。npm run build 成功，保留 SimpleBar 及分包大小提示，3D 模組獨立下載，gzip 約 138 kB。語系檢查模板無遺漏，腳本列出 29 個字串（新增三個為對照用商品原名）。Windows Chrome 可見獨立設定檔載入本機 dist 與展示站公開 API，測桌面及模擬手機，三個場景切換、展開組合、燈光／指針／翻轉、減少動態、分類頁籤、訪客收藏、商品圖放大、現貨及預購加入訪客車。另驗證訪客重複加入現貨成功各一次動畫、預購成功一次動畫、本機攔截模擬 503 不播放動畫，抽查分類、作品、排行榜與預購批次連結。桌面另測指標、鍵盤、滾動與阻擋 3D 分包時的圖片備援。繁中、英文、日文，檢查 320 至 2560 多種寬度。未下單、未驗真機或低階行動 GPU。下一步為獨立審查、同版驗證、主線自動發布和上線複驗。

## 2026-12-25 複合欄位焦點

ShopLayout 的 .search-row 包住搜尋輸入、智慧搜尋、以圖搜圖與送出按鈕。提示在框外。src/brand/field-focus.css 由 main.ts 載入，PasswordField 以及 ProductDetail、CustomerCart、CustomerCheckout 的數量控制共用 :focus-within 外框。按鈕保留 Tab 內框，最低價、最高價和驗證碼各自高亮。直接購買的數量控制原本會被撐到約 886px，已收至按鈕實際寬度。未修改 API、驗證流程、鎖檔或原始素材。

npm test 144 項與 npm run build 通過，保留 simplebar 和分包提示。語系檢查模板無遺漏，腳本 26 字串。使用 Windows 本機 Chrome 可見暫時設定檔，桌面 1440 及模擬手機 375 驗收一般／智慧搜尋、工具按鈕鍵盤巡覽與圖片視窗、價格兩欄、前後台密碼及顯示切換、商品、訪客購物車、展示帳號直接購買的數量框。前後台 MFA 輸入畫面使用本機攔截模擬 challenge，未測實際驗證、未下單、未驗真機。待獨立審查、同版驗證及發布後線上複測。

## 2026-12-25 以圖搜圖與智慧搜尋

ShopLayout 相機按鈕開啟原生 dialog，保留 /shop/image-search 獨立入口。ImagePicker、useImagePreview 支援拖放、貼上、選圖與手機拍照入口，本機檢查 JPG／PNG、5 MiB、檔頭及解碼。確認才送出既有 multipart 請求，使用共用無文字骨架遮罩。imageSession 僅在記憶體保留本次結果和縮圖，清除、離開或重整後不還原。ProductList 區分語意排序及關鍵字篩選，切回關鍵字才顯示對應數量及排序。未改後端、演算法、資料、鎖檔或 src/assets。

npm test 全部 144 項及 npm run build 通過，保留既有 simplebar 與分包提示。語系模板 0 遺漏，腳本保留 26 字串。已更新 v3_ai_e2e.mjs 確認步驟並檢查語法，未跑整套模型評測。本機 Windows Chrome 可見視窗 1440、模擬手機 375 使用本機編譯與公開搜尋 API，杏燈巡夜貓主圖回 7 件且原商品第一，智慧搜尋「提著燈籠的黑貓」回 SEMANTIC 24 件、該商品第三。桌面以合成事件測貼上與拖曳，模擬 404、429、空結果、取消及關鍵字回退。待同版獨立審查、分支驗證與自動部署後線上複測。手機實際拍照及裝置選檔器待真機確認。

## 2026-12-25 展示商品造型與概念資料

src/brand/collectibles.json 記錄 95 款公開展示品各自主圖的特寫位置、三語圖說、設定高度與設計分組。現有四類圖稿均有設計資料，原圖可見關節、配件、底座和紋理，維持 5 張圖庫，不重繪。來源為本機 figura-api 工作目錄的原始 designs.json、公開型錄和展示站三語商品名稱，95 張 MAIN 指紋均符合主機 seed。collectibleDisplay.ts 限已知 AI_CONCEPT 主圖替代文字、品名與分類配對，已有材質或高度資料時沿用原值。重建後不依賴舊 UUID。ProductCard 顯示概念高度，ProductDetail 可切換特寫與全貌。這些是前台展示設定，不代表製造規格。未改價格、配額、資料庫、原圖、鎖檔或舊素材。

npm test 142 項及 npm run build 通過，保留既有 simplebar 與分包提示。i18n 模板 0 未翻譯，腳本保留既有 26 字串。本機可見 Chrome 驗收桌面 1440、模擬 375 寬，抽查四類、切換特寫、原圖庫及三語。初次載入詳情時 watch 讀取尚未初始化的商品，修正後兩端皆通過。後續調寬表頭並完成編譯，對照圖稿修正日晷、信筒等三語圖說和取景位置。待獨立審查、分支驗證、部署後線上驗收。圖片與名稱改版時需重新核對位置及圖說，未測真機。

## 2026-12-25 商店分類與導覽

CatalogNav.vue、ShopLayout.vue 與 ProductList.vue 將四類和現貨入口設為固定範圍，舊單一分類連結可轉入新頁。shopCategories.ts 比對三語展示主檔名稱並查詢實際 ID，清除篩選保留入口。頁首整合智慧搜尋和以圖搜圖，新增品牌作品選單、手機篩選面板、卡片收藏與截止提醒。詳情、預購頁及首頁同步顯示分類名稱。未改主檔、交易、套件鎖檔或舊素材。

npm test 139 項通過，npm run build 成功，保留既有 simplebar 與分包提示。語系檢查未發現未翻譯模板，腳本 26 個字串含舊分類比對。已調整 v3_ai_e2e.mjs 操作方式並檢查語法，未跑整套模型評測。Windows Chrome 桌面及模擬手機以本機編譯搭配展示站公開讀取驗收分類、篩選、收藏、排序、翻頁返回、語系、品牌作品、智慧搜尋及以圖搜圖入口。未上傳圖檔或建立訂單。新網址頁籤標題需後端 36f1561。待同版獨立審查、驗證、自動發布及線上 Chrome 複測。

## 2026-12-25 預購情報與詳情頁

Preorders.vue 與 PreorderCard.vue 改為含預購商品圖的四欄桌面、兩欄手機列表。依預購狀態、品牌、作品、價格及排序切換，使用網址保留選擇。preorderStore.ts 處理台北倒數、跨年到貨與訂購條件，名額用完或已截止不顯示購買入口。詳情保留原批次說明、付款條件和可直接預購的結帳連結。上架圖沿用行事曆縮圖載入控制，新查詢由 figura-api 8bfd31b 支援。未修改鎖檔或舊素材。

npm test 136 項、npm run build 及語系檢查通過。保留既有 simplebar 與分包大小提示、17 個腳本字串。Windows Chrome 桌面和 375px 模擬使用本機介面與模擬列表查詢，檢查分頁、篩選、排序、失敗重試、已截單與額滿，搭配展示站公開圖片、詳情及訪客結帳試算。未送出訂單，未測真機。待獨立審查、自動驗證及部署後使用新版線上列表複測。
## 2026-12-25 行事曆縮圖請求控制

13a8201 線上切換清單時，原生延遲載入仍會大量預載圖片，部分回應 429。CalendarItem 改由 calendarThumbnails.ts 觀察接近畫面的圖片，每 120ms 最多放行一筆新請求，切換日期、移出畫面或卸載時清除待載項目。維持原主機限制、圖示備援及公開圖片路徑，未改鎖檔或舊素材。

npm test 133 項、npm run build 通過，保留原有 simplebar 和分包警告。Windows Chrome 桌面與 375px 模擬手機使用本機新版搭配線上 API，月份清單首屏 64 筆只載入 4 張，切月、選日、雙模式、篩選、圖片、商品跳轉、公開 ICS 下載和訪客登入後個人下載入口皆通過，未再遇到 429。另以合成資料檢查失敗重試、跨日、日期未定、快速切月及英日文。未下載個人行事曆、未測真機。待獨立審查與自動驗證、部署後按照相同操作複測。
## 2026-12-25 發售與預購行事曆

ReleaseCalendar 改用商店內容寬度，桌面預設月曆、手機預設日期清單。可切換月份、回本月、依發售／預購截止／預估到貨篩選。首次當月空白時向後兩月尋找有活動的月份並提示，手動選擇不跳月。CalendarItem 連至商品頁、按需載入公開縮圖，缺圖使用圖示，保留概念展示標示。releaseCalendar.ts 以台北日曆日倒數、跨月到貨區間末日不含 end，只有月份的商品獨立分組。ICS 仍下載所選月份起三個月的所有類型，登入才顯示個人下載。未新增套件、未修改鎖檔或舊素材。

npm test 132 項與 npm run build 通過，保留既有 simplebar 與分包大小警告。語系檢查無遺漏模板文字，17 個腳本字串含本次辨識後端固定後綴的 2 個。Windows Chrome 桌面和 375px 模擬手機測試切月、篩選、選日、商品連結、公開 ICS 檔、登入後下載入口，另以合成資料測試跨日、日期未定、失敗重試、快速換月與英文日文。未下載會員個人行事曆，未真機測試。搭配 figura-api 61b3eee 提供縮圖，待分支驗證、獨立審查、自動部署後確認線上圖片與操作。

## 2026-12-25 優惠活動、領券與空清單

ShopPromotions、PromotionCard 與 OfferGrid 分開呈現自動優惠及領券，列出門檻、資格、時間與動作。CustomerCoupons 領券中心只列會員券。兩頁共用 useOffers 的登入狀態、領券及同一操作重試。無活動可逛商品，讀取失敗才顯示重新載入。前後台 55 個元件共 80 處使用 EmptyState，保留原有頁面權限及交易流程。未改後端、資料表、套件鎖檔或舊素材。

透過展示管理頁建立四檔活動，至台北時間 2027-12-24 23:59。首購滿千折百、全館 95 折與兩件 9 折自動擇優，滿兩千免運券另領。保留原優惠碼。後台分別試算四檔及組合，商品 2,600 元加運費 90 元，兩件以上折 260 元與免運共折 350 元。指定活動試算不檢查會員資格，實際結果依結帳為準。展示站每日凌晨重建資料，本次透過後台補回四檔活動，另由 figura-api 的展示初始化提供重建後的活動。

npm test 127 項、npm run build 及語系檢查通過，仍有既有 simplebar、分包大小警告及 15 個腳本字串。Windows Chrome 桌面及 375px 模擬檢查活動、登入、領券中心及空清單，使用合成回應測試活動空白、讀取失敗重試及領券中斷沿用原操作。活動頁和領券中心以本機測試資料確認已領、領完、過期皆無可點擊領券按鈕，交易腳本補上領取後檢查。未消耗共用券、未送出訂單、未跑整套交易或真機。待獨立審查、分支驗證及自動更新後複測。

## 2026-12-24 前後台無文字載入骨架

index.html、App.vue、brand/loading.css 與 LoadingSkeleton.vue 統一首次開站、較慢的換頁、清單、商品卡及局部讀取狀態。鈴鐺保留四列骨架與固定高度，移除文字及轉圈，載入狀態仍有無障礙名稱。商品載入時不預先顯示「共 0 件商品」，首頁也等資料回來才顯示預購和庫存。pageLoad.ts 在換頁 140ms 後才顯示全頁遮罩，等待新頁掛載當下的會員及後台資料讀取，被導回原頁立即解除，最長 10 秒解除遮擋。寫入、背景更新與個別區塊另處理，保留失敗及重試提示。未改 API 契約、資料、套件鎖檔或舊素材。

npm test 124 項（含實際 Vue Router 連續重新導向回原頁）、npm run build、交易測試腳本語法檢查通過。既有 simplebar 與分包大小警告仍在。Windows Chrome 本機編譯版以桌面及 375px 模擬檢查首次開站、首頁、商品篩選失敗與重試、展示會員通知、展示管理員商品頁及登出，另以合成通知檢查延遲、失敗重試、關閉與空清單。另用本機模擬的搜尋引擎內容測試關閉 JavaScript 及腳本載入失敗，確認遮罩消失後可操作。未逐頁驗收、未跑整套交易或真機。待同版獨立審查、分支驗證及自動部署後複測。

## 2026-12-24 鈴鐺預覽載入遮罩

NotificationBell 固定預覽高度並依視窗縮放。NotificationFeed 在預覽清單區顯示四列骨架和載入狀態，標題及下方連結固定，只讓內容捲動。支援減少動態效果。未改 API、資料、套件鎖檔或舊素材。

npm test 119 項與 npm run build 通過，保留既有 simplebar 與分包大小警告。Windows Chrome 本機編譯檔加合成通知，桌面與 375px 模擬驗證慢速載入、關閉、失敗重試、空清單、減少動態效果及視窗高度穩定。scripts/e2e/v3_business_e2e.mjs 增加延遲回應檢查並通過語法檢查，未跑整套交易、未測真機。待獨立審查、同版驗證與自動部署後複測。

## 2026-12-24 通知中心與鈴鐺預覽

ShopLayout 與 NotificationBell 預覽最近四則通知。NotificationFeed 共用分組、未讀篩選、標記、載入與導向，通知中心寬度 960px，依今天、昨天、更早分組。通知設定獨立至 /shop/notifications/settings。前端保留未確認全讀命令的原始截止時間及操作編號，整批標記僅在全部分類第一頁或鈴鐺預覽提供。搭配 figura-api 40709ff 的群組分頁與公用會員安全隔離。未改鎖檔或舊素材。

npm test 119 項、npm run build、v3_business_e2e.mjs 語法檢查通過，保留既有 simplebar 與大型分包警告。本機 Windows Chrome 以編譯檔及合成通知操作桌面、375px 模擬，驗證分類、分頁（含第二頁載入失敗後重試）、未讀、單筆跳轉、整批重試、設定及鈴鐺，另查繁中、英、日 320–1280px 頁寬。未跑完整寫入交易、未測真機。待同版獨立審查、驗證及自動部署後以共用與自建會員複測。

## 2026-12-24 暫停商城 3D 與 AR 展示

ProductDetail 一律使用 ProductGallery，展示資料重新建立或後台啟用模型也不會顯示檢視器。首頁及圖集保留 AI 示意圖說明，ProductModelPanel 提醒已啟用模型仍可能公開下載，繁中、英文、日文同步。保留 ProductModelViewer 原始碼、模型管理、API 與所有資料。未動鎖檔及舊素材。未來有對應商品的模型再評估重新接入，需同步調整 scripts/e2e/v3_business_e2e.mjs 第 14 步。

tests/models.test.ts 加入前台無檢視器的防回歸檢查。npm test 117 項及 npm run build 通過，既有 simplebar、分包大小警告仍在。第 14 步改驗 API 保留啟用模型、商品圖片放大及無模型請求，通過語法檢查，未跑完整寫入流程。Windows Chrome 本機編譯檔搭展示站 API，桌面與 375px 模擬核對首頁、月梨信差圖片切換放大及管理員模型區，無下載模型。待獨立審查、同版驗證與自動更新後複測公開站，未測真機。

## 2026-12-24 後台導覽、手機卡片與操作說明

ReportsAdmin 將銷售概覽、低庫存提醒分開查詢，另設營運分析與匯出入口。StockAdmin 可在已載入的款式中按名稱選取，保留編號查詢，StockTable 和採購建議支援分頁。調整後台卡片、通知、安全說明、限購與風險、出貨、匯入及空清單。AI 助手優先呈現功能狀態，診斷鍵名留在程式，顯示文案另有測試。npm test 116 項及 npm run build 通過，simplebar 與大檔警告仍在。Windows Chrome 本機編譯檔搭公開展示 API 檢查管理員和員工桌面及 375px 模擬，另複測庫存分頁、通知與 AI。未動套件鎖檔、舊素材、資料或權限契約。待同版審查、驗證與自動更新，再核對展示站；真機及完整寫入交易未測。

## 2026-12-24 商城導覽與會員體驗

ShopLayout 手機導覽改為可展開搜尋與會員選單。會員頁統一寬度及入口、展示信件文案依頁面標記顯示、未啟用第三方登入隱藏綁定區。修正購物步驟、政策與客服跳轉、3D 小檔顯示，inboxDisplay 分開安全與訂單通知並在共用訪客畫面遮蔽裝置。npm test 115 項及 npm run build 通過，既有 simplebar 及大檔警告仍在。Windows Chrome 桌面及 375px 模擬以編譯檔搭展示標記及公開展示 API 驗證搜尋、3D、登入返回結帳、帳號、通知及客服。未改保護路徑。待自動更新後核對自建帳號，下一階段統一後台介面。

## 2026-12-24 前後台導覽與展示限制

router 新頁回頂端並保留瀏覽器返回位置。useDetailNavigation 支援窄版選商品、訂單後跳到詳情並回到原按鈕。AccessManagement 依伺服器帳號類型隱藏共用展示的存取寫入。營運狀態、角色與員工改用窄版卡片，限制庫存表單寬度並修正購物保障。無後端或資料契約變更。npm test 113 項與 npm run build 通過，仍有 simplebar 及大檔警告。Windows Chrome 桌面及 375px 模擬以本機編譯檔、測試展示標記和公開展示 API 驗證訪客從預購轉登入、結帳、收藏及管理員畫面，未送出交易。待同版審查及驗證，後續整理導覽、文案並在自動部署後複測。

## 2026-12-24 公用訪客帳號保護

CustomerAccount.vue 依伺服器回傳的 sharedDemo 顯示共用提示，隱藏聯絡資料、第三方綁定、帳號安全和隱私入口。router/index.ts 將公用訪客導回會員資料頁。自行註冊者保留原有功能，後端獨立執行身分及權限檢查。npm test 113 項通過，npm run build 通過，仍有 simplebar 與大檔案警告。未動套件鎖檔和舊資產。待配套 API 上線後以本機 Chrome 比較共用與自建會員、驗證登出和一般員工登入。

## 2026-12-24 展示站一鍵登入

顧客與員工登入頁共用 DemoLogin。後端 quickDemo 和展示站標記 v1 同時存在才顯示，顧客可選訪客或自行註冊，後台可選店長展示權限或一般員工。公用登入不讀取表單帳密，不要求保持登入。購物車或收藏有內容時，併入公用帳號前須確認。保留原有個人登入與 MFA。

公開站代理在主機內轉送固定測試身分給既有登入 API，使用原驗證、CSRF 和限流。代理模板與使用中的設定須同步備份，回復時一併還原。未改資料契約、套件鎖檔、舊資產或資料庫。npm test 113 項通過，npm run build 含型別檢查通過，既有 simplebar 與大型檔案警告仍在。待同版驗證和獨立審查後由自動發布接手，另以 Windows Chrome 桌面與手機模擬查驗三種身分及自建帳號入口。

## 2026-12-23 共用開發流程

調整開發規則、交接及短分支驗證。推送 codex/ 分支觸發 devflow-verify.yml，審查與同版 verify 通過後才能快轉主線。沿用資料契約與部署保護。提交前核對變更範圍與 git diff --check，未在此工作目錄另跑本機建置。測試結果以同版 GitHub Actions 紀錄為準，後續核對發布狀態。

## 2026-12-17：登出時停用本機推播裝置（第 E 項，`feat/push-logout-device`）

- **內容**：瀏覽器推播登錄成功後，以 `figura.pushDevice.<會員 ID>` 在 localStorage 記住伺服器回傳的裝置 ID（只存 ID，不存訂閱端點或金鑰）；登出時以 `POST /api/customer/auth/logout {"pushDeviceIds":[id]}` 一併停用，並嘗試解除瀏覽器的推播訂閱；移除裝置時同步忘記。
- **API**：需要 figura-api 第 E 項 PR（推播隱私）。舊版 API 會忽略這個 body，不影響登出。
- **測試**：`tests/push-device.test.ts` 3 項；`npm test` 106/106、build 通過。

## 2026-12-17：維護唯讀模式提示（第 B 項，`feat/maintenance-banner`）

- **內容**：API 回 503 `MAINTENANCE_READ_ONLY`（figura-api#44）時，顯示全站「系統維護中，請稍後」橫幅（最多 60 秒或較短的 Retry-After；成功寫入立即清除），不顯示一般錯誤提示。
- **停用送出**：橫幅顯示期間，寫入在前端直接拒絕、不送出（`MaintenanceError`／`CustomerApiError` 503），讀取不受影響。
- **不登出**：refresh 被維護拒絕時回 `'maintenance'`，請求與路由守衛都保留登入狀態。
- **不丟資料**：維護拒絕＝確定未寫入。以下流程保留使用者輸入：訪客購物車合併、結帳地址、購物車排隊中的數量、收件地址、發票設定、會員等級、生日、綁定帳號的選擇。其他流程沿用「凍結原 requestId 重試」。
- **檔案**：`src/utils/maintenance.ts`、`src/components/MaintenanceBanner.vue`、`api.ts`／`customer.ts`／`csrf.ts`／`ai.ts`、`router/index.ts`、上述各頁面；i18n m3556–m3563。
- **測試**：`tests/maintenance.test.ts`；`npm test` 109/109、build 通過、i18n audit 0／15。Codex 五輪，所有 P1／P2 已修，最後一輪只剩 1 個 P3，也已修。guestCart 無法在現有 node 測試環境載入（`@/` 別名），以 Codex 實測驗證。
- **注意**：密碼欄在綁定帳號操作後一律清除（安全設計），維護時需重新輸入。

## 2026-12-15：真實來源 IP（`fix/gateway-real-client-ip`）

- **依據**：伺服器端整理的實際代理路徑（tailscaled serve → 私人 Caddy → gateway → api）。
- **修改**：`gateway('shop')` 只信任 172.16.0.0/12 對端的 `X-Real-IP`，並對 `/api/`、`/__seo/`、`/sitemap.xml` 一律以 `$remote_addr` 覆寫；XFF／Forwarded 照舊清空。camp 不變。
- **受保護路徑**：`scripts/showcase-publish.py` 改變 recipe digest，**需要 contract switch**。部署順序與回退見 `docs/REAL_CLIENT_IP.md`。重點：Caddy 改完之後，才能設定 API 的 header。
- **測試**：
  - `scripts/test_gateway_client_ip.py` 16/16（使用鎖定的 nginx 映像）；
  - 和 API `fix/client-ip-cidr` 的本機端到端 15/15；
  - 從不可信任網路偽造標頭：無效。
- **和契約的差異**：可信任對端送來清單時，nginx 取最右邊一筆，而不是整串忽略。因此上一層代理必須覆寫 `X-Real-IP`。
## 2026-12-09：AI 功能可用狀態（`fix/ai-chat-availability`）

- **問題**：正式機只啟用 BGE-M3 智慧搜尋與以圖搜圖，`shop.ai.chat-model` 空白，文字生成維持關閉。但後台仍顯示「產生草稿」與「營運問答」表單，送出後才回 503。
- **修正**：`src/utils/ai.ts` 的 `aiCapabilities()` 依 `/admin/ai/status` 判斷五項功能是否可用，條件與 API 的 `AiPublicService`／`AiAdminService` 相同：
  - 主開關；
  - Embedding／Chat 模型是否空白（trim 後）；
  - 政策小幫手與以圖搜圖各自的開關。
- **後台畫面**：
  - 「本機 AI → 狀態」新增功能可用狀態表。
  - 營運問答與商品草稿在 Chat 未設定時隱藏表單，並顯示未啟用原因（含設定鍵名）。
  - 商品表單照常可用。
- **降級機制保留**：
  - 斷路器開路時表單仍顯示，並加上暫停提示。
  - 讀不到狀態或沒有 `ai.status.read` 權限時，照舊顯示表單，由 API 逐次把關。
  - 未確認的草稿重試（相同 requestId）不受影響。
  - 智慧搜尋、以圖搜圖的顧客頁未修改。
- **翻譯**：新增 16 段中英日文字。
- **Codex 審查**：P2（狀態讀取失敗後沿用舊的「未啟用」）已修正為回到由 API 把關；P3（空白判斷）改為與 Java `trim().isBlank()` 一致，NBSP／BOM 不算空白。
- **驗證**：
  - `npm.cmd run build` 通過；`npm.cmd test` 103/103（新增 8 項）；`scripts/i18n_audit.py` 模板 0、script 15（與基準相同）。
  - 本機 API（BGE-M3、Chat 空白、以圖搜圖開）實際操作三語畫面：兩個表單都隱藏並顯示原因，沒有送出任何 POST，也沒有 JS 錯誤；智慧搜尋照常回到關鍵字搜尋。
- **相依**：分支以 #41（`feat/v3-final-activation`）為基礎，因為三語字典在 #41。#41 合併後，PR 差異只剩本修正。不修改 `package-lock.json`、`src/assets/` 或打包 recipe，不需要 contract switch。

## 2026-12-08：V3 最終功能補齊（`feat/v3-final-activation`）

- **整體交接**：figura-api `docs/commerce-v3/COMMERCE_V3_FINAL_ACTIVATION_HANDOFF.md`。
- **翻譯**：合併 `feat/v3-i18n-ui`（下節）。新增 `scripts/i18n_audit.py`（模板中無法翻譯的中文必須為 0）與 `scripts/i18n_add.py`（同步新增四份字典）。
- **匯率**：參考價說明改在前端依目前語系組句，並顯示匯率來源（自動來源名稱或「人工設定」），不再直接顯示 API 的中文原文。
- **推播**：`public/push-sw.js` 改為顯示伺服器送來的安全標題、內文與 tag，點擊只開啟同源的 `/shop/` 路徑（其餘一律導向通知中心），並優先切換到已開啟的分頁。推播裝置頁依 `/push/config` 的 `delivery` 顯示「模擬」或「實際送達」的說明。
- **App Links 備援頁**：`/app/oidc/:provider/callback`。App 沒有接手這個連結時（未安裝或在電腦上），顯示說明並提供網站登入連結；不讀取 code，並把 code 從瀏覽器紀錄中移除。`/.well-known/assetlinks.json` 需要 App 簽章指紋，由伺服器端提供（見 API `OAUTH_PUSH_SETUP.md`）。
- **CI**：OSV-Scanner（PR 只在新增漏洞時失敗）、Dependabot（npm PR 需要 contract switch）。
- **依賴**：vue-i18n 11.4.22 在獨立分支 `chore/vue-i18n-11.4.22`，會修改 `package-lock.json`，需要 contract switch。
- **AI e2e**：新增英文、日文智慧搜尋；llama.cpp 後端 18/18。
- **驗證**：build（vue-tsc）通過、`npm test` 94/94、i18n audit 模板 0；在瀏覽器確認備援頁會清除 code。
- **業務 e2e**：`scripts/e2e/v3_business_e2e.mjs`（Codex 撰寫，Claude 實跑修正）。走完 16 個業務流程：優惠、會員、採購四眼審核、多倉調撥、盤點、匯入匯出、財務與模擬發票、評價、推薦、個資、風控、MFA、英日與幣別、3D、AI fallback、通知／推播／第三方登入顯示。
  - 執行方式：本機的 `work/e2e-business-run.sh`（被 Git 忽略；會重設 shop_admin MFA、確認 DB 名稱為 figura_shop_demo）。API 用 launch 設定 `figura-api-business-e2e`，在 V3 開關之外另需 `SHOP_FULFILLMENT_MOCK_ENABLED`、`SHOP_REFUNDS_MOCK_ENABLED`、`SHOP_IMPORTS_WORKER_ENABLED`、`SHOP_IMAGES_ENABLED`。不可與 API 整合測試同時執行。
  - 結果：**70 PASS／0 FAIL／1 SKIP**。SKIP 的是個資實際匿名化：伺服器固定 7 天冷靜期，已驗證提早執行會回 409。
  - 實跑時找到並修正的產品問題：關鍵字搜尋遇到標點後的 1 字片段（例如 `-0`、`.2`）會整個查不到（API `CatalogService`）；部署文件漏列 `shop.imports.worker-enabled`，只開匯入不開 worker 會讓匯入一直停在佇列。
  - 腳本本身的修正：label 包住的欄位改用 `field()`／`sel()` 尋找；Strict DTO 不送 `note`；CSV header 去引號；後台發票頁路徑為 `/admin/finance/invoices`；價格匯入只能改草稿商品；未處理的 `waitForResponse` 不再讓程式崩潰而略過清理。
- **Codex 唯讀審查後修正（業務 e2e 與推播頁）**：
  - e2e 不再連線既有前端：腳本自行以本 repo `vite.config.ts` 在隨機 loopback port 啟動 Vite，並以環境變數強制 `/api` 代理到 `http://127.0.0.1:19092/figura`（Vite loadEnv 中環境變數優先於所有 `.env*`），確認經代理可連到本機 API 後才開始；`SHOP_FRONTEND_URL` 一律拒絕。結束（含失敗）時關閉該 Vite。Codex 最終複核 P1 修正後本機業務 e2e 70 通過／0 失敗／1 略過；2026-12-09 以 `de67d75` 重跑：正常完成 70／0／1、107 秒 exit 0；中途致命錯誤 exit 1；API 未啟動 exit 1；三種情況結束後都沒有殘留 Vite 程序。
  - **Web Push 已知問題（正式啟用阻擋條件）**：登出只呼叫 `/auth/logout`，不刪除推播裝置也不取消瀏覽器訂閱；共用瀏覽器登出後仍會收到舊帳號通知。見 figura-api `COMMERCE_V3_FINAL_ACTIVATION_HANDOFF.md` 第 15 節。
  - 下載等待不再留下未處理的 rejection（可能讓程式中止並略過清理）。
  - 失敗截圖遮住 MFA QR code（`img.qr`，會員安全頁的 QR 也加上 class）。
  - 清理會把付款後未出貨、未退款的合成訂單做模擬退款；做不到時以 SKIP 列出訂單編號，不再當成清理成功。
  - 匯出斷言改用 RFC 4180 解析，精確核對該 SKU 那一列的價格。
  - 推播裝置頁：伺服器為 REAL 時，不再固定顯示「只有模擬」（新增 m3539）。
  - 重跑業務 e2e：**70 PASS／0 FAIL／1 SKIP**；build、`npm test` 95/95、i18n 模板 audit 0。
- **英日手機目視（375px，本機）**：首頁、商品列表的英日版面沒有水平溢出。另修正瀏覽器分頁標題：英日文頁面原本顯示伺服器的中文標題，現在由 `src/seo/tabTitle.ts` 依 UI 字典翻譯固定片段（新增 m3537–m3538）；商品名稱屬於內容，不經 UI 字典；og:title 與 SEO 不變。測試 `tests/seo-title.test.ts`。
- **未完成**：本機隔離資料庫沒有上架中的展示商品，商品詳情頁與結帳頁的英日目視只由業務 e2e 的英日步驟涵蓋，未逐頁人工檢查。

## 2026-12-08：Web 全介面英日翻譯完成（本機，不 push）

- 完成員工後台商品／庫存／採購、訂單／配送／退貨、預購、報表／財務、會員／行銷、客服／通知、權限／安全與共用版型的介面文字、提示、選項、狀態標籤及可及屬性翻譯。修正稽核內嵌狀態、報表退款原因等遺漏，具變數句子與跨連結句子可依英日語序重排。
- 相對任務起點 cf761d7 共處理 162 檔：160 個 src 檔案（含 116 個 Vue 元件）、1 個新增測試與 HANDOFF；其中包括前次中斷留下的正確修改。
- 共新增 2591 則訊息（m0939–m3529），字典總數 3526；messageKeys／zh-Hant／en／ja 的 ID 集合與具名參數完全相同。原先 935 個訊息的來源、ID 與三語內容均保持不變，預設繁中不變。
- 最終驗證：python scripts/i18n_audit.py exit 0；模板 1747 段／102 檔 → 0／0；script 未登錄字串 901 段／120 檔 → 15／13。npm.cmd run build 通過（vue-tsc＋Vite）；npm.cmd test 94/94；git diff --check 通過。測試增加字典一致性、實際三語切換、具名文字／插槽安全與 AST 全模板漏翻檢查，原測試意圖未修改。
- 15 段 script audit 殘留逐項分類：API 錯誤比對／AI 內容識別字串（7）、API 生效時間占位符（1）、內部分組鍵「未定」（1）、API 優惠碼的括號組合（1）、會送入 API 的公開尾款說明預填（1）、圖片 alt 去重識別字串（1）、audit 正規表示式未解碼換行跳脫而誤報的完整 tr 訊息（3）。沒有以移除掃描或抑制規則方式讓 audit 通過。
- 刻意不翻譯：API 原值／商品／政策／使用者與模型產生內容、伺服器錯誤原文、測試固定值、匯入匯出的 CSV／Excel header，以及 Figura／SKU／UUID／TWD／MOCK／MFA／TOTP 等專有名詞。維持資料契約與原文，避免語系改變 API 請求或匯入格式。API 自帶譯文仍依既有機制呈現。
- 保護範圍：src/assets/、package.json、package-lock.json 無變更；未連接 DB、未操作其他工作目錄、未新增套件。分為翻譯核心、顧客商店、員工後台三個本機 commit，皆附 Codex Co-Authored-By；依使用者指示不 push／PR／merge。
- 未完成／限制：沒有已知未完成的介面翻譯項目；本輪未跑瀏覽器或真 API E2E／人工英日文逐頁目視驗收，不宣稱部署或實際收款／物流。build 仍有原本 simplebar 非 module 與大 bundle 警告。後續可在隔離本機 API 補英日文桌面／手機逐頁驗收。


## 2026-12-08：顧客商店介面翻譯保存點

- 完成 /shop 商品／預購、購物車／結帳、付款、收藏、會員、通知、客服、隱私與安全等頁面的原始介面文字與靜態屬性翻譯。具變數的句子使用單一具名訊息，夾有連結／強調的句子使用 TranslatedText 具名插槽。
- 補正 AI fallback 於顯示點翻譯、完整收藏可及名稱、價格起價語序；API 商品／政策／使用者內容與錯誤回覆原文不翻譯，避免 tr(error) 意外把伺服器內容當訊息 key。
- 字典追加完整句子後共 3526 則（相對任務起點新增 2591 則，m0939–m3529）；原有 key 不改號，三個語系與來源 key 集合／參數一致。
- 驗證：npm.cmd run build（含 vue-tsc）通過；npm.cmd test 94/94；python scripts/i18n_audit.py exit 0（模板 0，script 15）。新增 AST 回歸檢查所有 Vue 模板，包含字典已存在但忘記 tr 的原始文字。
- 下一步：保存員工後台與共用版型區域，核對受保護路徑及最終乾淨 status。不 push，不開 PR。


## 2026-12-08：Web 介面英日翻譯核心（feat/v3-i18n-ui，本機續作）

- 保留中斷執行留下的修改；只操作本 worktree，依本次指示不 push、不開 PR、不 merge。
- 已核對 GitHub main 為 aeeeb9915402bf688ec4414c45cc51baf8ffea29，與 origin/main 一致；已透過連線 GitHub 工具讀取遠端 HANDOFF。CLI fetch 因共用 Git 中繼資料權限受阻，未同步或重置工作分支。
- 第一個保存點：補齊 en／ja／zh-Hant／messageKeys、純文字翻譯橋接、具名插槽元件及 API fallback／UI helper 翻譯。來源常數留到顯示點翻譯；API 原內容、CSV 契約與表單資料保留。
- 起始 audit（前次保存在忽略路徑的 before.json）：模板 1747 段／102 檔；script 901 段／120 檔。續作初始：模板 0、script 15；目前模板 0、script 15，audit exit 0。
- 目前字典共 3518 則（新增 2583 則，m0939–m3521），四檔 ID 與具名參數完全一致。新增回歸測試涵蓋實際 vue-i18n 切換、插槽位置、安全文字參數及 CSV header 保留。
- 驗證：npm.cmd run build（vue-tsc＋Vite）通過；npm.cmd test 93/93；額外 AST 檢查模板原始中文 0、缺少字典的 tr 字面值 0。Windows 以已安裝的 uv Python 3.15 完整路徑執行 scripts/i18n_audit.py；python 不在 PATH。
- 尚未完成此保存點：顧客／員工元件修改仍在工作樹，接續按區域保存，最後重跑完整檢查並記錄結果。未執行瀏覽器／真 API E2E，不宣稱已部署。
- 既有 build 警告：index.html 的 simplebar 非 module script、部分 bundle 大於 500 kB；未改 src/assets/、package.json、package-lock.json。




## 2026-12-02：商品列表搜尋競態修正（`feat/v3-integration`）

- **修正**：`ProductList.vue` 在一般搜尋尚未完成時勾選「智慧搜尋」，被取消的舊請求會顯示「商品暫時無法載入」蓋掉正確結果（`publicGet` 讀取 body 時取消會變成一般 Error）。改為以 `signal.aborted` 判斷，facets／allFacets 也只在請求未被取代時寫入。由真模型 AI 瀏覽器測試發現。
- **測試**：`npm run build` 通過、`npm test` 90/90；AI 瀏覽器測試（bge-m3＋qwen3:8b 不思考）最後 4 輪 16/16；V3 主流程瀏覽器測試 84/84。Codex 審查指出的 facets 回寫缺口已一併修正。

## 2026-12-02：本機真模型 AI 瀏覽器驗收（`feat/v3-integration`）

- **新增** `scripts/e2e/v3_ai_e2e.mjs`：以 Playwright 實測 AI 狀態頁、背景索引、智慧搜尋、政策小幫手、以圖搜圖、商品 AI 草稿、營運問答；僅 loopback，模型與 API 狀態需為 loopback，失敗時非零結束，合成商品於 finally 逐件下架。
- **結果（qwen3-embedding:0.6b＋qwen3:14b）**：13/14 功能步驟通過；營運問答在最後一輪因模型呼叫超過 API 25 秒上限回 503（前兩輪通過）。模型比較與延遲見 API repo `COMMERCE_V3_AI_DEPLOYMENT.md`。
- 本機執行器 `work/e2e-ai-run.sh`（忽略檔）會在隔離 DB 暫時發布一份合成政策，結束後還原。
- Codex 唯讀審查的 3 項 P2、1 項 P3 已修正（敏感畫面不截圖、登入失敗中止、清理移到 finally、loopback 檢查、營運問答核對日期區間）。

## 2026-12-02：V3 整合驗收（`feat/v3-integration`，基於 `feat/v3-ux`）

- **直接購買／直接預購改走統一結帳**：`/shop/checkout?product=&sku=&qty=` 與 `?batch=&qty=` 使用伺服器報價（運費、優惠碼、會員券、點數、購物金），改數量會重新報價；購物車不受影響。`/shop/preorders/:id/checkout` 導向結帳頁，`PreorderCheckout.vue` 移除。舊頁面留下的未確認直接下單仍用原 API 原內容重試；伺服器回 410（舊端點已停用且無此操作）視為明確未建立。
- **商品頁文案**：改為「直接購買與購物車結帳相同…」（GPT e2e 發現原文案與新規則矛盾）。
- **e2e**：`scripts/e2e/v3_browser_e2e.mjs`（Playwright 由 `PLAYWRIGHT_MODULE_PATH` 載入，不改 package-lock）。員工 MFA 綁定＋40 個後台頁、顧客註冊／結帳／直接購買／直接預購／模擬付款／隱私匯出／顧客 MFA、英日語系、375px。瀏覽器層封鎖非 loopback、遮罩秘密、失敗非零 exit、結束時下架合成商品。結果 84/84。
- **測試**：`npm test` 90 通過；`npm run build` 通過。
- **受保護路徑**：`package-lock.json`（V3 期間的 npm 變更，整合 PR 一起受控切換）；`src/assets/` 未修改。

## 2026-12-02：Phase 11 Web 安全、個資與風險（`feat/v3-security`，基於 `feat/v3-i18n`）

- **完成**：
  - `/shop/account/security`：MFA 啟用（QR code 由既有純前端 `qrSvg` 產生，金鑰與備用碼只在元件記憶體）、停用、重新產生備用碼；登入中的裝置與撤銷；最近安全紀錄。
  - 登入第二步：密碼登入與第三方登入回 `mfaRequired` 時改顯示驗證碼輸入；challenge 過期回到第一步。
  - `/shop/account/privacy`：行銷同意與紀錄、個資匯出與下載（不落地儲存）、刪除申請與取消；API 回 404（功能關閉）時整段隱藏。
  - 後台 `/admin/privacy`（privacy.read／privacy.review）、`/admin/risk`（risk.read／write／write.update／read.events／review），側欄新增「安全與個資」群組。
  - 141 個新 UI 字串加入繁中／英文／日文。
  - P11 先對 lockfile 做 `npm audit fix`（非 breaking）：正式相依 0 筆漏洞；開發工具剩 vue-tsc 經 minimatch 的 3 筆 moderate，需主版本升級，暫緩。
- **實作者**：Claude（Codex 額度用完）。
- **測試／build**：`npm test` 89 通過（新增 tests/accountSecurity.test.ts 5 項）、`npm run build` 通過。
- **未驗證**：未在瀏覽器實際操作；未以真實 authenticator App 驗證；**package-lock.json 有變更（audit fix）**，合併前需受控切換。

## 2026-12-02：P10 Web review #1／#4／#5 修正（`feat/v3-i18n`，未提交）

- `ProductDetail.vue`：同商品切語系保留仍可購買的 SKU ID；換商品、SKU 移除或不可購買才重選，不依翻譯標籤判斷。
- `CustomerCheckout.vue`＋新 `utils/shopProduct.ts`：初次／明確重讀與語系更新共用請求序號及語系核對；載入中變更語系會續讀最新顯示內容，保留第一次成功讀取的 TWD 報價。顯示更新只替換 title／翻譯標記，不變更 SKU、數量或原未確認命令；過期回應／錯誤不覆蓋新請求，翻譯讀取失敗保留報價並提示。
- `utils/i18n.ts`：有效數字、十進位指數與縮放全用 BigInt，支援 `3.2e1`／`1E-2`，仍拒絕零、負值與非法格式。`tests/i18n.test.ts`＋新 `tests/shopProduct.test.ts` 增加 10 項回歸測試（SKU、延遲／連續切語系、請求競態、報價保留、精度／HALF_UP／非法指數）。
- 驗證：`npm.cmd test`（等同 npm test）84 項全通過，0 failure／skip；`npm.cmd run build`（vue-tsc＋Vite）成功；`git diff --check` 通過。既有 simplebar、userInfo 混合匯入及大 chunk 警告保留。未啟動 API／DB、未做瀏覽器驗收；下一步在隔離環境確認 SKU 與結帳切語系畫面。
- 起始 HEAD `4d44edf`、工作樹乾淨；fetch 因 `.git/FETCH_HEAD` 寫入限制失敗，已用 GitHub 連接器讀遠端 main HANDOFF 並 compare 確認 main／本機 origin/main 同為 `9dfd1bf`。依指示未 commit／push／開 PR／部署。本輪未改 package／lock 或 `src/assets/`；分支既有 lock 差異的 contract switch 限制仍依下節辦理。

## 2026-12-02：Commerce V3 P10 Web — i18n＋外幣參考價 done（`feat/v3-i18n`，未 commit／push）

- **恢復與範圍**：保留中斷前的工作樹，HEAD 仍為 `4cc1730d247050c0b74ee7f66de1fbb0c01baee6`（已安裝 vue-i18n 11.4.20）；本輪沒有再加套件。Git fetch 因 `.git/FETCH_HEAD` 寫入權限被拒，改以已連線 GitHub 讀取 main HANDOFF／commit，確認實際遠端 main 與本機 `origin/main` 同為 `9dfd1bf8356069f3cf2308b673de1c038811e10a`，遠端 HANDOFF blob `d202fda91e124045a67a35aa64d0ea8abe94dc64`。依作者要求維持目前分支，不 commit、push、開 PR、merge 或部署。API 僅唯讀參考，未改檔、未啟動或連線資料庫。
- **語系與 SEO**：`src/i18n/` 放 zh-Hant／en／ja 純 TS 訊息物件（775 組），Composition API `legacy:false`，缺 key 退回 zh-Hant，production 關閉 missing／fallback warnings。商店明確 `lang=en|ja` 優先，其他明確無效值回繁中；沒有 query 時取 localStorage 偏好，再預設繁中。偏好存取都有 try/catch。頁首／後台頂列可切換，商店以 router.replace 更新 lang；守衛保留站內語系及其他 query／hash，切回繁中不會被舊 lang 帶回。偏好導入商店時也補明確 lang，html lang 同步。SPA head 沿用 API canonical／robots／alternates，換頁清除初始 SSI 與上一頁的 hreflang 連結。
- **CSP 決策**：已核對安裝版 vue-i18n 11.4.20／@intlify 原始碼：目前完整 compiler 使用 JIT AST 路徑，未找到 eval／new Function 呼叫；本實作仍選 runtime-only alias＋drop compiler flag，TS 純文字訊息以 `prepareMessages` 轉為只做 named interpolation 的閉包，不在執行期編譯訊息，不需 unsafe-eval，不用 v-html。實際 runtime-only 模組已在 Node `--disallow-code-generation-from-strings` 下驗證 EN／JA／繁中 fallback／插值；production Rollup 圖只留下 message-compiler 的錯誤常數／createCompileError（380 bytes），沒有編譯器 exports。文字中的 @、引號、HTML 字樣維持文字，由 Vue interpolation escape。
- **已翻譯 UI**：商店共用 header／分類導覽／footer／手機導覽；`ProductList` 搜尋、篩選、排序、分頁、空結果；`ProductCard`；`ProductDetail` 規格標籤／預購操作／推薦理由，圖庫、缺圖、收藏、商品提醒、顧客評價區，以及 P8 3D／AR 操作標籤；`CustomerCart` 訪客／會員流程與摘要；`CustomerCheckout` 步驟、主要按鈕、配送、優惠與付款說明、摘要；`CustomerLogin`／`CustomerRegister`／SocialLogin／PasswordField；`CustomerAccount` 資料／選單及共用 AddressForm。後台 Sidebar 群組／已知路由選單、Header、商品／主檔主要欄位與按鈕、新譯文／匯率面板，以及營運、財務、庫存、採購、通知、訂單、預購、存取治理等頁已有的共通新增／編輯／儲存／取消／重新載入／分頁按鈕；並非所有後台業務內容都已翻譯。
- **內容 locale**：公開商品列表／搜尋／詳情／facets、行事曆 JSON／公開 ICS、推薦／首頁區塊及本人最近瀏覽，在非 zh-Hant 時送 locale。換語系重新讀取並防舊回應覆蓋；舊名稱篩選連結可跨語系解析主檔 ID，再將網址轉成穩定 ID。`TranslationNotice` 只核對正在顯示的非空欄位及 translatedFields；商品、facet、推薦、行事曆等缺譯顯示對應語系的退回提示。政策／指南在 en／ja 顯示「本頁僅提供繁體中文版本，以中文為準」。API 的 3D／AR notices、匯率 notice、顧客評價內容與交易快照維持原文，不套 UI 字典。直接購買切語系只更新顯示內容，不改價格／數量／未確認命令。
- **參考價**：`referenceCurrency.ts` 每個 SPA session 只讀一次公開匯率（含失敗）；空 rates 整個隱藏選單，只列 TWD 與 API 已提供的 USD／JPY。`referencePrice` 將金額／rate 字串轉 scaled BigInt，整數除法 HALF_UP，USD 兩位、JPY 零位，再以 Intl／BigInt 分組；大額須用 decimal string，拒絕不安全 number。API JSON rate token 在 JSON.parse 前保留為字串，避免 binary float 先損失精度。卡片／詳情／購物車與結帳摘要在 TWD 外加次要參考行，各顯示處帶 API 固定 notice（代入生效時間）。寫入購物／結帳請求仍只使用既有 TWD 欄位。
- **譯文管理**：商品 editor 與 MastersAdmin 共用 TranslationPanel，EN／JA tabs、UTF-16 計數、expectedVersion；空欄位表示退回來源。讀寫依 grant 分開控制，送出前核對目前員工。原 UUID／body 凍結於記憶體 store，網路／5xx／408／無法判讀 ACK 保留同一操作，切換商品／主檔再返回仍可重試；409 清除已拒絕命令並 GET 最新版，提示核對後明確編輯。ACK 後只讀，不重送寫入。重整會清除記憶體，應先讀目前譯文核對。
- **權限文件差異**：API §10 文字簡述 i18n.read／i18n.write，但實際本機 V44 與 CatalogTranslationService 另外使用 `i18n.read.masters`／`i18n.write.masters`（角色 1／2 讀取 grant 均已種入）。主檔面板依實際碼控制；商品仍用 i18n.read／write。後續由 API 維護者對齊文件，本輪沒有改 API 或 migration。
- **匯率管理**：透過既有 `components.set('fx.read', …)` 動態註冊 `/admin/exchange-rates` 及 Sidebar；fx.read 可讀 current／歷史分頁／scheduled，fx.write 可新增 currency／twdPerUnit／台北 effectiveAt／note。409 LARGE_CHANGE_CONFIRM_REQUIRED 時讀最新歷史（必要時跨分頁，包含尚未生效列），顯示舊值／生效時間與新值確認；confirmLargeChange 改變 body／fingerprint，因此確認送出必須新 requestId，程式已註解。其他未知結果保留原 UUID／body，ACK 後 GET，換頁期間完成也通知新掛載頁面重讀。
- **重要新增檔**：`src/i18n/index.ts`、`messages.ts`、`zh-Hant.ts`、`en.ts`、`ja.ts`、`adminMenus.ts`；`src/utils/i18n.ts`、`src/api/i18n.ts`、`src/stores/i18nCommands.ts`／`referenceCurrency.ts`；`src/components/LanguageSwitcher.vue`／`CurrencySelector.vue`／`ReferencePrice.vue`／`TranslationNotice.vue`；`src/views/catalog/TranslationPanel.vue`、`src/views/ops/ExchangeRatesAdmin.vue`、`tests/i18n.test.ts`。主要既有變更為上列 shop／admin UI、`src/api/catalog.ts`／`reviews.ts`、`src/router/index.ts`、`src/seo/head.ts`、`src/main.ts`、`vite.config.ts` 及本交接。
- **驗證**：`npm.cmd test`（等同 npm test；PowerShell 禁止 npm.ps1）74 通過、0 failure／skip，其中 `tests/i18n.test.ts` 8 項涵蓋 HALF_UP 半邊界／大額／JPY／精確 rate JSON、語系優先、lang 保留及切回繁中、缺譯提示、UTF-16、訊息插值。`npm.cmd run build`（vue-tsc＋production Vite）exit 0。三份 775 訊息的 keys／named placeholders 與 872 處 literal tr 呼叫一致性檢查通過；git diff --check 通過。原始 logs 在忽略的 `work/p10-verification/`。既有 simplebar script、userInfo 動靜態匯入與大 chunk 警告仍在。
- **尚未翻譯／維持繁中**：ShopHome／HeroCarousel／HomeSections 的首頁編輯文案、ReleaseCalendar 的其他介面文案；Preorders／PreorderCheckout 與預購付款頁；OrderCenter／CustomerOrders／CustomerPreorders、退貨／付款／出貨／倉庫詳情；CustomerMember 等級點數、優惠活動／券、收藏清單、通知／推播、發票、客服／政策小幫手、以圖搜圖；CustomerAddresses 的列表（共用表單已翻譯）、CustomerReviews 的獨立管理頁（商品內評價已翻譯）、LinkedAccounts／OIDC callback、忘記／重設密碼與驗證信頁；政策／指南正文；後台大部分業務詳情、表格內容、專用動作及伺服器錯誤／通知原文。少數含動態編號的購物車合併診斷文字仍為繁中。未列為已翻譯的原文透過既有中文畫面或 zh-Hant fallback 保留，沒有宣稱全站完成翻譯。
- **待驗收／部署限制**：本輪 **not browser-verified**，未做真登入、譯文 409／未知 ACK、排程匯率／大幅變更確認的瀏覽器或 API 端到端驗證，也未做 CSP response header 的瀏覽器驗證。下一步在隔離環境驗證語系來回、query／SEO、內容缺譯、空匯率隱藏、參考價、兩種管理面板及權限／重試。`src/assets/` 相對 HEAD／origin/main 均無變更；本輪相對 HEAD 未改 package／lock，但 **package-lock.json 已由 4cc1730 的 vue-i18n 安裝改變**（也承接 P8 套件），相對 origin/main 是 CD 受保護差異，未來 merge 前仍須作者伺服器受控 contract switch。程式保留在未提交工作樹，沒有正式部署／真收款／轉帳。

## 2026-12-01：Commerce V3 P8 Web — 3D／AR（`feat/v3-3d`，本輪未 commit／push）

- **起點與遠端**：恢復時工作樹乾淨，HEAD `2af3ffd` 已加入 `@google/model-viewer@4.4.0`／`three@0.183.2`；本輪沒有再加套件。Git fetch 因 `.git/FETCH_HEAD` 寫入權限被拒，改用已連線 GitHub 工具讀取 main HANDOFF 並 compare commits，確認遠端 main 與本機 `origin/main` 同為 `9dfd1bf8356069f3cf2308b673de1c038811e10a`，HANDOFF blob 同為 `d202fda91e124045a67a35aa64d0ea8abe94dc64`。依作者要求保留現有功能分支，未切 main、commit、push、開 PR 或 merge。
- **顧客商品頁**：`ProductDetail.vue` 接入 `ProductModelViewer.vue`；沒有模型時沿用圖庫，有模型仍以圖片為預設。先顯示「約 X MB」，只有點「3D 檢視」才 dynamic import model-viewer 並載入 GLB；支援相機控制、垂直觸控捲動。WebGL2 不支援、import 或模型 error 時退回圖片並顯示「此裝置無法顯示 3D 模型」。API notices 原文以純文字持續顯示，含 AI 標示、署名與授權；授權只允許無帳密的絕對 HTTP(S) 連結，使用 `noopener noreferrer nofollow`。
- **AR 決策**：僅 `arEnabled` 才考慮 AR，使用 `webxr scene-viewer quick-look`、固定比例，依 `canActivateAR` 隱藏／顯示「以 AR 檢視（實際尺寸）」，保留「AR 依裝置支援而定，尺寸僅供參考」。安裝版 model-viewer 在沒有 `ios-src` 時會自行生成 USDZ；依本輪「不生成 USDZ」要求，iPhone／iPad（含桌面 UA iPad）停用 AR，仍可查看 GLB 3D。API 沒有 USDZ，未提供 Quick Look 或實際尺寸保證。
- **員工模型面板**：新增 `ProductModelPanel.vue`，置於商品編輯器內，需 `models.read`；列所有版本／墓碑、大小與複雜度、來源、AI、比例／AR、授權／署名、權利確認者 ID／時間與備註。上傳先檢查副檔名、15 MiB 上限及前四 bytes `glTF`，multipart 僅 `file`＋`meta` application/json Blob。DRAFT 可 PATCH（含「我確認本店有權公開此模型」）、比例與 AR；啟用／退役／刪除有確認框與 expectedVersion，權限同時核對基礎 grant 與 V43 verb 專屬 grant，權利確認需 `models.activate`。不提供不存在的 DRAFT 預覽，提示「啟用後可於商品頁預覽」。
- **重試與切換**：`modelCommands.ts` 使用 `utils/models.ts` 的記憶體 command store，保留原 File、凍結的 metadata／body、actor、target、UUID／expectedVersion。`useFinanceAction` 處理員工身分核對、ACK 後只讀與 409 重讀並要求明確核對；新增可傳入錯誤原因的 unknownMessage，模型面板保留伺服器原因原文。請求或檔頭讀取期間同步鎖住新增／切換商品、商品表單、圖庫與 AI 操作；未知結果可切換後返回，以同一操作重試。未寫 browser storage，重整後須先核對列表；讀取失敗不自動重送已確認寫入。
- **重要檔案**：`src/api/models.ts`、`src/api/catalog.ts`、`src/utils/models.ts`、`src/stores/modelCommands.ts`、`src/views/catalog/ProductModelPanel.vue`／`ProductAdmin.vue`、`src/views/shop/ProductModelViewer.vue`／`ProductDetail.vue`、`src/views/ops/useFinanceAction.ts`、`vite.config.ts`（註冊 custom element）、`tests/models.test.ts`。
- **測試／build**：`npm.cmd test`（與 npm test 相同 script；PowerShell 禁止 npm.ps1，使用 npm.cmd）66 通過、0 failure／skip，含新增 8 項純工具測試：GLB 邊界／magic、MB、連結安全、metadata、PATCH／AR、未知結果 UUID、跨商品 File／meta 保存、狀態命令版本保存。`npm.cmd run build -- --manifest`（含 vue-tsc）成功。用 production manifest 核對：任何 chunk 都沒有 model-viewer 的 static import；main／ShopLayout／ProductDetail 的 static dependency closure 均不含它，HTML 無其 preload，僅 ProductDetail 動態引用。
- **lazy chunk 大小**：`assets/model-viewer-D8zfTLeX.js` **1,074,221 bytes（1,074.22 kB），gzip 300,583 bytes（300.58 kB）**，含 three，沒有額外 static／dynamic chunk 依賴。商品詳情 chunk 約 35.07 kB（gzip 13.23 kB）。Vite 仍提示大 chunk、既有 simplebar script 與 userInfo 動靜態混用警告；build exit 0。忽略的 `work/p8-verification/` 保存本輪 tests／build log 與 lazy-chunks.json。
- **部署契約**：本輪未改 `src/assets/`，也未再改 package／lock；但相對 origin/main 的 `package-lock.json` 已因既有 `2af3ffd` **增加 119 行**。**此分支需要作者先在伺服器端完成 controlled contract switch，之後才能依 PR／verify CI 流程 merge**；本輪沒有部署。
- **尚未驗證／下一步**：沒有啟動 API、DB 或瀏覽器，未做真模型渲染、員工 UI／HTTP 串接、WebGL 故障、Android AR、iOS 3D、實機尺寸／效能或授權證據人工驗收。API repo 僅唯讀參照 `feat/v3-3d` §9、workflow、DTO、controller、service、V43；沒有修改後端或資料。下一步以隔離環境核對後台各權限、重試／409、公開標示與真機 AR，並由作者處理受控切換。

## 2026-12-01：Phase 7 Web review P2 #2／#4 修正（`feat/v3-ai`，未提交）

- #2：`src/stores/aiDraftCommands.ts` 在模組記憶體依 productId 保存未確認的 immutable requestId／完整 body／原員工 ID；新增商品使用獨立的未儲存 slot，不寫 localStorage／sessionStorage。`AiDraftPanel.vue` 重新掛載時還原原命令、事實輸入與重試提示，重試沿用原 UUID／body；沿用 `useFinanceAction` 的員工核對、未知結果保留、ACK／明確拒絕後清除及 ACK 後只讀重載。頁面重整仍會清除記憶體，介面提示先核對歷史紀錄。
- `ProductAdmin.vue` 同步接收 AI busy，請求進行中停用商品切換／新增、儲存與封存等父頁操作，切換／新增另有函式入口檢查。未知結果結束等待後可切換商品，返回原商品仍提供原操作重試；未改共用 `useFinanceAction`。
- #4：`src/utils/ai.ts` 的 copy 檢查改用結果字串 `.length`，對齊唯讀核對的 API `CatalogPayloads.java` `@Size`：名稱 120、說明 8000、規格備註 2000 UTF-16 units。追加時包含原值、換行與新值；超限提示且不修改表單，包含原本沒有 specs 的情況。AI 問題／事實輸入仍沿用原 code point 限制。
- `tests/ai.test.ts` 新增 3 項：各目標欄位 UTF-16／emoji／合併邊界、跨商品返回保留原命令且不可覆蓋、未儲存 slot 隔離與只清除匹配 UUID。修正原本允許 120 個 emoji 套用名稱的測試。
- 驗證：`npm.cmd test`（等同 `npm test`）**58 項通過、0 失敗／略過**；`npm.cmd run build`（vue-tsc＋Vite）成功；`git diff --check` 通過。既有 simplebar 非 module、userInfo 混合匯入與 chunk 大小警告保留。未啟動 API／DB，未做瀏覽器或真 API 故障注入驗收。
- 起始 `184464a`、工作樹乾淨。fetch 因 `.git/FETCH_HEAD` 寫入限制失敗，改以 GitHub 連接器讀取遠端 main HANDOFF 與 commit，核對 main `9dfd1bf8356069f3cf2308b673de1c038811e10a` 與本機 origin/main 相同，保留作者指定功能分支。
- 依本輪指示 **未 commit／push／開 PR／部署**；無新套件，未改 `package.json`、`package-lock.json`、`src/assets/` 或後端。下一步由作者 review，於隔離環境驗收「A 未知結果→B→A→同 UUID/body 重試」、等待期間不可換商品／新增，以及超長套用後表單不變；其餘 Phase 7 待驗延續下節。

## 2026-12-01：Commerce V3 Phase 7 Web 本機 AI（`feat/v3-ai`，未提交）

- 依配對 API `feat/v3-ai` 的契約 §8、AiController、AiPublicService／AiAdminService record、V42 權限與部署文件實作；後端僅唯讀。起始 WEB `0350e00`、工作樹乾淨，保留作者指定分支。依指示 **未 commit／push／開 PR／部署**。
- `src/api/ai.ts`：語意搜尋、圖片比對、政策問答，以及員工狀態／草稿分頁／營運問答型別與端點。公開請求獨立 fetch，不進員工攔截器；訪客 POST 帶既有 CSRF token，僅精確 CSRF_INVALID 更新 token 後重送。員工沿用 axios Cookie／CSRF／session；`src/api/api.ts` 對 AI 端點略過全域錯誤 toast，由各面板處理關閉與失敗。
- `ProductList.vue`：預設不勾選「智慧搜尋（實驗）」，有效 1–200 字、無 facet 篩選且相關度排序才查語意端點；其餘保持原搜尋路徑。沿用 ProductCard、最多 24 件、無虛構總筆數或語意分頁；UNAVAILABLE／NOT_INDEXED／RATE_LIMITED 顯示契約的關鍵字退回註記，DISABLED 隱藏本 tab session 的開關並回正常搜尋，取消勾選亦回原搜尋。`aiAvailability.ts` 的 sessionStorage **只存兩個功能停用旗標**，不存問題、圖片或 AI 文字。
- `ImageSearch.vue`／`/shop/image-search`：商品列表入口、PNG／JPEG 與 5 MiB 邊界檢查、multipart file POST、既有商品卡與「依外觀相似度比對，不代表同款或正版」。404 顯示尚未開放並隱藏後續列表入口，429 提示稍後重試。原生 file input 即時清空，File 僅在請求期間持有，結束清除引用；不建立 object URL／預覽、不寫儲存，換頁中止請求。
- `PolicyAssistant.vue` 加到 CustomerSupport／ShopPolicies：2–500 Unicode 字元問題、純文字回答、slug 白名單的本地政策連結、版本與 excerpt、原文為準 disclaimer；拒答／不可用回「找不到相關政策內容」與政策／客服連結，429 局部提示。只有一次問答狀態，換頁（含 query／slug）清除並中止舊請求，不保存對話。
- `AiAdmin.vue`／Sidebar／動態 components 註冊：`ai.status.read` 的 `/admin/ai` 顯示四旗標及各自預設 off、模型、loopback 布林、斷路器與三種索引覆蓋數，引用 API COMMERCE_V3_AI_DEPLOYMENT.md 的本機／自架與受控切換說明，不顯示連線位址或秘密。`ai.ops.ask` 才有問答分頁；只具 ask 的角色亦可進入同一路徑，且不查 status。顯示工具／params／原始 data JSON、摘要與「AI 摘要，數字以 data 為準」；tool:null 顯示無可用報表，403 顯示沒有該報表權限。
- `AiDraftPanel.vue` 嵌入 ProductAdmin：create 權限才有事實輸入與產生（1–4000 字），read 權限才讀取此商品歷史草稿（20 筆分頁）。顯示模型／員工／時間、所有輸出、missingFacts 核對清單與「AI 草稿，請逐項確認」。每個欄位按鈕只複製到表單，**不呼叫商品儲存／發布**，既有 expectedVersion 儲存不變。現有商品表單沒有副標題、自由規格／標籤欄位，故副標題明示加入說明，規格與標籤明示加入規格備註，不猜 enum／價格／日期；超長拒絕套用，不截斷。AI 錯誤不鎖住原商品表單。
- 草稿及營運問答沿用 `useFinanceAction` 的原 UUID／immutable body／員工核對／未知結果原操作重試／409 重讀／ACK 後僅重讀；新增可選的錯誤判定與局部訊息 hooks，其他頁預設行為不變。503 顯示「AI 服務暫時無法使用」，保守保留 UUID 與原 body，不因 5xx 換 UUID。全部 AI 輸出只用 Vue interpolation，不使用 v-html。
- `src/utils/ai.ts`／`tests/ai.test.ts`：8 項純函式測試，涵蓋退回訊息、facet／排序路徑、MIME／5 MiB、引用路徑安全、Unicode 限長、未知回應 UUID 保留規則、逐欄套用長度與純文字、ask-only 導覽；測試只 import utils，不載入 axios。
- 驗證：`npm.cmd test`（`node --test tests/*.test.ts`）**55 項通過，0 失敗／略過**；`npm.cmd run build`（vue-tsc＋Vite）通過；`git diff --check` 通過。保留既有 simplebar 非 module、userInfo 混合匯入、主 chunk 大小警告。無新增 npm 套件，未改 package.json、package-lock.json 或 src/assets/。
- **尚未瀏覽器驗證（not browser-verified）**，未啟動 API／DB／Redis／Ollama、未下載模型、未做真 API／真模型品質／圖片排名／手機畫面驗收。下一步於作者隔離 V42 環境驗收停用／退回／429、CSRF、政策引用、權限、未知 ACK 與逐欄套用／版本儲存，再由作者 review 並依 PR／CI 流程提交；V42 部署需依 API 文件受控切換。
- 遠端核對限制：`git fetch origin main` 因 `.git/FETCH_HEAD` 寫入被拒而失敗，GitHub 連接器兩項唯讀請求均回 MCP 啟動 handshake timeout；只讀到本地 origin/main `9dfd1bf8356069f3cf2308b673de1c038811e10a` 與該 ref 的 HANDOFF，**本輪無法驗證實際遠端最新 commit／tree**。未改分支／Git refs，不能把前輪遠端證據當成本輪確認。

## 2026-12-01：Commerce V3 Phase 6 Web 通知中心與 OIDC（`feat/v3-notify`，未提交）

- 依配對 API `feat/v3-notify` 的契約 §7、Controller／DTO、通知偏好與 customer route allowlist 實作；API repo 僅讀取。依作者指示不 commit／push／開 PR，留在指定分支。
- `src/api/notify.ts`、`notifyAdmin.ts`：顧客 Cookie／CSRF client 與員工既有 axios client 分開；callback 明確關閉自動重試。`customerRequest` 新增可選 retry 開關，其他呼叫沿用原行為。
- `CustomerNotifications.vue`／`useNotices.ts`／`ShopLayout.vue`：專用 unread-count、換頁刷新、錯誤隱藏 badge；read-all 保留 UUID 與目前頁最新 createdAt（含微秒）的 before，未知結果可重試原操作，ACK 後只重讀。分類 × 通道偏好格鎖定 ORDER／PREORDER INBOX，促銷預設全關；409 讀最新版本並保留編輯，由顧客明確再次儲存。
- `PushDevices.vue`／`public/push-sw.js`：裝置只顯示遮罩末六碼、移除；config.enabled=true 才顯示訂閱按鈕，以原生 Service Worker／PushManager 與 VAPID 公鑰登錄 WEB_PUSH。未知結果保留同 UUID／訂閱資料，派送明示 mock-only。worker scope 限 `/push/`，不接管商店頁。
- `SocialLogin.vue`／`OidcCallback.vue`／`LinkedAccounts.vue`／會員資料／註冊頁：只顯示 API 列出的 providers；LOGIN／LINK start；callback 一次交換、history.replaceState 清除 code/state，成功讀 profile 回安全 returnTo；UNLINKED 不自動建帳或合併，只在伺服器回 email 時於記憶體預填註冊。綁定與解除前密碼再驗證，解除再確認，保留伺服器 409 原因。SEO 不傳 callback query，layout 不與 callback 平行恢復 profile。
- `PushDeliveriesAdmin.vue` 沿用 useFinanceAction 讀取與權限模式，Sidebar／動態路由依 push.deliveries.list；會員詳情有自然位置，新增 `CustomerIdentitiesPanel.vue`，僅 identities.read 可查看 provider／linked_at，無 subject／編輯能力。
- `src/utils/notify.ts`／`tests/notify.test.ts`：5 項純函式測試涵蓋偏好預設／鎖定／舊 Email 開關、安全 returnTo、遮罩、provider 名稱及 read-all 微秒截止時間。測試只 import 純 utils，無新套件。
- 驗證：`npm.cmd test` 47 項通過；`npm.cmd run build`（vue-tsc＋Vite）通過。保留既有 simplebar 非 module、userInfo 混合匯入、主 chunk 大小警告。未啟動 DB／API，未做瀏覽器、真實 OIDC provider 或 Push 訂閱整合驗收；實際派送後端仍只有 mock，未部署。
- Git fetch 因 `.git/FETCH_HEAD` 寫入被拒而失敗；改以 GitHub 連接器讀取 main HANDOFF／commit，遠端 main `9dfd1bf8356069f3cf2308b673de1c038811e10a` 與本機 origin/main 一致，指定功能分支保留。未改 `src/assets/`、`package-lock.json`、package.json；未新增依賴。下一步見 CLOUD_LOCAL_FOLLOWUP，review 後由作者依 PR／CI 流程提交。

## 2026-11-30：Commerce V3 Phase 4 匯入／匯出／業務報表（`feat/v3-imports`，未提交）

- 保留作者指定的 P3 疊加分支，起點 `d00b2ce`、起始工作樹乾淨。fetch 因 `.git/FETCH_HEAD` 寫入限制失敗；以 GitHub 連接器讀取遠端 main 與 HANDOFF，核對 main／tree 為 `9dfd1bf8356069f3cf2308b673de1c038811e10a`／`962bdf728b149604d4381981b1d142ee2722d2f6`，本機 origin/main 與 merge-base 相同。依作者要求未 commit／push／開 PR／部署。
- 以唯讀 `figura-api` 工作目錄中的 controller、DTO、ImportService、CommerceExportService、CommerceReportService、V39 與契約 §5 為準；未修改後端。
- `src/api/imports.ts`：既有 axios instance 的 multipart 上傳（僅 file/type/requestId）、嚴格確認／取消 DTO、工作與列分頁、範本／錯誤 CSV、六項報表與四種業務 CSV 匯出。
- `src/views/ops/ImportsAdmin.vue`：四種匯入類型、2 MB／副檔名送出前檢查、工作詳情與計數、列狀態篩選、目前／新值並排。明示逐列交易、人工修改覆寫風險、取消不回滾；重複檔案必須明確勾選，並處理預覽後才出現重複工作的 409。依 `imports.*` 與業務權限顯示操作；供應品項停用權限由後端再次核對。
- 寫入沿用 `useFinanceAction`：未知 ACK 鎖定選取及表單、保留同 File／type／requestId／body 重試；409 重讀後明確操作，ACK 後 GET 失敗僅重讀。`src/api/api.ts` 只對匯入關閉的精確 404 訊息略過錯誤 toast，由頁面顯示「匯入功能尚未啟用」資訊狀態。
- `src/views/ops/BusinessReportsAdmin.vue`：六項權限分頁、台北時間有效日期／366 天限制、伺服器 columns 對應繁體中文標籤、模擬／綠界測試／真實分欄，null 顯示「—」或「資料不足」。報表 CSV 保留已查詢期間；訂單／促銷使用匯出使用表單目前有效期間，商品／庫存為目前快照。無 orders 權限不顯示訂單匯出；明示匯出不含個資。
- `src/router/index.ts` 依 `imports.list`／`reports.repurchase` 註冊動態頁面；共用既有 `finance.css`。`src/utils/imports.ts` 為純函式，`tests/imports.test.ts` 新增 4 項，涵蓋檔案邊界、有效日期／時區／366 天、缺值與零、來源欄位標籤。
- 驗證：`npm.cmd test` 全部 **37 項通過**；`npm.cmd run build`（vue-tsc＋Vite）通過。PowerShell 禁用 npm.ps1，使用 npm.cmd 執行相同 scripts。保留既有 simplebar 非 module、userInfo 混合匯入及主 chunk 大小警告。`git diff --check` 通過。
- 未動 `src/assets/`、`package.json`、`package-lock.json`，無新依賴。未啟動 DB／API，未做瀏覽器或真 API 整合驗收；下一步於隔離 V39 環境驗收 gate、四類上傳與重送、重複檔確認、部分成功／取消、權限與報表匯出，再由作者 review／提交並走 PR／CI。

## 2026-11-30：Commerce V3 Phase 1 促銷／優惠券 UI（`feat/v3-promotions`，未提交）

- 依作者要求只留工作目錄修改，**未 commit／push／開 PR／部署**。Git fetch 因 `.git/FETCH_HEAD` 寫入限制失敗，GitHub 連接器讀取遠端 HANDOFF／main commit，核對遠端與本機起點皆為 `9dfd1bf8356069f3cf2308b673de1c038811e10a`，起始無未提交修改。
- `src/api/promotions.ts` 覆蓋契約 §1.5／§1.6；`orders.ts` 報價 repeated query 與下單帶碼／券，現貨／預購 View 新增 discountTwd；型別與配對 DTO 對齊。
- 顧客結帳可加／移除最多 3 個優惠碼、最多 3 張可用券，選擇後重報價；顯示套用金額／拒絕原因／總折抵與分組折抵，總額只讀伺服器。未知下單沿用既有持久原操作含碼／券，409 重讀，報價失敗不能下單。
- 新增 `/shop/coupons` 領券與三分類、公開 `/shop/promotions`；會員中心／導覽連結。新增 `OrderDiscounts.vue` 於現貨與預購詳情顯示安全分攤／回沖。直接購買與直接預購提示僅購物車可用優惠。
- 新增 `PromotionForm.vue`／`PromotionsAdmin.vue`：八種優惠全欄位、條件驗證、對象 ID／公開商品搜尋、狀態篩選、用量／預算、詳情／統計／稽核、狀態動作、加碼、指定會員發券、試算與訂單折扣查詢。依 `promotions.*`（286–294）與既有動態路由／選單掛載；寫入 UUID／body／版本快照保留，未知重試、409 重讀、ACK 後讀取失敗不再寫入。已啟用過的活動鎖類型／取得方式；過時詳情回應不覆蓋新路由資料。
- `src/utils/promotions.ts`：純驗證、query、編輯 DTO 與顯示 helpers。`tests/promotions.test.ts` 新增 8 項測試；完整 `npm.cmd test` 14 項通過、`npm.cmd run build`（含 vue-tsc）通過。PowerShell `npm.ps1` 被政策禁用，改用 npm.cmd 執行相同 scripts。
- **未完成驗證**：本機 headless Chrome 因 GPU 子程序存取被拒而退出，合約 fixture 瀏覽器檢查未完成，沒有真 API／DB 整合或桌面／手機畫面 pass 證據。續驗清單見 [V3 PROGRESS](commerce-v3/PROGRESS.md)；不視為正式部署／真金流完成。既有 build 警告：simplebar 非 module、userInfo 混合匯入、主 chunk 大小。
- 未動後端、`src/assets/`、`package-lock.json`，無新依賴。下一步由 reviewer 檢查與提交，再於隔離 V35 環境實際驗收並走 PR／CI。


## 2026-11-30：顧客頁文字對齊 Commerce V2（分支 `fix/commerce-v2-copy`，未合併）

- 商品詳情：「含稅・運費 NT$ 0」改為「含稅・運費依配送方式於結帳時計算」。依 API 實際規則：購物車結帳依配送方式按包裹計費、達門檻免運；直接購買與直接預購下單固定免運。
- 預購說明（商品詳情「僅預購」區塊、預購批次詳情頁）：移除「預購不需加入購物車／不放入購物車」，統一為「可加入購物車和現貨一起結帳，也可直接預購下單」。
- 其餘舊標籤：預購下單頁「展示運費」改為「運費（直接預購下單免運）」；我的預購「展示運費」、我的訂單與員工訂單「配送費」統一為「運費」。
- 結帳頁：多訂單說明「各自付款與出貨」改為「各自付款，依所選寄送方式出貨」；選「一起寄」且有多張訂單時，現貨群組顯示「付款後等預購到齊一起寄出」（原為固定「付款後出貨」）。
- Codex 唯讀複核：指出結帳頁與一起寄衝突的文字（已修）；其餘 App 項目見 figura-app HANDOFF。
- 新增 `tests/commerce-copy.test.ts`：掃描 `src/views` 確認舊字串不再出現。
- 驗證：`npm test` 6 通過；`npm run build`（含 vue-tsc）成功。未啟動本機 API，未做瀏覽器畫面驗證。
- 未動 `src/assets/`、`package-lock.json`。


## 2026-11-26：公開沙盒 MFA 展示入口（分支 `feat/sandbox-mfa-demo`，依賴 API V34，未合併）

- **員工登入頁**：
  - 只有 `GET /api/sandbox/config` 回報沙盒模式時，才顯示「公開沙盒展示」區塊。正式環境該端點 404，以安靜的 axios 請求讀取、失敗一律不顯示。
  - 「快速體驗後台」只顯示說明；帳密由沙盒說明框提供，前端不內建。
  - 「體驗 MFA 安全設計」建立臨時帳號，一次性顯示帳號、密碼（可複製）與到期時間，只放在記憶體。之後以該帳號走正式綁定流程，完成後提示可登出重登、試用備援碼。
  - 共用帳號登入回 `accountKind=SANDBOX_SHARED` 時直接進後台；其他沒有 MFA 的回應仍視為異常。
- **帳號安全頁**：
  - `SANDBOX_SHARED` 顯示「共用展示帳號：已停用安全設定變更」，隱藏備援碼產生等操作。
  - `SANDBOX_MFA_DEMO` 顯示到期倒數。
  - 純顯示；安全由 API 403 保證。
- **沒有任何略過 MFA 的 UI。**
- **重要檔案**：`src/utils/sandbox.ts`（純函式）、`src/api/sandbox.ts`、`src/views/Login.vue`、`src/views/user/StaffSecurity.vue`、`src/types/user.ts`。
- **測試**：
  - `npm test`：Node 內建 `node --test` 搭配 type stripping，沒有新增套件，`package-lock.json` 不變。`tests/sandbox.test.ts` 4 項：正式模式不顯示入口、只認布林 true、accountKind 三種畫面、倒數。
  - `npm run build` 通過。
- **未動**：`src/assets/`、`package-lock.json`、`scripts/showcase-publish.py`。

## 2026-11-25：MFA 備援碼下載（併入 PR #23，依賴 API V32–V33）

- `RecoveryCodesPanel.vue`＋`utils/recoveryCodes.ts`：一次性顯示 10 組備援碼，「下載備援碼」在瀏覽器端以當次回應產生 UTF-8 `Figura-MFA-Recovery-Codes.txt`（標題、帳號、產生日期、備援碼、保存提醒），Blob URL 立即釋放；不經伺服器、不放 URL、不寫入 localStorage／sessionStorage／pinia。移除「複製全部」。
- 系統管理員／店長（伺服器回 `required=true`）：必須先下載、勾選「我已妥善保存」才能進入；其他員工可「略過」（確認對話框）。確認時帶批次 ID。
- 待確認的管理員：路由守衛與 API 攔截器（403 `MFA_BACKUP_ACK_REQUIRED`）導向「帳號安全」，以 TOTP 重新產生後下載並確認。
- 介面文字只說「已觸發下載」，不宣稱檔案已保存。`npm run build` 通過；文件內容以 Node 產生範例檢查（UTF-8、CRLF）。未在瀏覽器實際走完流程。

## 2026-11-25：員工後台強制雙因素（併入 PR #23，依賴 API V31）

- `Login.vue`：密碼 → 驗證碼或備援碼；未綁定者強制進入綁定畫面：顯示 QR code（`src/utils/qrcode.ts`，移植 Nayuki MIT 演算法、不加 npm 套件、在瀏覽器本機產生），金鑰預設隱藏，按「無法掃描？手動輸入金鑰」才顯示並可複製。QR 輸出經獨立撰寫的 Python 解碼器驗證（版本 1–10、多種遮罩與多區塊，含真實 otpauth 連結），內容與 RS 校驗皆正確→ 綁定後一次性顯示 10 組備援碼，勾選已保存才進入後台。伺服器不會在沒有第二因素時發 session。
- `StaffSecurity.vue`：狀態、剩餘備援碼、以 TOTP 重新產生；移除自行停用。
- 員工管理（`AccessManagement.vue`）：有 `access.mfa.reset` 權限者可重設其他員工的雙因素（填原因、不可重設自己、未確認時同 requestId 重試）。
- `npm run build` 通過。尚未以瀏覽器實際走完整綁定流程（見 PR 說明）。

## 2026-11-25：Commerce V2 Phase 1–7（分支 `feat/commerce-v2-specs`，未合併；依賴 API V25–V30）

- **顧客**：後端搜尋列表（舊網址相容）、規格表、收藏（訪客 localStorage，登入合併）、到貨／開賣提醒、`/shop/favorites`、`/shop/notifications`、`/shop/shipments`（合併寄送、倉庫暫存、物流追蹤）、`/shop/support`、`/shop/pages`（未發布顯示條款審核中）、`/shop/guides`。
- **後台**：`SpecsEditor`、私人倉庫、運費調整、政策頁（四眼發布）、客服單、出貨單測試物流追蹤（`TrackingPanel`）、營運報表／低庫存、營運狀態、`/admin/security`（TOTP）與登入第二步。新選單依 V28–V30 權限碼（warehouse.read、shipping.adjustments.read、pages.read、support.read、reports.*、ops.status）動態掛載。
- **SEO**：`src/seo/head.ts` 換頁時向 `/api/seo/meta` 取 head；`index.html` 已放 SSI 標記（gateway 未開 SSI 前不作用）；`public/robots.txt`。部署變更與 Search Console 見 `docs/SEO_DEPLOYMENT.md`（`showcase-publish.py` 未改，需作者審核）。
- **驗證**：每階段 `npm run build`（含 vue-tsc）通過；本機 15176＋新 API 以 headless Edge 驗證列表、規格表、收藏按鈕、指南頁 JSON-LD、購物車 noindex；收藏／提醒／通知 API 經同源代理實測。Browser pane 因視窗未顯示無法使用。**新後台頁未以員工帳號在瀏覽器實際點過**（本機限制），nginx SSI 未在本機實測（沒有 nginx image）。
- 未改 `src/assets/`、`package-lock.json`。
- 下一步：API 受控切換上線後合併；作者審核 gateway SSI；政策內容撰寫與審核。

## 2026-11-23：99 件必要 2D 圖組全數入本機圖庫（作者簽核 pending）

依作者新要求，REAR 改以明確 135°–180° 背後方向及關鍵身份判斷，小紋理差異可接受；ANGLE 選擇性。保留 2026-11-20 舊拒收紀錄與政策歷史，新採用另記 `rear-2026-11-23`，不改寫舊 run review。先完成 001／003／068 三件試點並本機上傳後繼續全目錄。

- 作者修復儲存後，剩餘 21 個已通過 REAR 分兩批（10／11 件）以原檔續傳完成。**MAIN／REAR／FACE／DETAIL／SCENE 各 99 件，共 495 張本機供圖，沒有待產圖／待審查／待上傳的必要圖位。** 21 件的路徑、SHA 與生成紀錄對照 `c361351` 皆相同，未重產，99 件 master 紀錄不變。ANGLE 選擇性，36 件舊候選退回、63 件未新增候選留空。
- 四件 ELPSY 無圖商品的標題／品牌／分類／說明／款式與 TWD1280 價格皆同，只有 product／SKU UUID 不同，因此共用原創「苔石量測員」設計。四件 MAIN／FACE／DETAIL／SCENE／REAR 已上傳並讀回；舊排除紀錄保留在 priorExcluded。
- ComfyUI 原先未執行，已以原 portable 啟動，僅聽 127.0.0.1:18188；保留既有模型、節點與使用者 workflow。API 沿用作者已啟動的 19092 demo，未重啟。新背面混用本機 Klein 參考圖流程與內建 ImageGen；沒有新增模型／套件。種子或內建模型版本未提供者記 null。
- 原圖與完整 prompts 在忽略 work，manifest 保存實際來源／輸出 SHA、背面提案、重新審查及上傳 UUID。`rear_gallery_round.py` 提供明確複核／內建候選採用與 checkpoint；圖庫 gate 僅允許 hash 綁定的 REAR 放寬。原 run review 未改寫，外部來源必須綁定正確 master，MAIN 例外只允許原無圖 ELPSY。
- **儲存故障已解決。** 作者確認 12 個 volume 全滿且 `-volume.max=12` 阻止擴充，使用忽略的 `figura-api/work/compose.seaweed-capacity.yml` 只重建 seaweed，改為 `-volume.max=60`，回報 48 個可用 volume；既有圖片保留。先前 PUT 500／圖庫 POST 503 與 Docker 拒絕存取記錄保留為歷史。此次 agent 沒有操作 Docker、ComfyUI 或重啟 API／網頁。
- 052 先前失敗 POST 已核對無 audit event 且草稿版本未變後恢復公開，失敗 UUID／版本證據保留，本次以新草稿版本的 UUID 續傳成功。**99 件商品全部公開，每件皆有 MAIN 與 REAR，沒有缺主圖或空白圖庫。** 無必要圖位續傳待辦。
- 驗證：6 項圖庫 guard＋5 項 runner guard 通過，Web production build exit 0；99 件 × 1440／390px 共 198 筆真本機瀏覽器檢查通過，495 張供圖與 495 個必要來源 SHA 核對通過。`--require-complete` 明確要求每款五個必要圖位，缺圖即失敗。比較頁 99 列各六圖位，抽樣含續傳 REAR 與 ELPSY 可解碼。原生成階段無 OOM，文生圖.json／ae.safetensors.corrupt SHA 不變。
- [逐件 REAR／ANGLE 與問題報告](verification/catalog-gallery-rear-report-2026-11-23.md)、[六圖位比較頁](catalog-gallery-comparison.html)、[manifest](verification/catalog-gallery-manifest.json)、[環境紀錄](verification/comfyui-environment-2026-11-23.json)、[供圖驗證](verification/catalog-gallery-integrity-2026-11-23.json)、[瀏覽器驗證](verification/catalog-gallery-browser-2026-11-23.json)。比較頁顯示 99 件各五個完成必要圖位，ANGLE 保留歷史退回／留空說明；原圖留本機 work，Git 不含圖片。
- 本輪依作者要求只 commit，未 push／修改 PR／merge／force push；作者簽核仍 pending。下一步由作者在本機人工簽核；沒有正式部署或自動簽核，也沒有 3D／360。下方 2026-11-20 的遠端阻礙與側背全空是歷史紀錄。

## 2026-11-20：全目錄 2D 圖組已處理（側／背留空、作者 pending）

分支 `codex/comfyui-product-gallery`。本機圖庫 API 以 `figura-api/codex/product-gallery` 的 `73c2606`、JDK21 重新 package，使用私有 `work/demo.env`，只連 `13306/figura_shop_demo`、17379 Redis、18333 SeaweedFS；V24 僅本機 demo。API `127.0.0.1:19092`、Web 預覽 `http://127.0.0.1:15181/shop`、ComfyUI `127.0.0.1:18188`；未連正式 DB、未修改後端來源、未正式部署。

- 本機公開 API 99 筆中，95 件虛構商品全部處理，4 件 App 合成串接資料排除並記錄證據。MAIN 95 張沿用，FACE／DETAIL／SCENE 各新增 95 張，共 285 張上傳本機；目前每款四張採用，不能說六張已補滿。ANGLE／REAR 各 36 件候選退回、59 件未產候選留空；全部不上傳。依 `angleProductionPolicy` 保留流程限制與個別原因，作者人工簽核一律 pending。
- 三件試點及每批約十件均 checkpoint commit，可依 manifest 續跑而不重產已完成圖片。manifest 保存 master SHA、character sheet／固定背面提案、prompt／seed／工作流／模型與輸出 SHA、候選審查、UUID／版本、上傳及公開讀回。三款額外官方 Base 側視試驗仍漂移，全部退回，未擴大為全庫 Base 重產。無 3D 或 360。
- 特寫使用原圖不放大裁切，與 ComfyUI 相同 PyAV RGB 解碼逐像素核對；情境保留原像素前景合成木展示台，漏掉底座或支架時退回修復保護遮罩。原圖／輸出／日誌全在忽略的 work，未修改 src/assets 或 package-lock.json。頁面及 alt 有「AI 生成示意圖」，未宣稱實物攝影。
- 新增官方 BiRefNet（MIT，444,473,596 bytes）及 FLUX.2 Klein Base 4B FP8（Apache-2.0，4,089,498,488 bytes）；固定 revision、來源、商用授權全文、大小與 SHA-256 見環境紀錄。無新套件／custom node、未覆寫原模型或使用者 workflow。GPU 編碼試驗近 11.1GB 顯存下停滯且中止未返回，記錄受控重啟一次後恢復 CPU 編碼；未終止其他 GPU 程式，沒有推論 OOM 回報。
- 最終驗證：95 件 × 1440／390px 共 190 組真實瀏覽器檢查通過；380 張目前供應圖片及全部 master／來源 SHA 核對通過，原 MAIN 不變、無退回圖混入。Python 原 runner 5 checks＋圖庫 gate／恢復 5 checks 通過，5 個保護遮罩重新計算 SHA 通過；最終 Web production build 通過。配對 API 本輪 Maven package 324 tests：46 pass／278 opt-in skip，0 failure/error；不能把 skip 當 pass。
- 已處理的問題：Windows 原子檔案鎖重試、005 上傳前保存失敗後過早復刊造成 UUID 版本過期（核對 audit 後修復，未重複上傳）、裁切解碼色差誤報、快速切圖停留舊 responsive image、裁切過緊與遮罩漏掉底座。未知 ACK 現維持同一草稿版本續跑。Chrome 受限帳戶 sandbox GPU 子程序被拒，唯讀檢查使用專用 headless profile；未修改產品安全設定。
- 文件：[逐件結果／模型／問題與牆鐘時間](verification/catalog-gallery-report-2026-11-20.md)、[六圖位比較頁](catalog-gallery-comparison.html)、[manifest](verification/catalog-gallery-manifest.json)、[環境紀錄](verification/comfyui-environment-2026-11-20.json)、[續跑說明](CATALOG_GALLERY_RUNBOOK.md)。比較頁引用本機 work 圖片，clone 不含原圖。使用額度中斷等待包含在牆鐘時間內，不冒稱純 GPU 運算時間。
- 遠端交付仍受阻：最終驗證 commit `769260c` 已保存；最後 Git push 以 exit 128 失敗，原因為 wincredman 無法保存憑證、無法取得密碼。改用 GitHub 連接器更新 PR 說明亦被「requires approval, but approval policy is never」拒絕。既有 [PR #22](https://github.com/jackteng-dev/figura-web/pull/22) 為 base main 的 draft，遠端 head 仍 `38b4899`，尚未包含本輪後續提交或新說明。詳細結果記在 manifest `remoteDelivery`；準備好的 PR 說明為 `docs/verification/catalog-gallery-pr-2026-11-20.md`。未 merge main、未 force push，後續需可用 Git 憑證／寫入政策才能推送及更新。

下一步為作者在本機逐件人工簽核；側／背仍需有效一致性方法，是否增加 3D 由作者另行評估。本輪沒有自動代作者簽核或正式上架。


## 2026-11-19：ComfyUI 本機流程與商品多圖（未合併／未部署）

分支 `codex/comfyui-product-gallery`，起點 `ba2ceed`（PR #21 已合併）。配對 API 分支 `codex/product-gallery`／V24。交付為 PR，**本輪不 merge、不部署、不改正式 DB**。未改 `package-lock.json`、`src/assets/`，無 Web CD 受保護檔變更。

- **環境**：自行查到 portable `D:\ComfyUI`，既有服務 `127.0.0.1:18188`、RTX 3080 Ti 12GB。API／節點／模型 SHA 盤點完成；未下載模型、安裝節點、更新設定或對外開 port。既有 Flux.2 Klein 4B FP8＋Qwen＋Flux2 VAE 實際完成參考圖編輯；IPAdapter SDXL／ControlNet 權重存在，未冒稱已測 Depth／OpenPose。
- **可重用流程**：`scripts/comfyui_figura.py`＋`workflows/figura/`，商品／revision／Master SHA／圖片類型／尺寸／prompt／seed、完整 API workflow、job ID、模型 hash 與輸出紀錄。相同工作重用、未知 POST 不盲目重送、已知 job 可恢復 polling；輸出 fsync 後不可覆寫原子發布，衍生檔 staging 完成後才發布。輸出 JPEG／WebP／AVIF；人工 signoff 獨立記錄，沒有自動簽核。
- **兩款結果**：原 r1 主圖沿用；每款由 ComfyUI 產生主圖與三張原像素特寫候選，無生成新造型、無放大。八張共 54 個衍生檔、1,077,114 bytes。兩張新側面與兩張新情境仍漂移，四張均退回，背面未生成；不宣稱全角度幾何一致。Codex 視覺 pass 的八張仍待作者人工簽核，只用於本機隔離測試。見 `docs/COMFYUI_FIGURA_WORKFLOW.md`、`docs/comfyui-figure-samples.html` 與 `src/brand/comfyui-figure-samples/review-manifest.json`。
- **員工後台**：`ImagePanel.vue` 改多檔預覽、逐張上傳／用途、排序、主圖、替換、移除與新舊圖片 audit。僅草稿／具權限；未知 ACK 保留 File／UUID／body，ACK 後讀取失敗只重讀；每筆寫入同時做員工身分 precondition，由後端與 Principal 在交易內核對。pending 只在頁面記憶體，重整先核對圖組及紀錄。
- **顧客展示**：`ProductGallery.vue`，主圖＋縮圖、native dialog 放大、關閉焦點恢復、鍵盤、橫向滑動、固定比例、Lazy Loading、responsive srcset、失敗提示。商品及圖組平行讀取，保留舊 `image` fallback；列表／App 原單主圖欄位不變。
- **格式限制**：API 使用安全重編碼 PNG／JPEG 與 320／640／1024 寬衍生檔（不放大）；**本機匯出的 WebP／AVIF 未接進線上 API**，不可把靜態比較頁說成正式 AVIF 供圖。精確側／背、作者最終簽核、真機 CWV 與正式部署仍未完成。
- **本機驗證**：`npm run build`（vue-tsc＋Vite）通過；Python 流程 guard 5 項通過（loopback、裁切／放大拒絕、hash／review gate、輸出中斷、匯出中斷恢復與不可覆寫）。Chrome headless 真 production dist → 新隔離 API／MySQL／Redis／SeaweedFS，46 項通過：1440／390px 圖組切換／放大／鍵盤／滑動／fallback、不溢出，真員工多檔上傳／排序／主圖／替換／移除，已提交回應遺失同 body 重試僅一筆 event、ACK 後 GET 失敗只讀；比較頁 8 AVIF＋4 退回 WebP 皆可解碼。結果 `docs/verification/comfyui-gallery-2026-11-19.json`；本機 LCP 抽樣約 120–196ms，非正式 CWV 或手機實機證據。
- **配對回歸**：API 完整 package 324 項、322 通過、2 舊 migration fixture opt-in skip、0 failure/error；App 保持遠端 main `0d518b2` 且未改檔，lockfile 補齊快取後 analyze 0 issue、27 tests pass／2 live skip、Web release build 通過，未做 Android／iOS 裝置測試。
- **唯讀審查**：原 CLI 本機 inspection runner 無法啟動，改提供完整 diff／新增程式給 Codex CLI 做靜態唯讀審查。修正 actor 競爭、legacy 刪主圖未遞補、output／export 中斷恢復四項 P2；覆審無 P0／P1／P2 阻斷問題。審查沒有自行執行測試，測試證據如上。
- **續作／限制**：先由作者比較圖組並 signoff；新 API V24 屬 `src/main/resources/` 受保護路徑，作者須安排伺服器受控 schema／contract switch 後才能 merge。舊版回退期間需暫停圖片寫入與舊 cleanup；詳 API `docs/PRODUCT_GALLERY_API.md`。本輪沒有批次替換商品。原始資料、credentials、模型與 raw logs 只在忽略的 work／本機 ComfyUI。


## 2026-11-19：擬真公仔 AI 圖片規範與兩款一致性樣本

分支 `codex/figure-render-spec`，基於遠端 main `73fc22e`。本輪僅試作，不重做商品資料庫。未修改後端、`package-lock.json` 或 `src/assets/`，無資料契約切換。

- 新增 `docs/AI_FIGURE_IMAGE_STANDARD.md`：PVC／ABS／樹脂的實體模型質感、完整底座與棚拍光、電影感 Banner、角色定稿與 reference-based 多角度流程、不可變左右／配件、prompt 模板、效能預算、AI 標示及驗收閘門。對真正 `.glb` 做條件／資產成本／按需載入評估；未開發 viewer。
- 以 built-in ImageGen 做「月梨信差」「冷熔鍋爐姊」兩款主／側／背，加一張收藏場景 Banner。共 7 張評估圖、49 個衍生檔（WebP／AVIF／JPEG，約 1.09 MiB），原始圖及兩張構圖退回稿留在忽略的 `work/figure-render-samples/`。主圖實際 960²、Banner 1536×864，未把裁切／放大誤稱原生高解析。
- `docs/figure-render-samples.html` 為獨立本機評估頁（1440／390px 已看圖），含 AI 提示、角度狀態與格式 fallback；素材在 `src/brand/figure-render-samples/`，`manifest.json` 保存完整實際 prompts、參考／輸出 hash、裁切、bytes。`scripts/prepare-figure-samples.py` 只轉檔，需本機忽略的 session／原圖及 FFmpeg／FFprobe；不連 API／DB。
- `ShopHome.vue` 修正 AI 提示：混入非 AI 或目錄截斷時不再把提示整段隱藏，改用「包含 AI 生成的虛構展示商品」；全目錄經確認皆 AI 才稱全部。補充圖片非實物攝影／非可操作 3D 模型，價格庫存仍為展示。
- 驗證：`npm run build` 通過（含型別檢查，Vite 6.51s）；Chrome headless 八項通過（全 AI／混合／截斷／無 AI／空目錄、手機提示、桌面與手機圖組 7 張 AVIF 解碼／不溢出），結果在 `docs/verification/figure-images-2026-11-19.json`；FFprobe 檢查 49 個尺寸並保存 hash。公開 API 回應在瀏覽器內模擬，沒有帳號或 DB 寫入。未跑 Maven、未測正式站／LCP／手機實機。既有 legacy script／import／chunk build 提示仍在。
- 已知限制：兩張主圖通過風格評估；側面有花枝／包向／頭部／衣褶漂移，背面是未定稿設計提案，**沒有一整組被判為幾何一致**。Banner 手機專用構圖尚未製作。多角度與衍生格式未接後端單主圖 API，也未替換正式首頁。詳細見 `docs/AI_FIGURE_SAMPLE_REVIEW.md`。
- 下一步：先定稿兩款完整 character sheet、修正不合格角度，再決定是否做下一批 5–10 款；若要精確任意角度，才選 1 款投入完整模型及 GLB 試點。這輪不批次改全庫。


## 2026-11-18：Phase 5 配送（運費、宅配／超商、合併／分開寄、出貨單）

分支 `feat/shipping`。需要後端 V23。

- 結帳頁（購物車）：配送方式（宅配到府／超商取貨，顯示運費與免運門檻、停用的方式不可選）、超商測試門市選單（標示「測試門市」）、多組時可選「分開寄」或「一起寄」；切換時向伺服器重新報價，金額欄顯示商品小計、運費、應付金額；送出帶 `shippingMethod`／`deliveryStrategy`／`pickupStoreId`。直接購買維持宅配免運。
- 訂單詳情（現貨、預購）新增「配送」區塊（`ShipmentInfo.vue`）：方式、狀態與等待原因、門市或地址、包裹運費、合併寄送的其他訂單、測試貨件號。
- 後台：新增「出貨單」（`/admin/shipments`：清單、詳情、整張出貨／送達、未確認同操作重試）與「配送方式與運費」（`/admin/shipping-methods`：修改運費、免運門檻、開放，需原因）。路由依權限 `shipments.read`、`shipping.methods.read` 動態加入。
- 驗證：`npm run build` 通過；本機瀏覽器走完超商合併寄送到整張出貨。後台頁面未在瀏覽器實際操作。

## 2026-11-18：Phase 4 預購訂金／尾款、延期與通知

分支 `feat/preorder-deposit`（疊在 `feat/unified-cart` 上）。需要後端 V22。

- 後台預購批次：付款條件（全額／訂金＋尾款天數）、批次卡顯示條件；批次詳情新增「延期／調整預估到貨」（顧客說明＋內部原因）與「通知尾款」（登記到貨後可用），以及時程與尾款紀錄。預購訂單後台列表顯示訂金制與尾款狀態；通知後台新增三種事件名稱。
- 顧客端：商品頁、預購列表、直接預購結帳顯示付款方式；統一結帳顯示「下單後先付」與「預購尾款」；預購訂單顯示訂金／尾款狀態與期限、到貨時程異動，付款按鈕顯示是訂金或尾款與金額；訂單中心待付尾款提示（已退款不提示）。
- 驗證：`npm run build` 通過；本機瀏覽器（隔離 DB、本機測試帳號）走完訂金→延期→尾款通知→尾款。員工後台頁面未在瀏覽器實際操作（見後端 HANDOFF）。

## 2026-11-18：Phase 3 統一購物車與結帳

分支 `feat/unified-cart`（疊在 `feat/order-center` 上；未改 `package-lock.json`、`src/assets/`）。需要後端 `feat/unified-cart`（V21）。

- 商品頁預購批次可「加入購物車」（`pre-add-<batchId>`），也保留「直接預購下單」。訪客購物車也能放預購（品項鍵：現貨 `S:<skuId>`、預購 `B:<batchId>`；同 SKU 的現貨與不同批次是不同品項），登入後合併（預購走 `setCartPreorder`，上限 100），合併異常列表顯示現貨／預購與批次名稱。
- 購物車：現貨與「預購（每個批次各成一張訂單）」兩區，＋／− 自動儲存沿用版本核對佇列；側欄顯示現貨小計、預購小計與合計，以 `checkoutReady` 決定能否結帳。
- 結帳頁（購物車模式）：讀 `/checkout/quote` 顯示分組（現貨訂單；每個預購批次含預計到貨），提示會拆成幾張；下單呼叫 `POST /customer/checkout`。只有一張時直接到付款（現貨 `/shop/orders?pay=`、預購 `/shop/preorder-orders?focus=`），多張時列出每張的「前往付款」與「到我的訂單查看全部」。舊版留下的未確認購物車下單（`expectedSubtotalTwd`）仍用原 API 原內容重試。未知結果的核對連結改到統一訂單中心。直接購買（Buy Now）不變。
- 驗證：`npm run build` 通過；本機瀏覽器（本機測試帳號，資料在 api `work/`）實測：混合購物車（現貨＋兩批次，含同商品）→ 分組 3 張 → 下單 → 購物車清空、訂單中心待付款 3、預購付款連結正確；訪客加入預購 → 登入合併 → 純預購結帳直接到預購付款；直接購買到付款頁。

## 2026-11-18：Phase 2 統一訂單中心

分支 `feat/order-center`（疊在 `feat/checkout-page` 上），需要後端 `feat/order-center`。未動 `package-lock.json`、`src/assets/`。

- 新頁 `/shop/my-orders`（`OrderCenter.vue`、`src/api/orderCenter.ts`）：現貨＋預購同一列表，類型切換、階段分頁籤（含筆數）、排序、伺服器分頁；**篩選以網址為唯一來源**（重新整理、上一頁／下一頁、同頁連結都一致）。卡片顯示類型、階段、標題（多款顯示「等 N 款」）、件數、金額、付款期限、預計到貨。
- 「查看詳情／前往付款」帶到原本頁面 `/shop/orders?focus=` 或 `/shop/preorder-orders?focus=`：該筆每次重新讀取都保留（不在第一頁也會單獨讀取），取得鍵盤焦點並避開固定頁首。付款、取消、退款、退貨流程不變。
- 頁首、頁尾、手機底部導覽改指向 `/shop/my-orders`；舊網址仍可用。
- 驗證：`npm run build` 通過；瀏覽器實測列表、篩選、同頁網址切換、返回、詳情落點與焦點、重新核對後仍保留。

## 2026-11-18：購物體驗改版 Phase 1 — 獨立結帳頁（整合直接購買）

分支 `feat/checkout-page`（疊在 `feat/cart-stepper` → `feat/buy-now` → `feat/contact-only-login` 上，依序合併）。**無後端變更、無 schema**，沿用 `GET /customer/cart`、`GET/PUT /customer/addresses`、`POST /customer/orders`、`POST /customer/orders/direct`（後端 `feat/buy-now`）。未動 `package-lock.json`、`src/assets/`。規格：作者提供的《Figura_購物體驗改版_PRD.md》Phase 1。

- **購物車 `/shop/cart`**：只管商品、數量（保留 −／＋ 自動儲存）、移除與可用性；拿掉收件地址與下單，改「前往結帳」（有待存數量或有問題商品時停用）。運費顯示「結帳時顯示」。訪客「登入後結帳」／註冊 → 登入（登入時合併訪客購物車）→ 回到 `/shop/checkout`。
- **結帳頁 `/shop/checkout`（`CustomerCheckout.vue`）**：無 query 為購物車結帳；`?product=&sku=&qty=` 為直接購買（只買這一款、不動購物車，可用 −／＋ 改數量）。舊 `/shop/buy-now` 轉址到這裡，`BuyNow.vue` 已刪除。區塊：商品明細 → 收件資訊（選已存地址、同頁新增／編輯，儲存後重讀取得新版本）→ 配送（只說明宅配模擬、運費 NT$0 展示）→ 付款（說明下單後在訂單頁選綠界測試信用卡或付款模擬，不會實際扣款）→ 金額 → 「確認下單」。
- **只有按「確認下單」才建立訂單、保留庫存 30 分鐘**；進頁、選地址、改地址都只讀或只寫地址。送出前先重讀購物車／商品與地址，金額、整車版本、地址版本和畫面不同就停下讓顧客確認。
- **冪等與未知結果**：送出前把 `{kind, body}` 存在 sessionStorage（`figura.checkout.pending.v1.<顧客ID>`，也接手舊的 `figura.buyNow.pending.v1.*`），保存失敗就不送。網路錯誤／5xx／回應無法判讀 → 只能「用同一操作重試」（同 requestId＋body）或到我的訂單核對後放棄；400/404/409 明確拒絕 → 清除並重讀最新內容（不重送）；401 保留操作並導向登入。成功後進入「已建立」狀態，只導向 `/shop/orders?pay=<id>`（既有付款區），導頁失敗只顯示「前往付款」，不會再下單。送出與存地址前都向伺服器確認目前登入者，換了會員就停止並改讀該會員資料。
- **其他保護**：登入時訪客購物車未合併完成（仍有訪客商品或合併錯誤）→ 購物車結帳顯示提示並阻擋，請回購物車完成；地址儲存 409／未知 → 鎖住地址與下單直到重新讀取成功；`AddressForm.vue` 抽出，地址頁與結帳頁共用。
- **修正**：結帳金額列改用 `sum-row`（原 `row` 與 Bootstrap 全域 `.row` 衝突，直接購買頁同樣受影響）。
- **測試**：`npm run build` 通過。瀏覽器實測（本機後端＋隔離 demo DB）：購物車無地址欄位；進結帳只有 GET；同頁新增與編輯地址；連點只送一筆；回應遺失 → 重新整理後恢復同一操作 → 重試 body 完全相同、只有一筆訂單、購物車清空、付款區在畫面內；別處改了購物車 → 送出前停下顯示新金額；舊 buy-now 網址轉址並直接購買（購物車不變）；訪客 → 註冊 → 登入 → 回結帳 → 無地址狀態 → 新增地址 → 下單；空購物車；sessionStorage 寫入失敗時不送出；訪客未合併時阻擋；導頁被攔時只出現「前往付款」；桌面與 375px 無橫向溢出。測試訂單皆已取消。
- **smoke**：`smoke_orders_browser.cjs` 改走「購物車 → 前往結帳 → 確認下單」並檢查進結帳頁不保留庫存；順手修正既有過時色碼斷言（`#15161a`）。Playwright smoke 本機未執行（交由 CI）。
- **Codex 唯讀審查 7 輪**：修正成功後仍可再下單、保存失敗仍送出、地址重讀失敗未鎖、訪客未合併無提示、放棄後數量未還原、409 重讀失敗狀態、換會員沿用前一位操作／地址等問題；最後一輪結論結帳邏輯無阻擋問題。
- **未做／下一步**：Flutter App 未改（仍用原 API，不受影響）；統一訂單頁（Phase 2）未開始。

## 2026-11-18：購物車數量 −／＋ 自動儲存

分支 `feat/cart-stepper`（commit 6f062c0）。`CustomerCart.vue` 拿掉「更新數量」按鈕，改成 −／＋ 步進器（也可直接輸入，Enter／離開欄位即送出）。

- 會員：停手 350ms 後送出；`pending` 只存已驗證數量，一次一筆 PUT 並帶整車版本，送出中再按的值等回應後用新版本接著送；正在輸入的草稿不被回應覆蓋。
- 409（庫存不足、別處改過）自動重讀一次並顯示原因，不重送；400 只還原該款；網路錯誤／未知結果鎖住直到「重新核對購物車」。有待送數量時結帳停用；離開頁面先等儲存完成（最多 8 秒，逾時詢問）。
- 訪客：寫本機，立即生效。
- 驗證：build 通過；瀏覽器實測連點、慢速回應期間輸入、超過庫存、送出中離頁、手機寬度。Codex 唯讀審查 3 輪，結論可 commit。`smoke_shopping_browser.cjs` 已改用新按鈕，但 Playwright smoke 未實際執行。

## 2026-11-18：直接購買改為「只買這一款」

分支 `feat/buy-now`（疊在 `feat/contact-only-login` 上，需搭配後端同名分支的 `POST /customer/orders/direct`）。

- 商品頁「直接購買」不再放進購物車，改導向 `/shop/buy-now?product=&sku=&qty=`（需登入；未登入由路由守衛導向登入，登入後回到這頁）。
- `BuyNow.vue`：顯示該款式、數量、金額與收件地址，「確認下單並前往付款」建立訂單後到 `/shop/orders?pay=<訂單ID>`，自動捲到該筆訂單的付款區（綠界／模擬）。未確認回應保留同一 requestId 重試。
- 訂單頁的捲動改用 `behavior:'instant'`（全站 CSS 是 smooth，預覽窗格不繪製時 smooth 不會執行）。
- 驗證：build 通過；瀏覽器實測未登入 → 登入頁 → 登入後回到直接購買頁（2 件、NT$1,040）→ 下單 → 訂單頁付款區在畫面內、伺服器購物車未變；已登入直接進確認頁。

## 2026-11-17：移除暱稱與帳號名稱顯示

分支 `feat/contact-only-login`，需與後端同名分支一起上線（後端關閉帳號名稱登入與暱稱 API）。

- 會員中心只顯示 Email（驗證狀態／重寄）與手機；移除「帳號：…」、「你好，暱稱」與暱稱表單；`updateCustomer` 移除。
- 頁首登入後顯示「會員中心」，不再顯示暱稱。
- smoke 腳本的合成會員全部改為手機＋Email 註冊並以 Email 登入；顧客 smoke 改為檢查會員中心沒有暱稱。smoke 未實跑（只做語法檢查）。

## 2026-11-17：綠界測試環境信用卡付款

分支 `feat/ecpay`（基於 `feat/customer-email-phone`，需與後端 `feat/ecpay`／V20 一起上線）。

- `src/api/payments.ts`：`startEcpayPayment`、`submitEcpay`（只允許 `https://payment-stage.ecpay.com.tw`，建立隱藏表單 POST）、`ecpayStatus`；付款 `provider` 可為 `ECPAY`。
- `MockPaymentPanel.vue`：標題改「付款」，分「信用卡（綠界測試環境）」與「付款模擬」兩區；未確認回應保留同一 requestId 重試（同 mock 規則）。
- `CustomerOrders.vue`：讀 `?ecpay=<訂單ID>`（ClientBackURL）→ 清掉 query、捲到該訂單、每 3 秒重讀最多 6 次等綠界伺服器通知；返回頁本身不改狀態。
- 訂單狀態文字 `已付款（模擬）`→`已付款`、`模擬付款時間`→`付款時間`（綠界與模擬共用），smoke 已同步。
- 驗證：`npm run build` 通過；瀏覽器實測見下方本輪紀錄。

## 2026-11-17：手機＋Email＋密碼註冊、Email 驗證、忘記密碼、FB／LINE 按鈕

分支 `feat/customer-email-phone`（接在 `feat/guest-cart` 之後）。**依賴後端 figura-api 同名分支的 V19 API；後端 PR 有 schema 變更，需作者受控切換後才能部署，兩個 PR 要一起上線。** 未動 `package-lock.json`、`src/assets/`。

- **註冊** `CustomerRegister.vue`：手機（TW +886）、Email、密碼，不需暱稱；重複 Email／手機顯示後端 409 訊息。註冊後導向登入並提示「驗證信已寄到你的 Email」。
- **登入** `CustomerLogin.vue`：「手機或 Email」＋密碼（舊帳號名稱仍可登入）、「忘記密碼？」連結。
- **新頁面**（公開路由）：`/shop/forgot-password`（不論 Email 是否註冊都顯示相同結果）、`/shop/reset-password`（token 讀出後立即從網址移除；新密碼兩次確認；成功後所有裝置登出）、`/shop/verify-email`（token 同樣立即移除）。這三頁不列入「登入後回原頁」。
- **會員中心**：帳號顯示 Email（舊帳號顯示帳號名稱）、Email 驗證狀態（已驗證／未驗證）與「重寄驗證信」、手機。
- **FB／LINE**：`SocialLogin.vue` 在註冊與登入頁顯示兩個圓形按鈕，**目前按下沒有任何動作**，待作者申請 Meta／LINE 金鑰後再接 OAuth。
- **員工後台**：通知頁下方新增「模擬信件」（`MockEmailPanel.vue`，需 `notifications.detail`），列出模擬寄出的驗證／重設信與一次性連結。
- **smoke**：`smoke_customer_browser.cjs` 註冊改填「手機號碼」「Email」，帳號以 Email 比對。
- **驗證**：`npm run build` 成功；本機（後端 V19、`MOCK_EMAIL_ENABLED=true`）瀏覽器端到端：註冊（Email 大寫、手機含空白皆正規化）、重複 Email／手機／錯誤手機格式訊息、FB 按鈕無動作、手機登入、會員中心未驗證→模擬信連結驗證→已驗證、同連結重用失敗、忘記密碼、重設後舊登入 401／舊密碼 401／新密碼 200。員工「模擬信件」以 API 驗證，後台畫面未目視確認。Playwright smoke 未跑。

---

## 2026-11-17：訪客購物車（結帳時才登入）

分支 `feat/guest-cart`。只改前端 `src/views/shop/`、`src/router/index.ts` 與兩支 smoke 腳本；後端、API 合約、`package-lock.json`、`src/assets/` 未動。

- **訪客購物車** `src/views/shop/guestCart.ts`：未登入時「加入購物車」存在 localStorage（`figura.guestCart.v1`，只存 skuId／productId／數量，不存價格；每款 ≤99、最多 30 款）。`/shop/cart` 改為公開路由：訪客看到這台裝置的購物車，價格與可售狀態取公開商品 API（下架款式標示且不計入預估小計），按「登入後結帳」才進登入頁。
- **登入後合併**：顧客登入（或在購物車頁偵測到已登入）時，把訪客款式逐款合併進本人伺服器購物車：每款先重讀整車，再以目前版本寫入「原數量＋訪客數量」（上限 99），成功才自訪客購物車移除。409 代表未生效，重讀後重試一次；400/404/422 視為款式不可購買並略過；回應未確認（網路／5xx）不自動重送，該款移出訪客購物車並提示顧客核對，其餘款式保留下次再合併。購物車頁顯示合併結果。
- **登入後回原頁**：需登入的頁面被導向登入時，router guard 把原路徑記在 sessionStorage（`figura.loginReturn.v1`，30 分鐘、限 `/shop/` 內），不放在網址上，所以 `/shop/login` 路徑不變。頁首「登入／註冊」也會記住目前頁面；註冊後再登入同樣回原頁。沒有記錄時：有合併到購物車就到購物車，否則到會員中心。
- **頁首購物車件數**：登入看伺服器購物車，未登入看訪客購物車；登出歸零。
- **smoke 更新**：`smoke_shopping_browser.cjs` 匿名 `/shop/cart` 由「導向登入」改為「顯示訪客購物車」（`guest-cart-empty`）；`smoke_preorder_orders_browser.cjs` 從預購結帳頁被導去登入後，改為驗證回到預購結帳頁（原為會員中心）。登入購物車的 testid（`cart-*`、`cart-subtotal`、`order-total`、`checkout-shipping`）與流程未改。
- **驗證**：`npm run build` 成功。本機瀏覽器確認：訪客加入 2 款（頁首件數 3）→ 購物車預估小計 → 「登入後結帳」→ 建立帳號 → 登入 → 合併到伺服器購物車並回到購物車；登出後再以訪客加入同款 → 從「我的訂單」被導去登入 → 登入後回到我的訂單、同款數量相加（2+1=3）；下架款式在訪客購物車標示且不計價；375px 無水平捲動。
- **未跑**：Playwright smoke（已更新的兩支也未執行）。
- **已知限制**：訪客購物車只在同一瀏覽器有效；跨裝置以登入後的伺服器購物車為準。
- **合併安全性（經 Codex 八輪審查後）**：Web Locks 串行跨分頁合併並在鎖內重讀；每款寫入前標記 pending（含目標會員），成功後只扣掉已處理件數；每款寫入前確認目前登入者仍是同一會員，否則停止；讀取失敗、409 原因不明或重試後仍衝突時保留品項並停止；結果未知的款式與未加入原因依會員保存在 `figura.guestCart.review.v2.<customerId>`，直到按「我已了解」。
- **已接受的限制**：瀏覽器沒有 Web Locks 時不保證跨分頁互斥；localStorage 無法寫入時，訪客購物車與合併紀錄只保留在記憶體（重新整理後消失）；合併紀錄的讀寫與清除不是交易，不同分頁極短時間內交錯時可能覆蓋。
- **密碼顯示切換**：新增 `src/components/PasswordField.vue`（眼睛按鈕切換顯示／隱藏，`aria-pressed`），用於顧客登入、顧客註冊、員工後台登入；`id`／`placeholder`／`class` 原樣傳給 input，smoke 的 `getByLabel('密碼')`、`getByPlaceholder('請輸入密碼')` 不受影響。
- **顧客登入錯誤訊息**：401 一律顯示「帳號或密碼不正確。」（原後端訊息「登入狀態無效」易誤解），不透露帳號是否存在或屬於其他身分。
- **前台不揭露後台入口**：移除商店頁尾的「員工入口」連結（改版前即存在）；前台頁面不再有任何 `/admin` 連結或員工／後台字樣。員工請直接以網址進入後台。

---

## 2026-11-16・AI 展示型錄首頁提示

- `src/views/shop/ShopHome.vue` 在首頁主標題下方顯示 AI 生成商品提示。提示條件是商品讀取成功、全量載入且所有公開商品的說明以 `AI 生成概念圖｜展示商品` 開頭。
- `npm run build` 通過，含 vue-tsc 和 Vite。瀏覽器驗證未標記型錄不顯示提示。AI 型錄在桌面及 390px 手機顯示提示，五頁共 95 張主圖可讀，系列篩選回傳 12 件。
- 本機 demo 透過商品、主圖、庫存及預購 API 上架 95 件 AI 生成商品、8 個新系列、30 件展示現貨與 64 個展示預購批次。舊型錄已下架封存，歷史資料保留。生成素材、提示詞、型錄與驗證放在後端忽略路徑 `work/figura-ai-catalog/`。
- `package-lock.json`、`src/assets/` 與 API 合約皆無異動。正式主機的資料更換及部署待後續處理。

---

## 2026-11-13：員工後台介面改版（B 熱血玩具屋）

分支 `feat/admin-redesign`（從 main 開出，與顧客商店改版 `feat/shop-redesign-hobby` 分開）。未動 `package-lock.json`、`src/assets/`、API 或後端。

- **完成**：
  - 新後台外框 `BaseLayout.vue`／`Sidebar.vue`／`Header.vue`：深藍側欄依「營運／商品／預購／系統」分組（仍由權限決定顯示哪些頁），頂列為麵包屑（一般文字，不是 heading，避免與各頁 h1 重複）與使用者選單（登出、前往商店）。992px 以下側欄改為抽屜。不再使用 Mantis `pc-*` 版型與 `pcoded.js`；刪除未使用的 `MobileHeader.vue`、`Footer.vue`（含 Mantis／Codedthemes 字樣）。
  - 版面為流動寬度（同 Bootstrap `container-fluid`），沿用 Bootstrap 斷點 576／768／992／1200／1400：992 以下側欄改抽屜、商品／訂單工作區改單欄；1400 以上列表欄固定 320–420px、詳情撐滿；預購批次卡片依寬度自動排列。
  - 主題樣式 `src/brand/admin-theme.css`（於 `main.ts` 在 Mantis CSS 之後載入），以 `.fg-admin` 為範圍覆蓋 Bootstrap 按鈕、卡片、表單、提示與 Element Plus 主色。
  - 工作首頁 `Main.vue` 改為儀表板：待出貨／待付款／待確認送達／預購保留中數字、待出貨訂單、開放中預購批次配額條、通知佇列。數字全部取自既有列表 API 的 `total`，且只呼叫目前使用者有權限的 API。
  - 員工登入頁 `Login.vue` 改為左右分欄；登入按鈕改為 `type="submit"`，**按 Enter 可登入**（原本不行）。
  - 各管理頁只換配色；商品與訂單列表加選取／hover 樣式與商品狀態標籤。
- **保留**：所有頁面邏輯、smoke 依賴的文字（`Figura 工作首頁`、`前往顧客入口 →`、側欄連結名稱、各頁 h1、登入 placeholder 與 `Login` 按鈕）未變。
- **移除的入口**：使用者選單不再連到 `/admin/user/info`（呼叫舊 `/api/admin/user/{username}` 回 403）與 `/admin/user/resetPassword`（未完成的占位頁）；路由本身保留。
- **驗證**：`npm run build` 成功。本機以 `shop_admin` 瀏覽器確認：登出／登入（含 Enter）、儀表板數字與批次、12 個管理頁都有標題且無水平捲動、商品列表選取、375px 手機抽屜選單。
- **未跑**：Playwright 員工 smoke（`scripts/smoke_*_browser.cjs`）本輪未執行，不能宣稱通過。
- **已知問題**：`index.html` 仍引用不存在的 `simplebar.min.js`（既有，非本次造成）。

---

## 2026-11-16：預購狀態、首頁輪播、批次詳情頁

分支 `feat/shop-redesign-hobby`（PR #7 追加 commit `1766bdc`、`18e7ac9`）。只改 `src/views/shop/`；未動 `package-lock.json`、`src/assets/`、API、後端或資料。

- **預購不看現貨庫存**：新增 `buyState()`（`useCatalog.ts`）。商品卡：僅預購顯示「預購中・截單日」、配額滿顯示「預購額滿」、現貨＋預購顯示「有庫存・另有預購」；只有現貨的商品維持「有庫存／暫無庫存」（inventory smoke 依賴）。商品頁：僅預購的商品隱藏現貨款式與購物車表單，改為預購說明與「選擇預購批次 ↓」，價格用批次價。
- **首頁主視覺輪播** `HeroCarousel.vue`：最多 4 個預購批次＋2 件現貨交錯；6 秒自動播放，滑鼠移入／鍵盤聚焦／分頁隱藏時暫停，暫停按鈕、上一張／下一張、指示點、觸控滑動；`prefers-reduced-motion` 不自動播放。圖片不延遲載入（`ProductCover` 新增 `eager`）。
- **預購入口改連商品頁**：首頁輪播、截單倒數卡與倒數列表連到 `/shop/products/<id>#batch-<batchId>`，商品頁渲染後捲到該批次並短暫標示；商品頁移除重複的「批次詳情」按鈕。
- **批次詳情頁** `/shop/preorders/:id` 重做：左商品圖、右批次條件（倒數、價格、截止／到貨／配額、預購下單、須知、批次說明）；「重新載入」改為小文字按鈕，讀取失敗時錯誤訊息也提供。保留 smoke 錨點（批次名稱 heading、`.preorder-cards` 內無圖片、「截止時間（台北）」、「預購下單」、「重新載入」）。批次列表頁未改。
- **驗證**：`npm run build` 成功；本機 demo（含另行匯入的真實公仔資料，只在本機 DB）以瀏覽器確認桌面與 375px：輪播自動／手動換張、商品卡狀態文字、僅預購商品頁、批次詳情頁，無水平捲動。
- **未跑**：Playwright smoke。預覽窗格隱藏時無法目視平滑捲動動畫（以瞬間捲動確認位置正確）。
- **注意**：本機 demo 的真實公仔圖片與價格取自第三方零售網站，只存在本機 DB／SeaweedFS 與 API repo 的 `work/`（已忽略），不在 Git，也不隨 CD 部署。

---

## 2026-11-12：顧客商店介面改版（B 熱血玩具屋）

分支 `feat/shop-redesign-hobby`。只改 `src/views/shop/`；未動 `package-lock.json`、`src/assets/`、API 合約、員工後台或後端。

- **完成**：顧客商店 `/shop` 全面改版為白底深藍＋黃／橘點綴的玩具店風格。
  - 新版型 `ShopLayout.vue`：公告列、Logo、大搜尋框、會員連結、深藍分類列（依實際商品類型產生）、購物保障列、頁尾、手機底部導覽。主題樣式全部以 `.shop-shell` 為範圍。
  - 新共用資料 `useCatalog.ts`：一次讀取公開商品與預購批次（各最多 20 頁）並快取 60 秒；**搜尋、篩選（現貨／預購、類型、作品、品牌、價格）、排序與分頁都在瀏覽器端**，因為公開 API 目前只支援分頁。
  - 新商品卡 `ProductCard.vue`（現貨／預購／售完標籤、截單日）；首頁改為主打預購、截單倒數、最新上架分頁、依作品逛；商品列表加篩選側欄並同步到網址 query；商品頁加款式卡片、數量步進、該商品的開放預購批次區塊與相關商品；購物車改為商品列＋右側訂單摘要。
  - 其他顧客頁（登入、註冊、訂單、預購、地址、付款面板）只換成新配色，邏輯未變。
- **保留**：購物車、下單、付款、預購的程式邏輯與 smoke 腳本使用的可及名稱／`data-testid` 均未改（加入購物車、加入數量、款式 radio、有庫存／暫無庫存、cart-subtotal、order-total、確認下單，保留庫存 等）。相關商品卡不顯示庫存文字，避免與主商品的「有庫存」重複造成 Playwright strict mode 衝突。
- **smoke 相容補正**：首頁保留含「讓喜歡的角色」的 h1（customer／catalog smoke 以此判斷商店入口）；商品頁品牌／作品／類型標籤列帶 `.eyebrow`（masters smoke 讀取作品名稱）。
- **驗證**：`npm run build`（vue-tsc＋Vite）成功。本機 Docker demo（全新 figura_shop_demo、虛構 10 件商品與 4 個開放批次）以瀏覽器手動確認：桌面與 375px 手機的首頁、列表（類型篩選、關鍵字搜尋）、商品頁（款式、數量、預購區塊）、加入購物車→購物車小計與地址、預購情報頁；手機無水平捲動。
- **未跑**：Playwright 瀏覽器 smoke 腳本（`scripts/smoke_*_browser.cjs`）本輪未執行，不能宣稱通過。
- **已知問題**：`index.html` 原本就引用 `/src/assets/js/plugins/simplebar.min.js`，production build 下 404（非本次造成，未修改）。商品只有一張主圖；熱門排行、原價／折扣需後端資料，未實作。
- **下一步**：跑顧客相關 Playwright smoke；若商品數成長，後端公開 API 需加搜尋／篩選參數（mapper XML 屬 CD 受保護路徑，需先受控切換）。

---

## 2026-11-08：自動更新端到端驗證（ELPSY Shop（前端））

本次只增加此交接段落；不變更應用邏輯、資料庫、帳號、映像 recipe、CI 或部署契約。

- 目的：驗證 Atlas／Encore CD 恢復與主機讀取憑證換新後，正常 PR → 原完整 CI → merge → 私人 GHCR 發布 → Ubuntu 主機自然排程部署的完整鏈仍可用。
- 無可見內容變更；以主機實際部署來源 SHA 等於本次 main 作為判定。
- 主機私人部署完成後，再確認 Funnel 公開唯讀版自動跟隨新部署版本重建。
- 未完成上述實測前，不以本段文件或映像發布宣稱自動更新 PASS；結果保存於 server-management 私人交接。

---

## 2026-10-20：Shop 首次主機 CD PASS／配對自然更新驗證

- 測試標記：SHOP-CD-VERIFY-20261020-A。本次只新增交接段落，保留完整歷史，不修改業務、schema、帳號、資料、前後端 API 或發布 recipe。
- 已完成：主機 root shop-first-1792508954444032339／SHA256 02b32c967de74fcf2368fc3e48c0b67d43ca884b4db15a4654bc4d9e8828a3fd FIRST_CD_COMPLETE/PASS；原 Web6f2bc38c／API3ba73a1a 已成對部署，actual OCI／來源與兩個固定 digest 一致。
- 資料保護：fresh 加密備份/check/NAS copy、MySQL45表完整隔離還原、Redis/Seaweed bytes、真 Web/API old→new 與故障回舊全 PASS；正式 DB/Volume 不回灌、不 clean/seed。其他四站252探測0失敗，實際版本與掛載保留，正式資料未初始化。
- 本輪實測：主機匿名瀏覽器手機/桌面8項 PASS；主機 CD 工具114項離線及回歸 PASS。原來源 Hosted CI/Private 發布已成功，沒有重新執行。這些不冒充下一個來源的自然更新結果或完整商務E2E。
- 重要範圍：首次 CD 不等於 AUTO-CD；這次 Web/API 兩repo各走正常 docs PR、原完整 CI 與 Private GHCR，合併後須等兩者新main發布都就緒，才由既有 Ubuntu timer 配對更新。尚未通過的此 head/main CI、私有新digest、自然交易與actual OCI不得先標 PASS。
- 下一步：兩個 PR 原 CI 全 PASS 後再相鄰正常合併，不 force 或跳檢查；驗 main→CI→GHCR→自然 CD→新root metadata＋完成journal/資料指紋/其他四不變。完整 Shop AUTO PASS 後接續Encore。
- 保留：MySQL/Redis/Seaweed、網站Cookie/CSRF、App /ELPSY/api 別名及原資料契約，Flutter App不在本次；沒有真金流/物流/通知、Funnel、網路/SSH/UFW/Tailscale/NAS修改或新Token。完整主機證據見 server-management，不將舊來源歷史改成目前版本。


更新：2026-10-08。独立Shop_app顧客App完成Android模擬器原生核心驗收與可安裝測試APK，準備iOS／商家簽章。網站仍在本倉庫，員工後台與現貨／整筆預購MVP不搬移；共用shop_bak_ap後端V18，原網站/api/customer Cookie/CSRF不變。

本輪起始main：1e282a8a713657e684523cec4ab09d23ed4df9c5；後端92213e2ca8332ebfe7bbe50774b4ce5bcaa2badb；App a0418a1ed31b3614808ee87f0841003a144f3d21。先fetch／遠端交接／AGENTS／status/log/diff／ff-only。本倉庫本輪只更新交接／進度與證據，Vue產品程式未變更。

第一版App與原生Bearer入口、網站原回歸見[2026-10-07歷史交接](verification/customer-app-handoff-2026-10-07.md)。現貨／整筆預購與V18詳細見[預購履約歷史交接](verification/preorder-fulfillment-handoff-2026-10-07.md)。

## 本輪驗證與限制

Android29 模擬器使用真 NativeStore／AndroidKeyStore 與本後端，核心4階段通過（冷啟動與輪替、已提交回覆遺失的原 UUID/body 重試同一單、ACK後GET503、版本寫入只讀核對與owner隔離）。最終產品入口 debug APK 0.1.1+2 的手動 UI／生命週期8項通過。完整 UI 自動化被 System UI ANR／UiAutomator45秒逾時阻擋；Skia 背景返回黑畫面未通過，預設renderer短暫黑畫面後恢復。實體手機、硬體儲存及效能仍未驗收。

本輪後端完整 mvn package **262項：260通過、2既有fixture skip、0failure/error**，原生真HTTP **19通過**，DB **39項invariant全0**、history18，V1–V18 bytes不變；Vue production build（vue-tsc／Vite）成功。後端及Vue本輪沒有產品程式變更。前輪 Dart live1、browser11、網站HTTP153及API故障10屬歷史證據，本輪未重跑，不能寫成裝置測試結果。

安全證據：[customer-app-device-2026-10-08.json](verification/customer-app-device-2026-10-08.json)。詳[App本輪交接](https://github.com/jackteng-dev/Shop_app/blob/main/docs/HANDOFF.md)、[USB安裝與iOS／正式簽章步驟](https://github.com/jackteng-dev/Shop_app/blob/main/docs/DEVICE_ACCEPTANCE.md)。

## 下一步與保存

Android 測試APK在私人 Shop_app 草稿版本 tag v0.1.1-device-test；只連 localhost9090，需使用者電腦自己的 demo 與 USB adb reverse，不是正式部署。正式Android商家簽章條件設定及iOS own-app Keychain entitlement已準備；完整設定以拋棄式開發key驗過，不是商家正式簽章。iOS只有靜態plist／設定檢查，Linux未做Xcode建置。

下一步實體Android預設renderer／Keystore／背景／斷網／更新驗收，以及Mac/Xcode、Apple Team、HTTPS API下的iOS／Keychain驗證。正式部署、簽章／平台帳號、真provider、會員安全及營運另列待驗；整筆預購MVP已完成，訂金尾款／延期／部分退款仍選擇性擴充。

只用全新自有 elpsy-app-device-20261008 scope；封存自己1商品／關閉1批次，停止自有API／controller／模擬器，移除3容器／2 volumes／network，核對23306／27379／28333／29092／29102關閉。未改原DB、其他作品或寄真人訊息。私人fixture／SDK／日誌／截圖不進Git。三倉庫各自main提交／推送，不force，核對實際遠端與乾淨status。

交付補充：原雲端APK上傳端點401，改以手動GitHub Actions建置成功並附到私人草稿。[下載](https://github.com/jackteng-dev/Shop_app/releases/tag/untagged-2e7d99bc1f7c451ca04d)／[建置](https://github.com/jackteng-dev/Shop_app/actions/runs/37712548885)；實際交付SHA256 `4ac11c22115f0c073b91247f8fe1e42e26aef18fa1a07b0bc447f320899f06d1`，180297725 bytes，下載雜湊／開發簽章／code2／3 ABIs已核對。原生核心及手动UI證據屬原雲端APK；CI重新建置檔尚未跑裝置驗收，簽章亦不同，不能合併宣稱同檔驗證。
