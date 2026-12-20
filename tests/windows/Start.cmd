@echo off
setlocal
cd /d "%~dp0"
echo Daylist 1.16 to 1.21 - disposable Windows test account ONLY.
echo This installs Daylist. Do not run in your everyday account.
choice /m "Is this a clean test account with notifications enabled"
if errorlevel 2 exit /b 1
reg query "HKCU\Software\Daylist\Desktop" /reg:32 >nul 2>&1 && goto fail
set "ELECTRON_RUN_AS_NODE=1"
start "" /wait "Daylist\Daylist.exe" "%CD%\check.cjs" seed
if errorlevel 1 goto fail
if not exist expected.json goto fail
set "ELECTRON_RUN_AS_NODE="
echo Check Daylist Test 170 in V1.16. Exit Daylist via tray menu to continue.
start "" /wait "Daylist\Daylist.exe"
if errorlevel 1 goto fail
echo Confirm update. Keep the new app running. Do NOT click reminders.
start "" /wait "Daylist-Setup.exe"
if errorlevel 1 goto fail
reg query "HKCU\Software\Daylist\Desktop" /v Version /reg:32 | findstr /L "1.21.0" >nul
if errorlevel 1 goto fail
echo V1.21.0 registry PASS>>Report.txt
set "ELECTRON_RUN_AS_NODE=1"
start "" /wait "Daylist\Daylist.exe" "%CD%\check.cjs" verify
if errorlevel 1 goto fail
findstr /L /C:"PASS database and schedule" Report.txt >nul || goto fail
type Report.txt
for %%i in (1 2 3) do call :visual %%i
echo Finished. See Report.txt
pause
exit /b 0
:visual
choice /m "Did stage %1 appear exactly once as a Windows banner at the expected time"
if errorlevel 2 (echo Stage %1 banner NOT CONFIRMED>>Report.txt) else (echo Stage %1 banner YES>>Report.txt)
exit /b 0
:fail
echo STOP - test incomplete. Check Report.txt if present. Use a fresh test account to retry.
pause
exit /b 1
