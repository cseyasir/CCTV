@echo off
setlocal
cd /d "%~dp0frontend"
if not exist node_modules call npm install
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1
cd /d "%~dp0"
echo React dashboard built in frontend\dist
