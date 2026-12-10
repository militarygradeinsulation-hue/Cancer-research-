@echo off
rem OncoMatrix local launcher for Windows. Double-click to run.
cd /d "%~dp0"
where bun >nul 2>nul
if errorlevel 1 (
  echo Bun is not installed. Open PowerShell and run:
  echo   powershell -c "irm bun.sh/install.ps1 | iex"
  echo Then close this window and double-click start-local.bat again.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
call bun install
if errorlevel 1 ( echo Install failed. & pause & exit /b 1 )
echo Starting OncoMatrix on http://localhost:3000 ...
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000"
call bun run local
pause
