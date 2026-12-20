# 日序 Daylist

## 1.12.0 PM 專案工作台

新增專案健康度儀表板（RAG 紅黃綠燈與中英文狀態摘要）、延期次數（Slip Count）自動追蹤與警示（手動改期、批次順延與匯入更新皆自動紀錄）、卡關標記（Blocker）與升級語氣中英文催信、未來 14 天交期時間軸（標記交期密集日）、會議多行快速拆解、會議分享模式（`Ctrl+Shift+P` 隱藏個人清單與角色）、多維度篩選（專案 × 負責人 × 狀態）、開會檢核視圖，以及依專案篩選並依狀態上色的 Excel Action Item Tracker 匯出。

## 1.11.0 工作日排程、批次整理、負責人彙整、深色模式與標準解除安裝

新增每個工作日重複與工作日延後選項、Windows 原生通知直接「延後 15 分／標記完成」按鈕、獨立輕量快速輸入列（`Ctrl+Shift+Space`）、非上班時段勿擾與每日晨間摘要、依負責人／專案彙整與中英文合併催信、批次整理與逾期一鍵順延、深色／淺色／跟隨系統主題、刪除 6 秒復原 Toast 與 7 天回收桶、週報清單／區間／Markdown／表格格式、任務連結或本機路徑捷徑，以及標準 Windows `Uninstall.exe` 解除安裝程式（移除時可保留個人待辦資料）。

## 1.10.3 穩定性修復與 Windows 資源優化

修正桌面提醒 `sent` 污染與 `nag` 補發、開始功能表捷徑容錯、安裝期 `started.ok` 阻塞、可攜版自動啟動路徑、`render-process-gone` 重載上限、雙重對話框衝突、自然語言時間解析（支援「兩點」與 12 點邊界）、簽章與原子化開發憑證初始化，並加入停用硬體加速、SQLite `TRUNCATE`/預編譯、事件驅動排程、通知物件自動清理、語系檔精簡及安裝目錄與快照自動清理。

## 1.10.2 Windows 簽章

以 [簽章發行流程](docs/windows-signing.md) 建置，選擇 dev、company 或 commercial。驗證通過的檔案放在 releases 下的獨立版本目錄。自簽版只供測試，未取得公司或公開發行信任。

## 1.10 夥伴小屋

點首頁角色查看六位夥伴、裝備、每日任務與徽章。完成 12、24 項時自動進化為森翼、星耀，亦可手動選回已解鎖型態。裝備可單件穿戴或恢復等級自動搭配。三項每日任務按裝置當地日期重設，累積獎勵依保留的完成紀錄計算。沒有完成日期的舊任務只計入總數。取消完成或刪除紀錄可能使獎勵重新鎖定。角色、進化與穿戴偏好隨 JSON 備份保存。

## 1.9 選擇夥伴

點首頁角色即可選用小狐、小貓、熊貓或小兔。四種角色從第一級就能自由切換，共用經驗值和配件。選擇會保存在本機，也會隨 JSON 備份還原。首次使用預設為小狐。

## 1.8 湖畔小狐

Windows 桌面版和網頁版首頁可點小狐查看成長。所有清單的已完成待辦每項 10 XP，每 3 項升一級。綠巾、星徽、皇冠分別於第 3、6、9 項解鎖，之後等級繼續增加。已完成的舊資料及匯入資料都納入計算。取消完成或刪除完成紀錄會降低進度。子任務不另計分。執行 `node tests/growth-ui.js` 驗證 Chromium 和 WebKit。

## 1.7 Windows 離線安裝與直接更新

執行 `Daylist-Setup.exe`，依提示安裝或更新。若 V1.6 仍在執行，請儲存工作、從系統匣結束日序，再按「重試」。資料位置與格式不變，安裝前自動建立快照。請由開始功能表啟動新版。詳見 [升級說明](Windows.txt)。此版本未簽章，沒有線上更新服務。

## 1.6 Copilot 匯入中心

[Windows 操作與升級說明](Windows.txt) ｜ [Excel 範例](Daylist-Example.xlsx) ｜ [原生預覽版](native/README.md)

| 功能 | Windows EXE、PWA | Flutter 預覽版 |
| --- | --- | --- |
| 提示詞、表格預覽、選取與確認更新 | 支援 | 支援 |
| Excel 匯入及匯出、CSV / TSV 匯入 | 支援 | 支援 |
| 直接讀取 MSG、EML、ICS | 支援 | 請先轉成表格 |
| 公司模式 | Windows 預設開啟，PWA 可選 | 預設開啟 |
| 本機通知 | Windows 可用，PWA 需要伺服器 | 需實機驗證 |

