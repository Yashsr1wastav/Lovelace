@echo off
echo ========================================
echo    CryptoGuard - Starting Frontend
echo ========================================

cd /d "%~dp0frontend"

REM Check if node_modules exists
if not exist "node_modules" (
    echo Installing dependencies...
    npm install
)

REM Start React development server
echo.
echo Starting React app on http://localhost:3000
echo.
npm start
