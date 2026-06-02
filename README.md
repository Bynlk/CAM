# CAM - Claude Agent Monitor

Windows 中继服务 + Android/桌面端应用方案，实时监控 Claude Code Agent 运行状态。

## 架构

- **Server**: Node.js + Express 中继服务，支持 SSE 广播、SQLite 持久化、FCM 推送
- **Android**: Kotlin + Jetpack Compose 原生应用，含仪表盘和监控视图
- **Desktop**: Tauri v2 (Rust + TypeScript) 桌面客户端，含仪表盘、监控和设置

## 快速开始

### Server
```bash
cd server
npm install
CAM_TOKEN=your-secret CAM_PORT=3000 node src/app.js
```

### Android
用 Android Studio 打开 `android/`，同步 Gradle，然后在设备上运行。

### Desktop
```bash
cd desktop
npm install
npm run tauri dev
```

## 许可证

MIT
