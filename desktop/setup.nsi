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
 StrCpy $0 "$LOCALAPPDATA\Programs\Daylist"
 CreateDirectory "$0"
 ClearErrors
 GetTempFileName $1 "$0"
 IfErrors failed
 Delete "$1"
 StrCpy $INSTDIR "$1-${VERSION}"
 ClearErrors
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
 IfErrors failed
 StrCpy $4 0
 waitReady:
 Sleep 250
 IfFileExists "$INSTDIR\started.ok" ready
 IntOp $4 $4 + 1
 IntCmp $4 120 timeout waitReady timeout
 timeout:
 MessageBox MB_OK "無法確認新版是否已啟動。請檢查日序視窗及系統匣，原始資料未刪除。"
 Abort
 ready:
 ReadRegStr $5 HKCU "${KEY}" "Path"
 ReadRegStr $6 HKCU "${KEY}" "PrevPath"
 StrCmp $6 "" skipClean
 StrCmp $6 "$INSTDIR" skipClean
 StrCmp $6 "$5" skipClean
 StrCpy $7 "$LOCALAPPDATA\Programs\Daylist\"
 StrLen $8 $7
 StrCpy $9 $6 $8
 StrCmp $9 $7 0 skipClean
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
