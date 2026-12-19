@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
 echo Please install Node.js 24 or later from https://nodejs.org/ and retry.
 pause
 exit /b 1
)
if not exist "node_modules\web-push\package.json" (
 call npm ci --omit=dev --ignore-scripts
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
set "HOST=127.0.0.1"
set "PORT=3000"
echo Keep this window running to deliver reminders.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3000"
node server.js
pause
