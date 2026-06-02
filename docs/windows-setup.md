# Windows 部署指南

## 前置要求

- 已安装 Node.js 18+
- 已安装 npm
- Firebase 服务账号 JSON（用于 FCM 推送）

## 快速开始（开发环境）

```bash
cd server
npm install
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
node src/app.js
```

## 使用 PM2 部署生产环境

### 全局安装 PM2
```bash
npm install -g pm2
npm install -g pm2-windows-startup
```

### 配置环境变量
```bash
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
set FIREBASE_SERVICE_ACCOUNT_PATH=C:\path\to\firebase-service-account.json
```

### 使用 PM2 启动
```bash
cd server
pm2 start ecosystem.config.js
pm2 save
pm2-startup install
```

这将在 Windows 开机时自动启动 CAM 服务端。

### 查看日志
```bash
pm2 logs cam-server
```

## 替代方案：node-windows 服务

```bash
cd server
npm run install-service
```

这将把 CAM 安装为原生 Windows 服务，开机自动启动。

## 配置 Claude Code Hooks

```bash
cd server
set CAM_TOKEN=your-secret-token
set CAM_PORT=3000
npm run setup-hooks
```

这会将 Hook 配置写入 `~/.claude/settings.json`。

## 验证

```bash
curl http://localhost:3000/health
```

应返回：`{"status":"ok","timestamp":...}`

## 环境变量

| 变量 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| CAM_TOKEN | 是 | - | API 认证令牌 |
| CAM_PORT | 否 | 3000 | 服务端监听端口 |
| CAM_DB_PATH | 否 | ./data/cam.db | SQLite 数据库路径 |
| FIREBASE_SERVICE_ACCOUNT_PATH | 否 | - | Firebase 服务账号 JSON 路径 |
