@echo off
cd /d "%~dp0"
set HOST=0.0.0.0
set PORT=3080
start "" "http://127.0.0.1:3080/"
node server.js
pause
