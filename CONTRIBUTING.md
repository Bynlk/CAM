# Contributing to CAM

感谢你对 CAM 项目的关注！以下是参与贡献的指南。

## 前置条件

- **Node.js** >= 18
- **Rust** 2021 edition (stable toolchain)
- **Android Studio** with SDK 35, Java 17
- **Git**

## 开发环境搭建

### Server
```bash
cd server
npm install
npm run dev          # 启动开发服务器 (hot reload)
npm test             # 运行测试
npm run lint         # 代码检查
```

### Desktop (Tauri v2)
```bash
cd desktop
npm install
npm run tauri dev    # 启动开发模式 (Vite + Rust hot reload)

# 仅前端
npm run build        # TypeScript 编译 + Vite 构建
npx tsc --noEmit     # TypeScript 类型检查

# 仅 Rust
cd src-tauri
cargo test           # 运行 Rust 测试
cargo clippy -- -D warnings  # 代码检查
```

### Android
```bash
cd android
./gradlew assembleDebug    # 构建 Debug APK
./gradlew test             # 运行单元测试
```

## Commit 规范

使用 `<type>(<scope>): <description>` 格式：

- **type**: `feat` / `fix` / `docs` / `style` / `refactor` / `test` / `chore`
- **scope**: `server` / `desktop` / `android` / `docs` / `root`
- **description**: 简短描述，使用英文

示例：
```
fix(server): handle SSE connection limit gracefully
feat(desktop): add dark mode support
docs: update API specification
```

## Pull Request 规范

1. 从 `main` 分支创建 feature 分支
2. 确保所有测试通过
3. 确保代码通过 lint 检查
4. PR 描述中说明改动内容和原因
5. 关联相关 Issue

## 代码风格

- **TypeScript**: strict mode，所有函数需要返回类型注解
- **Rust**: snake_case，使用 `tracing` 记录日志
- **CSS**: 使用 CSS 变量 (`var(--xxx)`)，不硬编码颜色
- **命名**: TS camelCase, Rust snake_case, CSS kebab-case

## 项目结构

```
cam/
├── server/          # Node.js + Express 中继服务
├── desktop/         # Tauri v2 桌面应用
├── android/         # Kotlin + Jetpack Compose Android 应用
└── docs/            # 架构文档、API 规范
```

## 问题反馈

- 使用 GitHub Issues 报告 Bug
- 使用 GitHub Discussions 进行功能讨论
- 标签说明：`bug` / `enhancement` / `documentation` / `good first issue`
