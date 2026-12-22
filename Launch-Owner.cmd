@echo off
setlocal
cd /d "%~dp0"
echo Create an account in Taskify first and stop the regular launcher.
set "TASKIFY_OWNER="
set /p "TASKIFY_OWNER=Enter the email of your existing local account: "
if not defined TASKIFY_OWNER exit /b
call Launch-Taskify.cmd
