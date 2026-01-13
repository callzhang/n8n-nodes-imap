#!/bin/bash
# Local n8n development script
# Usage: ./scripts/docker-dev.sh [command]
#
# Replaces existing n8n container with mounted custom node for development

set -e
cd "$(dirname "$0")/.."

# Get absolute path for mounts
PROJECT_DIR="$(pwd)"

# Container settings
CONTAINER_NAME="n8n"
IMAGE="docker.n8n.io/n8nio/n8n:latest"

# Custom node mount path inside container (uses -dev suffix to avoid conflict with installed version)
CUSTOM_NODE_PATH="/home/node/.n8n/custom/node_modules/n8n-nodes-imap-enhanced-dev"

run_n8n() {
  docker run -d \
    --name $CONTAINER_NAME \
    -p 5678:5678 \
    -e GENERIC_TIMEZONE="US/Arizona" \
    -e TZ="US/Arizona" \
    -e N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true \
    -e N8N_RUNNERS_ENABLED=true \
    -e N8N_CUSTOM_EXTENSIONS=/home/node/.n8n/custom \
    -v n8n_data:/home/node/.n8n \
    -v "$PROJECT_DIR/dist:$CUSTOM_NODE_PATH/dist:ro" \
    -v "$PROJECT_DIR/scripts/package.dev.json:$CUSTOM_NODE_PATH/package.json:ro" \
    -v "$PROJECT_DIR/index.js:$CUSTOM_NODE_PATH/index.js:ro" \
    -v "$PROJECT_DIR/node_modules:$CUSTOM_NODE_PATH/node_modules:ro" \
    --restart unless-stopped \
    $IMAGE
}

stop_and_remove() {
  if docker ps -q -f name="^${CONTAINER_NAME}$" | grep -q .; then
    echo "Stopping $CONTAINER_NAME..."
    docker stop $CONTAINER_NAME
  fi
  if docker ps -aq -f name="^${CONTAINER_NAME}$" | grep -q .; then
    echo "Removing $CONTAINER_NAME..."
    docker rm $CONTAINER_NAME
  fi
}

case "$1" in
  dev)
    echo "Building node..."
    npm run build
    stop_and_remove
    echo "Starting n8n with mounted custom node..."
    run_n8n
    echo "n8n running at http://localhost:5678"
    ;;

  dev:reload)
    echo "Rebuilding node..."
    npm run build
    echo "Restarting n8n to reload node..."
    docker restart $CONTAINER_NAME
    echo "n8n reloaded at http://localhost:5678"
    ;;

  dev:restart)
    echo "Rebuilding node..."
    npm run build
    stop_and_remove
    echo "Restarting n8n with mounted custom node..."
    run_n8n
    echo "n8n running at http://localhost:5678"
    ;;

  dev:upgrade)
    echo "Pulling latest n8n..."
    docker pull $IMAGE
    echo "Building node..."
    npm run build
    stop_and_remove
    echo "Starting n8n with mounted custom node..."
    run_n8n
    echo "n8n upgraded and running at http://localhost:5678"
    ;;

  dev:stop)
    stop_and_remove
    echo "n8n stopped"
    ;;

  logs)
    docker logs -f $CONTAINER_NAME
    ;;

  *)
    echo "Usage: $0 <command>"
    echo ""
    echo "Commands:"
    echo "  dev          - Build + start n8n with custom node"
    echo "  dev:reload   - Rebuild + restart (fast)"
    echo "  dev:restart  - Rebuild + recreate container"
    echo "  dev:upgrade  - Pull latest n8n + rebuild + restart"
    echo "  dev:stop     - Stop and remove container"
    echo "  logs         - View container logs"
    exit 1
    ;;
esac
