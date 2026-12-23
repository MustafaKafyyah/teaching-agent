@echo off
rem Double-click to start Roadie on Windows.
title Roadie
cd /d "%~dp0"

if not exist scripts\start.mjs goto zipped

where node >nul 2>nul
if errorlevel 1 goto nonode

node scripts\start.mjs
if errorlevel 1 pause
exit /b

:nonode
echo Roadie needs Node, which isn't installed yet.
echo Install it from https://nodejs.org, then open this file again.
start "" "https://nodejs.org"
pause
exit /b 1
:zipped
echo Roadie is still inside the ZIP file.
echo Right-click the ZIP, choose Extract All, then open this file from the new folder.
pause
exit /b 1
