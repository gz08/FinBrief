@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Install dependencies first. See README.md.
  pause
  exit /b 1
)
set "GRADIO_ANALYTICS_ENABLED=False"
set "PYTHONUTF8=1"
echo Default preview: http://127.0.0.1:18080/input/?demo=1
echo Wait for Uvicorn to start. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m agent_service.local
if errorlevel 1 pause
