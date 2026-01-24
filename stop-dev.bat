@echo off
REM alfr3d Development Environment Stopper
REM Stops all running alfr3d services

echo ========================================
echo   Stopping alfr3d services...
echo ========================================
echo.

REM Kill node processes (server and web dashboard)
taskkill /FI "WINDOWTITLE eq alfr3d-server*" /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq alfr3d-web*" /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq alfr3d-agent*" /F >nul 2>nul

echo All alfr3d services stopped.
echo.
pause
