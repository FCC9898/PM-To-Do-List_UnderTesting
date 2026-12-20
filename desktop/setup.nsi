Unicode true
!include "WordFunc.nsh"
!include "x64.nsh"
!define KEY "Software\Daylist\Desktop"
Name "日序 Daylist ${VERSION}"
OutFile "${OUTPUT}"
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor zlib
CRCCheck force
Icon "${ICON}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Daylist"
VIAddVersionKey "FileDescription" "日序 Daylist 安裝及更新"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Daylist"
Page instfiles
LoadLanguageFile "${NSISDIR}/Contrib/Language files/TradChinese.nlf"
AutoCloseWindow true
Var mutex
; Only consider a direct child of our local install root with the expected files.
!macro CheckDir DIR FAIL
 StrCpy $7 "$LOCALAPPDATA\Programs\Daylist\"
 StrLen $8 $7
 StrCpy $9 "${DIR}" $8
 StrCmp $9 $7 0 ${FAIL}
 StrCpy $9 "${DIR}" "" $8
 StrCmp $9 "" ${FAIL}
 StrCmp $9 "." ${FAIL}
 StrCmp $9 ".." ${FAIL}
 ${DoWhile} $9 != ""
  StrCpy $8 $9 1
  StrCmp $8 "\" ${FAIL}
  StrCmp $8 "/" ${FAIL}
  StrCmp $8 ":" ${FAIL}
  StrCpy $9 $9 "" 1
 ${Loop}
 IfFileExists "${DIR}\Daylist.exe" 0 ${FAIL}
 IfFileExists "${DIR}\resources\app\package.json" 0 ${FAIL}
!macroend
Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_OK "此版本需要 64 位元 Windows。"
  Abort
 ${EndIf}
 System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\DaylistSetup")p.r0 ?e'
 Pop $1
 StrCpy $mutex $0
 StrCmp $1 183 quit
 ReadRegStr $0 HKCU "${KEY}" "Version"
 StrCmp $0 "" detect
 ${VersionCompare} "$0" "${VERSION}" $1
 StrCmp $1 1 older
 StrCmp $1 0 repair
 Goto upgrade
 detect:
 IfFileExists "$APPDATA\Daylist\daylist.sqlite" portable
 IfFileExists "$APPDATA\Daylist\daylist.json" portable
 StrCpy $2 "安裝日序 ${VERSION} 並開啟？"
 Goto ask
 portable:
 StrCpy $0 "可攜版"
 upgrade:
 StrCpy $2 "偵測到日序 $0。更新至 ${VERSION} 並重新開啟？$\r$\n原有待辦、提醒及設定會自動保留。"
 Goto ask
 repair:
 StrCpy $2 "重新安裝日序 ${VERSION} 並保留現有資料？"
 ask:
 MessageBox MB_OKCANCEL|MB_ICONQUESTION "$2" IDOK proceed
 quit:
 Abort
 older:
 MessageBox MB_OK "已安裝較新版本，已取消降版。"
 Abort
 proceed:
