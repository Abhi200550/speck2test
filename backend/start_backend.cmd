@echo off
REM Spec2Test API — uses port 8001 so it does NOT clash with other apps on 8000.
cd /d "%~dp0"

set SPEC2TEST_PORT=8001

echo.
echo  Freeing port %SPEC2TEST_PORT% if a previous Spec2Test server is still running...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0free_port.ps1" -Port %SPEC2TEST_PORT%
timeout /t 1 /nobreak >nul

echo.
echo  Spec2Test API  ^>^>  http://127.0.0.1:%SPEC2TEST_PORT%
echo  Docs           ^>^>  http://127.0.0.1:%SPEC2TEST_PORT%/docs
echo  Frontend (npm run dev) proxies /api here automatically.
echo  Leave this window open. Ctrl+C to stop.
echo  Visual UI Audit needs Chromium once: py -m playwright install chromium
echo.

py -m uvicorn main:app --reload --host 127.0.0.1 --port %SPEC2TEST_PORT% 2>nul
if errorlevel 1 python -m uvicorn main:app --reload --host 127.0.0.1 --port %SPEC2TEST_PORT%

if errorlevel 1 (
  echo.
  echo Failed to start. Try:  pip install -r requirements.txt
  pause
)
