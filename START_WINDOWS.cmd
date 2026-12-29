@echo off
cd /d "%~dp0"
if not exist package.json (
  echo Open the extracted project folder containing package.json.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Dependencies are missing. Run npm.cmd ci first.
  pause
  exit /b 1
)
call npm.cmd run dev
pause