1. 在日序複製提示詞，到公司允許的 Outlook Copilot 取得表格。切回日序後按 Ctrl + Shift + V，或在匯入中心手動貼上。這個快捷鍵只在日序前景生效。日序不會自動掃描信箱，也不會自動把內容貼給 Copilot。
2. 支援七個欄位 Project、Action Item、Owner、Deadline、Priority、Status、Next Step。Action Item 必填，日期格式使用 YYYY-MM-DD 或 YYYY-MM-DD HH:mm，單純日期採當地 17:00。Excel 使用第一張工作表。標為已完成的項目預設跳過。
3. 同名同專案或有對應郵件、會議識別碼的項目預設不勾選。已完成任務不重開。明確選更新時，會沿用舊 ID、追蹤紀錄及子任務。若套用提醒，原有三階段會依匯入期限重設。
4. Windows 和 Flutter 預設關閉日序的外部 AI 與語音連線。Flutter 公司模式也停用伺服器同步。PWA 如已啟用推播，需先連線取消推播才可開啟公司模式。此模式不會清除先前已傳送的資料，請按公司規範管理匯入與備份。
5. Git 標籤 v1.12.0。使用 npm ci 安裝開發套件，npm run build:office 重新產生本機 Office 工具及授權清單。npm test 跑資料與排程測試，啟動 npm start 後另開終端執行 npm run e2e。設定 ELECTRON_PATH 後可執行 node tests/electron-office.js，在隔離的資料夾驗證 Electron。Windows 封裝請按下方 build.py 流程。

## 1.5 工程版本

- [Windows 過渡版](Windows.txt) 保留既有功能，增加 SQLite、自動遷移、每日快照、到期喚醒、快捷鍵、置頂小視窗和閒置時釋放介面。已封裝的 ZIP 為此版本。
- [Flutter 原生預覽版](native/README.md) 提供 Windows 與 iOS 共用的待辦、語音、SQLite、原生通知、選用的私有同步和 AI 草稿。Flutter 專案與原版的資料透過 JSON 交換。建置流程在 .github/workflows/native.yml。
- 本機 Git 主分支為 main。v1.4.0 保留原版，v1.5.0-preview.1 是先前的預覽快照。使用 git log --oneline --decorate 查看變更。資料庫、個人設定、相依套件及編譯檔不入庫。Git 歷史無法還原待辦，請另存 JSON。
- 自架同步只供 Flutter 預覽版手動操作。不會自動傳輸既有待辦。

## 既有網頁版

繁體中文待辦清單，採用可安裝的 PWA。每個瀏覽器或主畫面應用程式獨立儲存待辦、分類、常用範本和提醒時間。沒有帳號，也沒有跨裝置同步。建議先安裝，再於安裝好的應用程式內輸入資料。

## 1.4 工作管理功能

Windows 與網頁版共用 [工作流程說明](Windows.txt)。既有清單與三階段提醒可沿用，Windows 安裝版升級會自動建立復原快照。網頁版需一起更新伺服器與前端，重新啟動時會自動補上 SQLite 的持續提醒欄位。正式部署請先備份資料卷。

- 每日優先事項會自動顯示在主畫面，可關閉至隔天。摘要與催信使用本機規則。週報有中英標題，保留任務原文。語音時間辨識適用於同一天、今天／明天／後天、上午／下午整點、半點或數字分鐘；其他說法請手動確認。
- 最後一個非空提醒視為期限。持續提醒預設關閉，啟用後每 10 分鐘重發，直至確認、延後、停用或完成。確認追提醒不取消原有未來階段。延後會新排一個獨立時間。若有下次追蹤也會獨立通知。瀏覽器需連線才能同步變更，舊排程可能在離線期間繼續。
- 等待滿三天提示考慮升級處理。收到回覆只停止等待，不會強制完成整個任務。重複任務完成後建立下一期，子任務、追蹤記錄與延後時間會重設，月底盡量保留原日期。先移除下一期才可還原已完成的上一期。
- JSON 備份包含清單、工作內容與範本，還原上限 4 MB，取代目標裝置內容並沿用當地通知設定。未提供自動雙向同步。
- 測試可執行 `npm test`，啟動伺服器後執行 `npm run e2e`。涉及通知、語音與桌面介面橋接的測試使用模擬資料。

## Windows 離線桌面版

解壓 Daylist-Windows-x64.zip，保留整個 Daylist 資料夾，雙擊 Daylist.exe 即可開啟，無須安裝 Node.js。詳見 Windows.txt。桌面版和網頁版使用獨立的本機資料，沒有自動轉移。以下分步建置的桌面版沒有簽章。只有網頁版使用下方的伺服器與 Web Push。

