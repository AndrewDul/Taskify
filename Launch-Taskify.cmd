@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 or newer. & pause & exit /b 1)
if not exist node_modules\vite\package.json call npm.cmd ci
if not exist node_modules\vite\package.json (pause & exit /b 1)
call npm.cmd run build
if errorlevel 1 (pause & exit /b 1)
node server/main.mjs --open
if errorlevel 1 pause
