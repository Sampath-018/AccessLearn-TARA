@echo off
setlocal
cd /d "%~dp0"
title AccessLearn Campus
if not exist "package.json" goto folder
if not exist "package-lock.json" goto folder
where node.exe >nul 2>nul
if errorlevel 1 goto node
where npm.cmd >nul 2>nul
if errorlevel 1 goto node
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22||(major===22&&minor>=12)?0:1)"
if errorlevel 1 goto node
echo.
echo  AccessLearn Campus 9.0  /  Local practice
echo  Option 1 reopens a running demo. Keep its original terminal open.
echo  Stop the demo with Ctrl+C before creating or resetting an administrator.
echo.
echo  1   Start the demo
echo  2   Create a demo administrator and start
echo  3   Reset an existing demo administrator password and start
echo  4   Exit
echo.
choice /c 1234 /n /m "Choose 1, 2, 3 or 4: "
if errorlevel 4 exit /b 0
if not errorlevel 1 exit /b 0
set "mode=%errorlevel%"
if not exist "node_modules\@electric-sql\pglite\package.json" goto install
if not exist "node_modules\fflate\package.json" goto install
if not exist "node_modules\codemirror\package.json" goto install
goto ready
:install
echo Installing locked packages. Keep this window open.
call npm.cmd ci --include=dev --no-fund --no-audit
if errorlevel 1 goto failed
:ready
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
if "%mode%"=="2" goto newadmin
if "%mode%"=="3" (
  call npm.cmd run demo:reset
  if errorlevel 1 goto failed
)
call npm.cmd run demo -- --open
if errorlevel 1 goto failed
exit /b 0
:newadmin
call npm.cmd run demo:admin -- --open
if errorlevel 1 goto failed
exit /b 0
:folder
echo Select Extract All on the ZIP. Run this file beside package.json and package-lock.json.
goto failed
:node
echo Install Node.js 24 with npm, then reopen this file.
:failed
echo See START_HERE.html for help. Keep your existing data folder.
pause
exit /b 1
