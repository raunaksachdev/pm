#!/bin/sh
# Stop and remove the app container (Mac and Linux).
docker rm -f pm-app 2>/dev/null && echo "Stopped." || echo "Not running."
