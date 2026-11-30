@echo off
title Uninstall SmartGoldDeviceInfo Service
net session >nul 2>&1
if %errorlevel% neq 0 (
    powershell -Command "Start-Process cmd -ArgumentList '/c \"\"%~f0\"\"' -Verb RunAs"
    exit /b
)
echo Stopping DeviceInfo service...
schtasks /end /tn "SmartGoldDeviceInfo" >nul 2>&1
schtasks /delete /tn "SmartGoldDeviceInfo" /f >nul 2>&1
taskkill /f /im DeviceInfo.exe >nul 2>&1
echo Done! DeviceInfo service completely removed.
pause
