# 日序 Flutter 原生預覽版

這是 Windows 和 iOS 共用的開發分支程式碼。根目錄的 Windows ZIP 是可獨立執行的 Electron 過渡版。兩者資料目錄不同，首次轉移請從舊版「每日摘要」匯出 JSON，在 Flutter「通知與備份」匯入。確認資料及提醒後，請退出舊版並停用舊版的登入自啟以免重複通知。

## 1.6 更新

公司模式預設開啟，在「通知與備份」調整。開啟時不啟動語音辨識、外部 AI 或伺服器同步。離線通知可正常設定。選「Copilot 匯入」複製提示詞，再貼回 Markdown、CSV 或 TSV 回覆。Windows 前景可按 Ctrl + Shift + V。支援 Excel 第一張工作表讀取與七欄匯出，檔案拖放限支援拖放的平台。每次選取一個檔案。只有日期時使用當地 17:00，未知填 TBD。預覽可修改欄位、選擇是否覆寫舊任務和套用三階段。MSG、EML 和 ICS 可用 Windows EXE 或網頁版匯入後轉 Excel 或 JSON。

## 本機開發

使用 Flutter 3.50.3、Dart 3.14.3，從本目錄執行以下指令。請保留 pubspec.lock。

```sh
flutter pub get --enforce-lockfile
flutter analyze --no-pub
flutter test --no-pub
```

Windows 建置機需有 Visual Studio 的 C++ 桌面工具、Windows SDK 和可下載原生依賴的網路。使用 `flutter build windows --release`。散布時保留 build/windows/x64/runner/Release 完整目錄，驗證目標電腦的 VC++ 執行環境。現有版本沒有簽章或商店安裝器。

iOS 須在有完整 Xcode 的 Mac 執行 `flutter build ios --release --no-codesign` 驗證編譯。之後在 Runner 工作區選擇開發團隊和自己的 Bundle ID。預設 app.daylist.daylist 僅供開發。先完成實機驗收、簽署、隱私揭露和 TestFlight，再考慮送審。GitHub Actions 的 native.yml 只產出未簽章測試檔，不會上傳商店。

## 操作

- 「加入」會先顯示草稿，可修改提醒、負責人、重要性、追蹤、重複週期、子任務。文字及語音可辨認「明天下午三點請 Kevin 確認 BMC，早上九點先提醒」。聽寫可能使用系統提供的線上服務。AI 草稿預設未啟用。
- Windows 系統匣有快速新增、置頂小視窗和結束。Ctrl + Shift + Space 可快速輸入。Windows 版使用下一次到期的計時器，完全離開時無法通知。請在設定開啟本機通知並測試。
- iOS 以當下的時區解讀輸入，按絕對時間預排最近 64 次本機通知。每次持續追提醒預排四次，每次回到前景重新整理。長時間不開啟可能無法收到未排入的提醒。完成後才建立下一期。
- SQLite 儲存完整工作狀態與最近 14 個有寫入的日期快照，原始碼在 lib/planner.dart。設定和同步版本獨立於匯出的資料。備份、同步內容及快照包含工作文字，未加密。還原是覆蓋操作，請先匯出。
- 支援既有範本、分類、子任務、週報與追蹤紀錄。部分管理介面仍在移植，例如自訂提醒組合可從原版匯入，尚未提供原生編輯器。介面文案目前為繁中。主題跟隨系統。

## 選用的跨裝置同步

伺服器預設關閉 /sync。沿用根目錄的 HTTPS 部署，在伺服器端以 DAYLIST_USERS 環境變數配置 JSON 物件，每一個帳號對應一個獨立隨機金鑰。帳號可用 1 到 48 個英數、點、底線或連字號，金鑰至少 32 字元。可在主機用下列命令產生一組設定，妥善保管輸出，不要放入 Git。

```sh
node -e "console.log(JSON.stringify({owner:require('node:crypto').randomBytes(32).toString('hex')}))"
```

在 Flutter 側欄選「跨裝置同步」，填入 https://你的網域/sync、帳號和金鑰。第一台上傳，第二台先備份本機再下載。修改後手動上傳，另一台再下載。若其他裝置先寫入，伺服器以 409 拒絕覆蓋。此時請先另存本機 JSON，下載遠端副本，再手動整合差異。此版本未提供背景雙向合併、公開註冊、找回密碼或訂閱管理。同步資料位於伺服器 DATA_DIR/sync.sqlite。請限制主機存取、請求頻率及備份權限，金鑰失效時請在伺服器更換並重啟服務。

## 選用的 AI 草稿

指定相容 Chat Completions 的完整 HTTPS 網址，或 Windows 上的本機回環網址，例如 http://127.0.0.1:1234/v1/chat/completions。輸入模型名稱及該服務要求的金鑰。只在點選「送出並解析」後提交輸入框文字和本機時間，模型結果先供人工確認。網址與模型名稱會記住，金鑰不會寫入設定。不應把公司機密送給未獲授權的服務。未附模型、雲端額度或已部署的服務。

## 發行前驗收

1. Windows 與 iPhone 分別測試語音授權、拒絕權限、三階段測試提醒、通知點擊、離線編輯、更新及取消。
2. Windows 測試系統匣、登入、快捷鍵衝突、睡眠喚醒、第二次啟動與空閒記憶體。iOS 測試鎖定畫面、時區變更及通知排程上限。
3. 比對舊版 JSON 匯入前後的筆數、時間、中文名稱與子任務。測試同步版本衝突和復原。
4. 實測啟動時間與記憶體後再判斷是否達到效能目標。尚未取得以上兩種原生裝置的測量結果。
