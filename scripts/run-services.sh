#!/usr/bin/env bash
set -euo pipefail

services=(
  identity-service
  reservation-engine
  catalog-service
  billing-service
  ticket-service
  notification-service
  waiting-room-service
  api-gateway
)

action="${1:-}"
if [[ -z "$action" ]]; then
  echo "usage: $0 <install|build|lint|test|coverage>" >&2
  exit 2
fi

for service in "${services[@]}"; do
  echo "[$service] $action"
  case "$action" in
    install)
      npm --prefix "$service" ci
      ;;
    build)
      npm --prefix "$service" run build
      ;;
    lint)
      npm --prefix "$service" exec -- tsc -p tsconfig.json --noEmit
      ;;
    test)
      npm --prefix "$service" test -- --runInBand
      ;;
    coverage)
      npm --prefix "$service" test -- --runInBand --coverage
      ;;
    *)
      echo "unsupported action: $action" >&2
      exit 2
      ;;
  esac
done
