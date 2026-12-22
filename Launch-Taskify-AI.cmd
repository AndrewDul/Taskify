@echo off
setlocal
cd /d "%~dp0"
set "PORT=4174"
where node >nul 2>nul
if errorlevel 1 (
 echo Install Node.js 24 or newer.
 pause
 exit /b 1
)
if exist taskify.mjs (
 node taskify.mjs --open --require-ai
) else (
 node server/main.mjs --open --require-ai
)
if errorlevel 1 pause
