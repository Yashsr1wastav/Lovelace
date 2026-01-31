@echo off
echo ========================================
echo    CryptoGuard - Starting Backend
echo ========================================

cd /d "%~dp0backend"

REM Check if virtual environment exists
if not exist "venv" (
    echo Creating virtual environment...
    python -m venv venv
)

REM Activate virtual environment
call venv\Scripts\activate.bat

REM Install dependencies
echo Installing dependencies...
pip install -r requirements.txt -q

REM Start the Flask server
echo.
echo Starting Flask API server on http://localhost:5000
echo.
python app.py
