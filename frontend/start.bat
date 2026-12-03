@echo off
REM تشغيل الواجهة بدون npm - يحتاج Python 3 فقط
cd /d "%~dp0"
if "%PORT%"=="" set PORT=3000
echo عَد ل يعمل على: http://localhost:%PORT%
python server.py
pause
