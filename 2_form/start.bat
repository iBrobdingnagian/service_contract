@echo off
rem Windows: double-click to open the contract form in the browser (local only). Close this window to stop it.
rem Your details and contracts are kept outside the kit, in a folder of your own (3_build\paths.js says where).
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
node "%~dp0server.js"
if errorlevel 1 pause
