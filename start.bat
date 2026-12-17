@echo off
title AURUM
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist .next\BUILD_ID call npm run build
node run.cjs
timeout /t 5 >nul
