# CAM - Claude Agent Monitor

A Windows relay service + Android/Desktop app solution for monitoring Claude Code agents in real-time.

## Architecture

- **Server**: Node.js + Express relay service with SSE broadcast, SQLite persistence, FCM push
- **Android**: Kotlin + Jetpack Compose native app with dashboard and monitor views
- **Desktop**: Tauri v2 (Rust + TypeScript) desktop client with dashboard, monitor, and settings

## Quick Start

### Server
```bash
cd server
npm install
CAM_TOKEN=your-secret CAM_PORT=3000 node src/app.js
```

### Android
Open `android/` in Android Studio, sync Gradle, and run on device.

### Desktop
```bash
cd desktop
npm install
npm run tauri dev
```

## License

MIT
