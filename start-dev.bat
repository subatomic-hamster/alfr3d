@echo off
REM alfr3d Development Environment Starter
REM Starts server, web dashboard, and desktop agent in separate windows

echo ========================================
echo   alfr3d Development Environment
REM alfr3d Development Environment Starter (Remote Server Mode)
REM Starts web dashboard and desktop agent - server runs on Vultr

echo ========================================
echo   alfr3d Development Environment
echo   (Remote Server Mode - Vultr)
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
REM Set the remote server URL (ngrok URL from Vultr)
REM Update this when ngrok URL changes
set VULTR_SERVER_URL=https://dabd08f68a80.ngrok-free.app/

echo Using remote server: %VULTR_SERVER_URL%
echo.

echo Starting services...
echo.

REM Skip local server - using Vultr server via ngrok
echo [1/2] Server running on Vultr (skipping local server)
echo      Remote server: %VULTR_SERVER_URL%

REM Check if remote server is reachable
if %USE_CURL%==1 (
    echo      Checking remote server health...
    curl -s %VULTR_SERVER_URL%/health >nul 2>nul
    if %ERRORLEVEL% equ 0 (
        echo      Remote server is reachable!
    ) else (
        echo      WARNING: Remote server health check failed.
        echo      Make sure ngrok is running on Vultr and the URL is correct.
    )
)
echo.

REM Start web dashboard in new window
echo [2/2] Starting web dashboard on http://localhost:5173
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
echo   Server:    %VULTR_SERVER_URL% (Vultr)
echo   Dashboard: http://localhost:5173
echo.
echo   NOTE: Web dashboard uses VITE_API_URL and VITE_SOCKET_URL
echo   from web-dashboard/.env to connect to the server.
echo.
echo   Close the terminal windows to stop services.
echo   Or press any key to open the dashboard...
echo.
pause >nul

REM Open browser to dashboard
start http://localhost:5173
