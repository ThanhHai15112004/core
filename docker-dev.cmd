@echo off
rem Ban Windows cua docker-dev.sh: tim Git Bash roi chuyen nguyen tham so sang docker-dev.sh.
rem Double-click (khong co tham so) se hoi lenh can chay va giu cua so lai de xem ket qua.
setlocal
cd /d "%~dp0"

rem Lay Git Bash theo thu muc cai Git, vi "bash" trong PATH co the la bash cua WSL.
set "GIT_BASH="
for /f "delims=" %%P in ('git --exec-path 2^>nul') do set "GIT_BASH=%%P\..\..\..\bin\bash.exe"
if not exist "%GIT_BASH%" (
  echo [LOI] Khong tim thay Git Bash. Hay cai Git for Windows: https://git-scm.com/download/win
  pause
  exit /b 1
)

if "%~1"=="" goto ask_command
"%GIT_BASH%" ./docker-dev.sh %*
exit /b %errorlevel%

:ask_command
"%GIT_BASH%" ./docker-dev.sh
echo.
set "DEV_COMMAND="
set /p "DEV_COMMAND=Nhap lenh can chay (vi du: up, build, build frontend, logs backend): "
if defined DEV_COMMAND "%GIT_BASH%" ./docker-dev.sh %DEV_COMMAND%
pause
