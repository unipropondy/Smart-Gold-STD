@echo off
title Build DeviceInfo.exe
echo =======================================================
echo Building standalone DeviceInfo.exe
echo =======================================================
cd /d "%~dp0"

echo Packaging server.js into DeviceInfo.exe using pkg...
call npx -y @yao-pkg/pkg server.js --target node18-win-x64 --output DeviceInfo.exe

if %errorlevel% neq 0 (
    echo.
    echo Trying fallback pkg command...
    call npx -y pkg server.js --target node18-win-x64 --output DeviceInfo.exe
)

if %errorlevel% neq 0 (
    echo [ERROR] Build failed! Check internet connection.
    pause
    exit /b %errorlevel%
)

echo.
echo =======================================================
echo SUCCESS! DeviceInfo.exe created at:
echo %~dp0DeviceInfo.exe
echo =======================================================
pause
