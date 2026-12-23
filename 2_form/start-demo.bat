@echo off
rem Windows: double-click to try the form with fictional data (a demo provider, client, catalog and template).
rem The demo never reads or writes your own data folder: it works in a folder of its own (2_form\demo.js).
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
node "%~dp0server.js" --demo
if errorlevel 1 pause
