# Windows Setup Guide

## Prerequisites

- Node.js 18+ installed
- npm installed
- Firebase service account JSON (for FCM push)

## Quick Start (Development)

```bash
cd server
npm install
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
node src/app.js
```

## Production Setup with PM2

### Install PM2 globally
```bash
npm install -g pm2
npm install -g pm2-windows-startup
```

### Configure environment
```bash
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
set FIREBASE_SERVICE_ACCOUNT_PATH=C:\path\to\firebase-service-account.json
```

### Start with PM2
```bash
cd server
pm2 start ecosystem.config.js
pm2 save
pm2-startup install
```

This will auto-start CAM server on Windows boot.

### View logs
```bash
pm2 logs cam-server
```

## Alternative: node-windows Service

```bash
cd server
npm run install-service
```

This installs CAM as a native Windows service that starts automatically.

## Configure Claude Code Hooks

```bash
cd server
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
npm run setup-hooks
```

This writes hook configurations to `~/.claude/settings.json`.

## Verify

```bash
curl http://localhost:3000/health
```

Should return: `{"status":"ok","timestamp":...}`

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| CAM_TOKEN | Yes | - | Bearer token for API auth |
| CAM_PORT | No | 3000 | Server listen port |
| CAM_DB_PATH | No | ./data/cam.db | SQLite database path |
| FIREBASE_SERVICE_ACCOUNT_PATH | No | - | Firebase service account JSON path |
