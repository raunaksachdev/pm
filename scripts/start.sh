#!/bin/sh
# Build and start the app in Docker (Mac and Linux). Serves on http://localhost:8000
set -e
cd "$(dirname "$0")/.."

docker build -t pm-app .

touch .env
docker rm -f pm-app 2>/dev/null || true
docker run -d --name pm-app -p 8000:8000 --env-file .env -v pm-data:/app/data pm-app

echo "Running at http://localhost:8000"
