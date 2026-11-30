@echo off
title Smart Gold - Build Windows EXE
echo =======================================================
echo  Building Smart Gold Windows Executable (.exe)
echo =======================================================

echo.
echo Step 1: Exporting Expo Web Build to dist/ ...
call npx expo export -p web
if %errorlevel% neq 0 (
    echo [ERROR] Expo export failed!
    pause
    exit /b %errorlevel%
)

echo.
echo Step 2: Packaging Electron EXE ...
call npx electron-builder --win
if %errorlevel% neq 0 (
    echo [ERROR] Electron build failed!
    pause
    exit /b %errorlevel%
)

echo.
echo =======================================================
echo  SUCCESS! Your .exe files are ready in:
echo  e:\Gold\smartgold(25-11-2026)\dist-electron\
echo =======================================================
pause
