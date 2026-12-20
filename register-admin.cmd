@echo off
setlocal
pushd "%~dp0" || exit /b 1
python -X utf8 register_admin.py %*
set "result=%errorlevel%"
popd
if "%~1"=="" pause
exit /b %result%
