@echo off
setlocal EnableDelayedExpansion
title Smart Gold DeviceInfo Service Setup
echo =======================================================
echo  Smart Gold - DeviceInfo Windows Service Setup
echo =======================================================

:: Check for Administrative privileges
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Requesting Administrator Privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"\"%~f0\"\"' -Verb RunAs"
    exit /b
)

cd /d "%~dp0"
set "EXE_PATH=%~dp0DeviceInfo.exe"

if not exist "%EXE_PATH%" (
    echo [WARNING] DeviceInfo.exe was not found in this folder!
    echo Attempting to build DeviceInfo.exe now...
    call build-exe.bat
)

if not exist "%EXE_PATH%" (
    echo [ERROR] DeviceInfo.exe could not be found or built.
    echo Please make sure build-exe.bat finishes successfully first.
    pause
    exit /b 1
)

echo.
echo Stopping any existing instances...
taskkill /f /im DeviceInfo.exe >nul 2>&1
schtasks /end /tn "SmartGoldDeviceInfo" >nul 2>&1
schtasks /delete /tn "SmartGoldDeviceInfo" /f >nul 2>&1

echo.
echo Registering SmartGoldDeviceInfo background task in Task Scheduler...
echo Configured to:
echo  - Run automatically at Windows Logon (any user)
echo  - Run silently in background without CMD / PowerShell window
echo  - Automatically restart upon unexpected failure (auto-recovery)

:: Create Task with restart on failure using XML configuration
set "XML_FILE=%temp%\SmartGoldDeviceInfo.xml"

(
echo ^<?xml version="1.0" encoding="UTF-16"?^>
echo ^<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"^>
echo   ^<RegistrationInfo^>
echo     ^<Description^>Smart Gold DeviceInfo Local Windows Service^</Description^>
echo   ^</RegistrationInfo^>
echo   ^<Triggers^>
echo     ^<LogonTrigger^>
echo       ^<Enabled^>true^</Enabled^>
echo     ^</LogonTrigger^>
echo   ^</Triggers^>
echo   ^<Principals^>
echo     ^<Principal id="Author"^>
echo       ^<LogonType^>InteractiveToken^</LogonType^>
echo       ^<RunLevel^>HighestAvailable^</RunLevel^>
echo     ^</Principal^>
echo   ^</Principals^>
echo   ^<Settings^>
echo     ^<MultipleInstancesPolicy^>IgnoreNew^</MultipleInstancesPolicy^>
echo     ^<DisallowStartIfOnBatteries^>false^</DisallowStartIfOnBatteries^>
echo     ^<StopIfGoingOnBatteries^>false^</StopIfGoingOnBatteries^>
echo     ^<AllowHardTerminate^>true^</AllowHardTerminate^>
echo     ^<StartWhenAvailable^>true^</StartWhenAvailable^>
echo     ^<RunOnlyIfNetworkAvailable^>false^</RunOnlyIfNetworkAvailable^>
echo     ^<RestartOnFailure^>
echo       ^<Interval^>PT1M^</Interval^>
echo       ^<Count^>999^</Count^>
echo     ^</RestartOnFailure^>
echo     ^<ExecutionTimeLimit^>PT0S^</ExecutionTimeLimit^>
echo     ^<Priority^>7^</Priority^>
echo   ^</Settings^>
echo   ^<Actions Context="Author"^>
echo     ^<Exec^>
echo       ^<Command^>%EXE_PATH%^</Command^>
echo       ^<WorkingDirectory^>%~dp0^</WorkingDirectory^>
echo     ^</Exec^>
echo   ^</Actions^>
echo ^</Task^>
) > "%XML_FILE%"

schtasks /create /tn "SmartGoldDeviceInfo" /xml "%XML_FILE%" /f >nul 2>&1

if %errorlevel% neq 0 (
    echo [INFO] Fallback task creation via standard command line...
    schtasks /create /tn "SmartGoldDeviceInfo" /tr "\"%EXE_PATH%\"" /sc onlogon /rl highest /f
)

del "%XML_FILE%" >nul 2>&1

echo.
echo Starting SmartGoldDeviceInfo task now in background...
schtasks /run /tn "SmartGoldDeviceInfo"

echo.
echo =======================================================
echo  INSTALLATION COMPLETED SUCCESSFULLY!
echo =======================================================
echo  - DeviceInfo.exe is running in the background right now.
echo  - It will automatically start every time Windows turns on.
echo  - No CMD / PowerShell window will ever appear.
echo  - If it ever stops, Windows will automatically restart it.
echo =======================================================
echo.
pause
