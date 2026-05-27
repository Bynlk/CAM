# CAM Remote Server Deployment Guide

## Prerequisites

- Cloud server (Ubuntu 22.04+ recommended)
- Docker and Docker Compose installed
- Domain name (optional, for SSL)

## Quick Deploy

### 1. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

### 2. Clone and configure

```bash
git clone https://github.com/your-org/cam.git
cd cam/server
```

Generate a secure token:

```bash
export CAM_TOKEN=$(openssl rand -hex 32)
echo "Save this token: $CAM_TOKEN"
```

### 3. Start with Docker Compose

```bash
docker-compose up -d
```

Verify:

```bash
curl http://localhost:3000/health
# {"status":"ok","timestamp":...}
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CAM_TOKEN` | (required) | Authentication token for clients |
| `CAM_PORT` | `3000` | Server port |
| `CAM_BIND` | `0.0.0.0` | Listen address (`127.0.0.1` for local only) |
| `CAM_CORS` | `*` | Allowed origins (comma-separated) |
| `CAM_DB_PATH` | `/app/data/cam.db` | SQLite database path |

## Nginx Reverse Proxy (with SSL)

Install Nginx and Certbot:

```bash
sudo apt install nginx certbot python3-certbot-nginx
```

Create `/etc/nginx/sites-available/cam`:

```nginx
server {
    listen 443 ssl;
    server_name cam.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/cam.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/cam.yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400;
    }
}
```

Enable and get SSL:

```bash
sudo ln -s /etc/nginx/sites-available/cam /etc/nginx/sites-enabled/
sudo certbot --nginx -d cam.yourdomain.com
sudo systemctl reload nginx
```

## Claude Code Hook Configuration

Point your Claude Code hooks to the public URL:

```json
{
  "hooks": {
    "PostToolUse": [{
      "type": "command",
      "command": "curl -X POST https://cam.yourdomain.com/api/hook -H 'Authorization: Bearer YOUR_TOKEN' -H 'Content-Type: application/json' -d @-"
    }]
  }
}
```

## Security Recommendations

1. **Strong token**: Use `openssl rand -hex 32` for the CAM_TOKEN
2. **CORS whitelist**: Set `CAM_CORS=https://yourdomain.com` in production
3. **Rate limiting**: Automatically enabled when `CAM_BIND=0.0.0.0`
4. **Firewall**: Only expose ports 80, 443, and SSH
5. **Disable register**: Consider disabling the `/api/agents/register` endpoint in production

## Updating

```bash
cd cam/server
git pull
docker-compose down
docker-compose up -d --build
```