從原始碼封裝時請執行 `npm install --prefix desktop`，下載 [Electron 45.8.2 Windows x64](https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip)，在專案根目錄執行 `python3 desktop/build.py electron-v45.8.2-win32-x64.zip`。建置腳本會確認執行環境壓縮檔的 SHA-256、加入圖示與版本資訊，再輸出 Windows ZIP。安裝 NSIS 3 後執行 `python3 desktop/setup.py` 產生單檔安裝程式，再執行 `python3 tests/setup.py` 驗證 CRC 和所有檔案內容。設定 ELECTRON_PATH 與 TEST_UPGRADE=1 後執行 `node tests/electron-office.js` 可使用 Git v1.6.0 的儲存模組驗證升級。

## Windows 本機使用網頁版

1. 解壓縮到可寫入的資料夾，安裝 [Node.js 24 或更新版本](https://nodejs.org/)。
2. 雙擊 Start-Windows.cmd。第一次需連網下載相依套件。若沒有自動開啟，請用 Edge 前往 http://127.0.0.1:3000 。也可以在專案資料夾執行 `npm ci --omit=dev` 和 `npm start`。
3. 可從 Edge 網址列或應用程式選單安裝。按右上角鈴鐺，選「啟用通知」並允許權限。請確認 Windows 系統通知已開啟。
4. 本機模式需保持命令視窗執行、電腦開機且連網。若希望電腦關機時排程仍運作，請使用下方 HTTPS 部署方式。請固定使用同一網址和瀏覽器。

## Windows 和 iPhone 使用同一個網站

本機網址只限執行伺服器的電腦。要在 iPhone 安裝，需使用可信任的 HTTPS 網址。已附 Docker Compose 設定，需一台持續運作、安裝 Docker Compose 的主機和可用網域。

1. 將網域指向主機，開放 TCP 80、443，將專案解壓到主機。
2. 在 compose.yaml 旁建立 .env，將以下兩行換成自己的網域與聯絡信箱。

```
DOMAIN=todo.example.com
EMAIL=owner@example.com
```

3. 執行 `docker compose up -d --build`，使用 `docker compose logs gateway` 確認 Caddy 已取得憑證。請保留 reminders 資料卷，內含 SQLite 排程與推播金鑰。
4. iOS 16.4 以上使用 Safari 前往部署的 HTTPS 網址，點分享 → 加入主畫面。如有「以網頁 App 打開」請啟用。從主畫面開啟日序，點右上鈴鐺授權。Windows 則使用 Edge 前往相同網址安裝。兩台需分別設定待辦和授權。
5. 這份部署設定供個人測試，未提供登入或流量限制。任何能連線的人都能為自己的裝置提交排程。長期對外服務前請在閘道限制存取和請求頻率，並保護主機及資料卷。勿在公開目錄放置資料庫或金鑰。

## 操作及驗收

- 點麥克風說出待辦，校對後按「加入」。語音辨識使用 zh-TW，可能透過瀏覽器供應商處理。若無法使用，點輸入欄後按 Windows 鍵 + H，或點 iPhone 鍵盤上的聽寫鍵。
- 「我的清單」旁的 ＋ 可新增、改名與移除空分類。手機請先開左上選單。「常用」旁的鉛筆可修改範本。點範本會直接加入一項待辦，套用目前選取的清單與提醒。
- 輸入名稱，點「設定提醒」，依序挑選最多三個未來日期與時間，按「套用」再按「加入」。點任務可修改或刪除。勾選完成後取消剩餘排程，還原只重排未來的提醒。
- 實機驗收可先設定 2、4、6 分鐘後的三次提醒，關閉應用程式並保持網路連線，檢查是否依序收到。再建第二項，收到第一次通知後連線勾選完成，確認後兩次取消。啟用通知時的測試訊息只驗證本機顯示權限。
- 若未收到通知，檢查系統專注模式、通知權限、伺服器與網路，再點「同步並測試」。推播經由平台發送，時間可能延遲。已交付平台的訊息無法撤回。

## 資料與限制

首次成功載入後可離線編輯。離線期間舊排程可能照常送出，新提醒須於時間到達前重新連線並開啟日序同步。清除網站資料前請先在連線狀態停用通知，以撤銷排程。清除網站資料會移除本機待辦。

開啟通知後，伺服器保存訂閱、待送提醒文字、識別碼和時間。資料庫未另行加密。每裝置最多 1500 個待發提醒。排程每 5 秒檢查，暫時失敗隔 1 分鐘重試，逾期超過 1 小時捨棄。請勿用於要求準時送達的關鍵提醒。

## 開發測試

執行 `npm ci`、`npx playwright install chromium webkit`、`npm test`。啟動 `npm start` 後另開終端執行 `npm run e2e`。測試使用模擬語音與推播訂閱，無法取代實機驗收。圖示授權見 Lucide-LICENSE。

平台說明見 [Apple WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)、[Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/notifications-badges) 和 [MDN 語音辨識](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)。
