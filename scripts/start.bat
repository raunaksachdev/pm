@echo off
rem Build and start the app in Docker (Windows). Serves on http://localhost:8000
cd /d "%~dp0.."

docker build -t pm-app . || exit /b 1

if not exist .env type nul > .env
docker rm -f pm-app >nul 2>&1
docker run -d --name pm-app -p 8000:8000 --env-file .env -v pm-data:/app/data pm-app || exit /b 1

echo Running at http://localhost:8000
