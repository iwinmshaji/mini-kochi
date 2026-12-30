@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first. & pause & exit /b 1)
if not exist node_modules call npm ci || (pause & exit /b 1)
call npm run build || (pause & exit /b 1)
start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npm start
pause
