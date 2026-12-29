@echo off
setlocal
cd /d "%~dp0"
if not exist package.json (
  echo Extract the version ZIP before starting setup.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js, then close and reopen this window.
  pause
  exit /b 1
)
echo Follow IMPLEMENTATION_GUIDE.html to create the PostgreSQL role and database for Account Version and later.
echo For an existing database, keep a backup before preparing an upgrade.
if not exist node_modules (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run setup
if errorlevel 1 goto failed
call npm.cmd run db:prepare
if errorlevel 1 goto failed
call npm.cmd run db:check
if errorlevel 1 goto failed
echo Setup completed. Follow any administrator-creation instruction above.
echo Use START_WINDOWS.cmd to start the application.
pause
exit /b 0
:failed
echo Setup stopped. Follow the error instruction above, then rerun setup.
pause
exit /b 1
