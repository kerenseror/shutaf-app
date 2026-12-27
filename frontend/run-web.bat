@echo off
chcp 65001 >nul
rem Shutaf desktop preview: starts the backend (http://localhost:8787, its own window)
rem and the app in the browser (http://localhost:8081). /api/* on 8081 goes to the backend.
cd /d "%~dp0"
echo === Shutaf: desktop preview ===
if not exist .env copy .env.example .env >nul
if not exist ..\backend\.env copy ..\backend\.env.example ..\backend\.env >nul
echo Checking packages (the first time takes a few minutes)...
call npm install --no-audit --no-fund
if errorlevel 1 goto fail
pushd ..\backend
call npm install --no-audit --no-fund
if errorlevel 1 (
  popd
  goto fail
)
popd
echo Starting the backend in a second window. Keep both windows open. Close them to stop.
start "Shutaf backend" /d "%~dp0..\backend" cmd /k npm run dev
echo Opening the app in your browser...
call npx expo start --web
pause
exit /b 0
:fail
echo.
echo npm install failed. Send a screenshot of this window to Claude.
pause
exit /b 1
