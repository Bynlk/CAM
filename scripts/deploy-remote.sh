#!/bin/bash
set -e

echo "=== CAM Remote Server Deployment ==="

# Check Docker
if ! command -v docker &> /dev/null; then
    echo "Installing Docker..."
    curl -fsSL https://get.docker.com | sh
fi

# Check Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "Installing Docker Compose..."
    apt-get install -y docker-compose-plugin
fi

# Generate token
if [ -z "$CAM_TOKEN" ]; then
    export CAM_TOKEN=$(openssl rand -hex 32)
    echo "Generated CAM_TOKEN: $CAM_TOKEN"
    echo "SAVE THIS TOKEN! You'll need it to connect clients."
fi

# Start service
cd server
docker-compose up -d

echo ""
echo "=== CAM Server Deployed ==="
echo "Health check: curl http://localhost:3000/health"
echo "Token: $CAM_TOKEN"
echo ""
echo "Next steps:"
echo "1. Setup Nginx reverse proxy"
echo "2. Setup SSL with certbot"
echo "3. Configure Claude Code hooks to point to your server"
