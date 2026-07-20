#!/usr/bin/env bash
set -euo pipefail

docker compose up --build --detach --wait
docker compose ps
docker compose exec -T api-gateway wget -qO- http://127.0.0.1:8080/health
docker compose exec -T waiting-room-service wget -qO- http://127.0.0.1:3006/health
echo
echo "Compose stack is healthy"
