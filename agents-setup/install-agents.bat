@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Installing the 3 agents (main, exequiter, bakara) into ..\.claude ...
if not exist "..\.claude\agents" mkdir "..\.claude\agents"
copy /Y main.md "..\.claude\agents\main.md" >nul
copy /Y exequiter.md "..\.claude\agents\exequiter.md" >nul
copy /Y bakara.md "..\.claude\agents\bakara.md" >nul
if not exist "..\.claude\settings.json" copy /Y settings.json "..\.claude\settings.json" >nul
echo.
dir /b "..\.claude\agents"
echo.
echo Done. You can close this window.
pause
