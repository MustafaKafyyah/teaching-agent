@echo off
rem Double-click to start Roadie on Windows.
title Roadie
pushd "%~dp0" || (
  echo Cannot open the Roadie folder. Extract the ZIP to a writable local folder.
  pause
  exit /b 1
)

if not exist scripts\start.mjs goto zipped

where node >nul 2>nul
if errorlevel 1 goto nonode

where npm.cmd >nul 2>nul
if errorlevel 1 goto nonode
node scripts\start.mjs
set "roadieResult=%errorlevel%"
popd
if not "%roadieResult%"=="0" pause
exit /b %roadieResult%

:nonode
popd
echo Roadie could not find Node and npm on PATH.
echo Install it from https://nodejs.org, then open this file again.
start "" "https://nodejs.org"
pause
exit /b 1
:zipped
popd
echo Roadie is still inside the ZIP file.
echo Right-click the ZIP, choose Extract All, then open this file from the new folder.
pause
exit /b 1
