@echo off
pushd "%~dp0"
chcp 65001 >nul
python -X utf8 slg_local.py first-admin
pause
popd
