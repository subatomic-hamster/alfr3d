@echo off
REM alfr3d Development Environment Starter
REM Starts server, web dashboard, and desktop agent in separate windows

echo ========================================
echo   alfr3d Development Environment
echo ========================================
echo.

REM Check if node is available
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo ERROR: Node.js not found. Please install Node.js first.
    pause
    exit /b 1
)

REM Check if uv is available
where uv >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo ERROR: uv not found. Please install uv first.
    echo   Install: pip install uv
    pause
    exit /b 1
)

REM Check if curl is available for health checks
where curl >nul 2>nul
if %ERRORLEVEL% neq 0 (
    set USE_CURL=0
) else (
    set USE_CURL=1
)

echo Starting services...
echo.

REM Start server in new window
echo [1/3] Starting server on http://localhost:3001
start "alfr3d-server" cmd /k "cd /d %~dp0server && npm run dev"

REM Wait for server to be ready
echo      Waiting for server to initialize...
set SERVER_READY=0
set RETRY_COUNT=0

:wait_for_server
if %RETRY_COUNT% geq 15 (
    echo      WARNING: Server health check timed out, continuing anyway...
    goto server_done
)

timeout /t 2 /nobreak >nul
set /a RETRY_COUNT+=1

if %USE_CURL%==1 (
    curl -s http://localhost:3001/health >nul 2>nul
    if %ERRORLEVEL% equ 0 (
        echo      Server is ready!
        set SERVER_READY=1
        goto server_done
    )
)
echo      Still waiting... (%RETRY_COUNT%/15)
goto wait_for_server

:server_done
echo.

REM Start web dashboard in new window
echo [2/3] Starting web dashboard on http://localhost:5173
start "alfr3d-web" cmd /k "cd /d %~dp0web-dashboard && npm run dev"

REM Wait a moment for vite to start
timeout /t 3 /nobreak >nul

REM Start desktop agent in new window
echo [3/3] Starting desktop agent
start "alfr3d-agent" cmd /k "cd /d %~dp0desktop-agent && uv run python -m alfr3d"

echo.
echo ========================================
echo   All services started!
echo ========================================
echo.
echo   Server:    http://localhost:3001
echo   Dashboard: http://localhost:5173
echo.
echo   Close the terminal windows to stop services.
echo   Or press any key to open the dashboard...
echo.
pause >nul

REM Open browser to dashboard
start http://localhost:5173