FunctionEnd
Section
 ReadRegStr $5 HKCU "${KEY}" "Path"
 StrCpy $0 "$LOCALAPPDATA\Programs\Daylist"
 CreateDirectory "$0"
 ClearErrors
 GetTempFileName $1 "$0"
 IfErrors failed
 Delete "$1"
 StrCpy $INSTDIR "$1-${VERSION}"
 ClearErrors
 IfFileExists "$INSTDIR\*.*" failed
 CreateDirectory "$INSTDIR"
 IfErrors failed
 SetOutPath "$INSTDIR"
 File /r "${PAYLOAD}\*.*"
 IfErrors failed
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 IfErrors failed
 check:
 DetailPrint "正在檢查資料並建立復原快照…"
 ClearErrors
 ExecWait '"$INSTDIR\Daylist.exe" --check-upgrade' $3
 IfErrors failed
 StrCmp $3 0 launch
 StrCmp $3 16 busy failed
 busy:
 MessageBox MB_RETRYCANCEL "日序仍在執行。請先儲存工作，在系統匣右鍵選「結束日序並停止提醒」，然後按「重試」。" IDRETRY check
 Goto cancel
 launch:
 ClearErrors
 Exec '"$INSTDIR\Daylist.exe" --installed'
 IfErrors recover
 StrCpy $4 0
 waitReady:
 Sleep 250
 IfFileExists "$INSTDIR\started.ok" ready
 IfFileExists "$INSTDIR\started.failed" recover
 IntOp $4 $4 + 1
 IntCmp $4 120 timeout waitReady timeout
 timeout:
 IfFileExists "$INSTDIR\started.ok" ready
 recover:
 ; Do not replace the live SQLite database or remove the previous install.
 Sleep 750
 !insertmacro CheckDir "$5" noPrevious
 ClearErrors
 Exec '"$5\Daylist.exe"'
 IfErrors noPrevious
 MessageBox MB_OK "新版未通過啟動檢查，已嘗試重新開啟前一版。請確認系統匣與提醒。"
 Abort
 noPrevious:
 MessageBox MB_OK "新版未通過啟動檢查，原有資料已保留。若原本使用可攜版，請從原目錄開啟。"
 Abort
 ready:
 ReadRegStr $5 HKCU "${KEY}" "Path"
 ReadRegStr $6 HKCU "${KEY}" "PrevPath"
 StrCmp $6 "" skipClean
 StrCmp $6 "$INSTDIR" skipClean
 StrCmp $6 "$5" skipClean
 !insertmacro CheckDir "$6" skipClean
 RMDir /r "$6"
 skipClean:
 StrCmp $5 "" writeMeta
 StrCmp $5 "$INSTDIR" writeMeta
 WriteRegStr HKCU "${KEY}" "PrevPath" "$5"
 writeMeta:
 WriteRegStr HKCU "${KEY}" "Version" "${VERSION}"
 WriteRegStr HKCU "${KEY}" "Path" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "DisplayName" "日序 Daylist"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "Publisher" "Daylist"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "DisplayIcon" "$INSTDIR\Daylist.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "InstallLocation" "$INSTDIR"
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "NoModify" 1
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist" "NoRepair" 1
 Goto done
 failed:
 MessageBox MB_OK|MB_ICONSTOP "未完成更新。請確認磁碟空間和執行權限。原版仍保留。"
 cancel:
 Abort
 done:
SectionEnd
Section "Uninstall"
 ReadRegStr $5 HKCU "${KEY}" "Path"
 StrCmp $5 "$INSTDIR" 0 stale
 !insertmacro CheckDir "$INSTDIR" stale
 ClearErrors
 ExecWait '"$INSTDIR\Daylist.exe" --check-closed' $3
 IfErrors blocked
 StrCmp $3 0 uninstallReady
 blocked:
 MessageBox MB_OK "請從系統匣完全結束日序，再重新執行解除安裝。"
 Abort
 stale:
 MessageBox MB_OK "請透過 Windows 已安裝的應用程式移除目前版本。"
 Abort
 uninstallReady:
 ReadRegStr $6 HKCU "${KEY}" "PrevPath"
 StrCmp $6 "$INSTDIR" keepPrevious
 !insertmacro CheckDir "$6" keepPrevious
 RMDir /r "$6"
 keepPrevious:
 ReadRegStr $0 HKCU "Software\Classes\daylist\shell\open\command" ""
 StrCpy $1 '"$INSTDIR\Daylist.exe"'
 StrLen $2 $1
 StrCpy $3 $0 $2
 StrCmp $3 $1 0 keepHandler
 DeleteRegKey HKCU "Software\Classes\daylist"
 keepHandler:
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Daylist.Desktop.Reminders"
 Delete "$APPDATA\Microsoft\Windows\Start Menu\Programs\日序 Daylist.lnk"
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Daylist"
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Daylist"
 DeleteRegKey HKCU "${KEY}"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Daylist"
 MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "是否同時刪除個人待辦資料（$APPDATA\Daylist）？$\r$\n選「否」會保留資料以便日後重裝。" IDNO keepData
 RMDir /r "$APPDATA\Daylist"
 keepData:
 Delete "$INSTDIR\Uninstall.exe"
 RMDir /r "$INSTDIR"
 RMDir "$LOCALAPPDATA\Programs\Daylist"
SectionEnd
