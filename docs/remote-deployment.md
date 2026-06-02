# CAM 远程服务器部署指南

## 前置要求

- 云服务器（推荐 Ubuntu 22.04+）
- 已安装 Docker 和 Docker Compose
- 域名（可选，用于 SSL）

## 快速部署

### 1. 安装 Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

### 2. 克隆并配置

```bash
git clone https://github.com/your-org/cam.git
cd cam/server
```

生成安全令牌：

```bash
export CAM_TOKEN=$(openssl rand -hex 32)
echo "请保存此令牌: $CAM_TOKEN"
```

### 3. 使用 Docker Compose 启动

```bash
docker-compose up -d
```

验证：

```bash
curl http://localhost:3000/health
# {"status":"ok","timestamp":...}
```

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `CAM_TOKEN` | （必填） | 客户端认证令牌 |
| `CAM_PORT` | `3000` | 服务端口 |
| `CAM_BIND` | `0.0.0.0` | 监听地址（`127.0.0.1` 仅本地） |
| `CAM_CORS` | `*` | 允许的来源（逗号分隔） |
| `CAM_DB_PATH` | `/app/data/cam.db` | SQLite 数据库路径 |

## Nginx 反向代理（带 SSL）

安装 Nginx 和 Certbot：

```bash
sudo apt install nginx certbot python3-certbot-nginx
```

创建 `/etc/nginx/sites-available/cam`：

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

启用并获取 SSL 证书：

```bash
sudo ln -s /etc/nginx/sites-available/cam /etc/nginx/sites-enabled/
sudo certbot --nginx -d cam.yourdomain.com
sudo systemctl reload nginx
```

## Claude Code Hook 配置

将 Claude Code Hooks 指向公网 URL：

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

## 安全建议

1. **强令牌**：使用 `openssl rand -hex 32` 生成 CAM_TOKEN
2. **CORS 白名单**：生产环境设置 `CAM_CORS=https://yourdomain.com`
3. **速率限制**：当 `CAM_BIND=0.0.0.0` 时自动启用
4. **防火墙**：仅暴露 80、443 和 SSH 端口
5. **禁用注册**：考虑在生产环境禁用 `/api/agents/register` 端点

## 更新

```bash
cd cam/server
git pull
docker-compose down
docker-compose up -d --build
```
