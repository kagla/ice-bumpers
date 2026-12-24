@echo off
cd /d "%~dp0"
curl -s -o nul http://127.0.0.1:5211/ && (start "" http://127.0.0.1:5211/ & exit /b)
if not exist node_modules call npm install
if not exist dist call npm run build
npx vite preview --host 127.0.0.1 --port 5211 --open
