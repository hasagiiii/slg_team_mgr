@echo off
pushd "%~dp0"
python catalog_launch.py check
if not errorlevel 1 goto ready
if errorlevel 2 goto problem
wsl.exe -d Ubuntu-26.04 -e docker start lobe-postgres
if errorlevel 1 goto problem
python catalog_launch.py launch
if errorlevel 1 goto problem
:ready
popd
exit /b 0
:problem
echo Check the local service, Ubuntu-26.04 and Docker.
pause
popd
