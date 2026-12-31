# Daylist Windows 簽章發行

在專案根目錄執行。準備 Python 3.9 以上、Node 24、NSIS 3、已核對雜湊的 Electron 45.8.2 win32-x64 ZIP，並執行 `npm install --prefix desktop`。下列範例假設執行環境的 Python 3 指令是 python，macOS 可改用 python3。

## 開發用自簽

開發簽署主機使用 macOS、OpenSSL 3 以上與 osslsigncode 2.16。首次設定才執行 `python3 desktop/dev_identity.py init`，已有身分時拒絕覆寫。自 1.10.2 起沿用同一張 10 年測試憑證。加密私鑰和公開憑證存放於 `~/Library/Application Support/DaylistSigning`，密碼在登入鑰匙圈的 Daylist.Windows.DevSigning 項目。只將公開憑證放進發行資料夾，不自動安裝信任。換機前須妥善備份加密私鑰及其對應的鑰匙圈項目，單靠 Git 或公開憑證無法復原。

```sh
python3 desktop/dev_identity.py
python3 desktop/release.py dev electron-v45.8.2-win32-x64.zip
```

第一行列出有效日期及 SHA-256 指紋。執行檢查或建置時，剩餘 90 天內會在終端顯示警告，過期則停止。此提醒只在開發端顯示。每次建置使用 DigiCert RFC 3161 服務為主程式與安裝檔加蓋時間戳。可用 DAYLIST_TIMESTAMP_URL 指定其他服務。時間戳失敗會停止，僅離線測試可明確加上 `--offline`，輸出另存 dev-offline。正式模式拒絕此選項。自簽驗證僅代表產物符合指定的開發憑證，公司部署和公開發行仍應使用正式模式。

## 公司與商業簽章

在已授權的 Windows 簽章主機執行，確保 Windows SDK 的 signtool.exe、powershell.exe、makensis.exe 在 PATH。由 IT 或簽章服務管理員提供可在 Windows 個人存放區中使用的程式碼簽章憑證和 RFC 3161 時間戳服務。私鑰可由已整合 Windows 的硬體或金鑰提供者保管。未整合 Windows 存放區的雲端專用簽章 API 需要另行串接。

```powershell
$env:DAYLIST_STORE = 'CurrentUser'
$env:DAYLIST_CERT_SHA1 = '<指定憑證的 40 位十六進位指紋>'
$env:DAYLIST_TIMESTAMP_URL = '<核准的 RFC 3161 服務網址>'
python desktop/release.py company electron-v45.8.2-win32-x64.zip
```

商業發行將 company 改成 commercial，選用公開信任的商業憑證及對應時間戳服務。電腦層級的個人存放區使用 LocalMachine。兩種模式共用 SignTool，模式名稱用於區隔產物，實際信任範圍取決於指定憑證和目標裝置政策。建置主機的信任結果無法替代目標客戶端驗收。不要把私鑰、權杖或密碼寫進專案或提交 Git。

## 發行閘門

1. 驗證 Electron 雜湊，套用應用程式圖示與版本，簽署並驗證 Daylist.exe，再驗證 ZIP 中解出的執行檔。
2. 編譯 NSIS，核對 CRC 和內容，簽署並驗證 Daylist-Setup.exe，再次比對封裝內容。正式模式使用 SHA-256 與時間戳，SHA-1 指紋只用來選擇憑證。SignTool 回傳警告或錯誤、憑證不符或時間戳缺失即停止。
3. 成功才產生 releases/版本-模式 資料夾、release.json 和 SHA256SUMS.txt。已存在同名資料夾時先歸檔，避免覆蓋。發布前核對指紋與預期發行者。雜湊清單供校驗，不能取代獨立信任來源。
4. 每次透過 `desktop/release.py` 發布成功後，依 release.json 的版本號在專案根目錄建立帶版號的安裝檔與校驗檔（例如 `Daylist-Setup-1.23.0.exe`、`Daylist-Setup-1.23.0.sha256`），保留其他版本，並同步更新 `Daylist-Setup.exe` 和 `Daylist-Setup.sha256`。各簽章模式共用這個位置，以最後成功發布的版本為準。可執行 `shasum -a 256 -c Daylist-Setup.sha256` 驗證。若安裝檔被占用，請關閉安裝程式後從已驗證的版本目錄重新同步。
5. 驗收時在 Windows 對安裝檔與安裝後的主程式各執行 `signtool verify /pa /tw /v 檔名`，適用於有時間戳的正式版本。另測試企業政策、更新、啟動、通知與資料保留。EXE 簽章不會單獨保護解壓後的外部 JS，對外優先提供已簽章安裝程式。

`python tests/signing.py` 測試正式參數和失敗處理，採模擬命令。個別執行 build.py 或 setup.py 只會產生未簽章開發檔，正式發行請使用 release.py。

參見 [Microsoft SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) 與 [SmartScreen 信譽說明](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)。
