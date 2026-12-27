@echo off
chcp 65001 >nul
rem Shutaf: railway setup (see infra\README.md). Double-click, or run: infra\railway-setup.bat [args]
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is needed: https://nodejs.org
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)"
if errorlevel 1 (
  echo Node.js 22.12 or newer is needed: https://nodejs.org
  pause
  exit /b 1
)
echo Installing the CLI tools for this script (first time: a minute)...
call npm install --no-audit --no-fund --loglevel=error
if errorlevel 1 goto fail
node railway-setup.mjs %*
if errorlevel 1 goto fail
echo.
echo Done.
pause
exit /b 0
:fail
echo.
echo Something failed. Send a screenshot of this window to Claude.
pause
exit /b 1
