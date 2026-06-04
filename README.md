# CAM - Claude Agent Monitor

![Server CI](https://github.com/Bynlk/CAM/actions/workflows/server-ci.yml/badge.svg)
![Desktop CI](https://github.com/Bynlk/CAM/actions/workflows/desktop-ci.yml/badge.svg)
![Android CI](https://github.com/Bynlk/CAM/actions/workflows/android-ci.yml/badge.svg)

实时监控 Claude Code CLI Agent 运行状态。Claude Code hooks 通过 HTTP 发送事件到中继服务，中继服务通过 SSE 广播到桌面端和 Android 客户端。

## 架构

```
Claude Code CLI --hook--> POST /api/hook --> Server parses event
  --> Updates agent state in SQLite
  --> Broadcasts via SSE
  --> Desktop/Android clients receive real-time updates
```

- **Server**: Node.js + Express 中继服务，支持 SSE 广播、SQLite 持久化、FCM 推送
- **Desktop**: Tauri v2 (Rust + TypeScript) 桌面客户端，内嵌 HTTP 服务器（单文件 exe）
- **Android**: Kotlin + Jetpack Compose 原生应用，含仪表盘和监控视图

详见 [docs/architecture.md](docs/architecture.md)。

## 快速开始

### Server
```bash
cd server
npm install
CAM_TOKEN=your-secret node src/app.js
```

### Desktop (推荐)
```bash
cd desktop
npm install
npm run tauri dev
```

桌面端会自动启动内嵌服务器，无需单独运行 Server。

### Android
用 Android Studio 打开 `android/`，同步 Gradle，然后在设备上运行。

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `CAM_PORT` | `3900` | 服务器端口 |
| `CAM_TOKEN` | 自动生成 | 认证 token |
| `CAM_BIND` | `127.0.0.1` | 绑定地址（`0.0.0.0` 允许局域网访问） |
| `CAM_CORS` | `*` | CORS 来源（逗号分隔） |
| `CAM_DB_PATH` | `~/.cam-desktop/cam.db` | 数据库路径 |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | - | Firebase 服务账号路径（可选，用于推送） |

详见 [server/.env.example](server/.env.example)。

## 开发

```bash
# Server 测试
cd server && npm test

# Desktop 类型检查
cd desktop && npx tsc --noEmit

# Desktop Rust 测试
cd desktop/src-tauri && cargo test
```

详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 故障排查

### 连接不上服务器
1. 确认服务器已启动且端口正确
2. 检查防火墙是否放行 `CAM_PORT`
3. 确认 token 一致

### Claude Code 没有发送事件
1. 检查 `~/.claude/settings.json` 中是否配置了 hooks
2. 桌面端会自动配置 hooks，重启桌面端即可

### Android 无法连接
1. 确保手机和电脑在同一局域网
2. 使用电脑的局域网 IP（非 localhost）
3. 设置 `CAM_BIND=0.0.0.0` 允许外部连接

## 许可证

MIT
