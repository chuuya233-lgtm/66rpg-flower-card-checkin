@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules" (
  echo [INFO] Installing dependencies...
  call npm install --no-audit --no-fund
  if errorlevel 1 (pause & exit /b 1)
)
node src\notifier.mjs --test
echo.
pause
