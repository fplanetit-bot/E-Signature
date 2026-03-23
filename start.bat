@echo off
echo Starting E-Signature Platform...
echo.

REM Start backend
start "Backend" cmd /k "cd /d %~dp0backend && npm run dev"

REM Wait a moment then start frontend
timeout /t 3 /nobreak >nul
start "Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Backend: http://localhost:3001
echo Frontend: http://localhost:5173
echo.
echo Both servers are starting in separate windows.
