#!/bin/bash
# CAM Server Launcher (Linux/Mac)
# Usage: ./start.sh
# Or:    PORT=8888 TOKEN="my-secret" ./start.sh

CAM_PORT="${CAM_PORT:-3900}"
CAM_TOKEN="${CAM_TOKEN:-$(openssl rand -hex 16 2>/dev/null || echo "cam-$(date +%s)")}"
CAM_BIND="${CAM_BIND:-0.0.0.0}"

export CAM_PORT CAM_TOKEN CAM_BIND

echo ""
echo "  ==============================  "
echo "    CAM - Claude Agent Monitor     "
echo "  ==============================  "
echo ""
echo "  Port:    $CAM_PORT"
echo "  Bind:    $CAM_BIND"
echo "  Token:   $CAM_TOKEN"
echo ""
echo "  Health:  http://localhost:$CAM_PORT/health"
echo "  Stream:  http://localhost:$CAM_PORT/api/stream"
echo ""
echo "  Starting server..."
echo ""

node src/app.js
