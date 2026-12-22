@echo off
cd /d "%~dp0"
set "OLLAMA_HOST=127.0.0.1:11434"
where ollama >nul 2>nul
if errorlevel 1 (
  echo Install Ollama for Windows from https://ollama.com/download/windows
  echo Open Ollama, then run this file again.
  pause
  exit /b 1
)
ollama list
if errorlevel 1 (
  echo Start the Ollama app on this computer first.
  pause
  exit /b 1
)
echo This downloads the free Qwen model. Allow about ten gigabytes of storage and data.
choice /M "Download the model for Taskify"
if not "%ERRORLEVEL%"=="1" exit /b
ollama pull qwen3:14b
if not errorlevel 1 echo Open Taskify settings and choose the local model.
pause
