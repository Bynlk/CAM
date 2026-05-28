# Bug #4: projectPath 返回异常值 "\\.\pipe\" 而非实际路径

## 基本信息
- **发现时间**: 2026-05-28
- **测试阶段**: Phase 1 - 进程自动检测
- **测试用例**: 1.3.6 - /api/agents 接口返回格式
- **严重程度**: P2

## 重现步骤
1. 启动 CAM Desktop
2. 访问 `GET /api/agents`
3. 检查 detected-11428 的 projectPath 字段

## 预期结果
projectPath 应为实际项目目录路径（如 `D:\WINAPPS\Desktop\Project\CAM`）或 null

## 实际结果
detected-11428 的 projectPath 为 `"\\\\.\\pipe\\"`，这是一个 Windows 命名管道路径，不是有效的项目路径。

## 相关代码
- 文件: `desktop/src-tauri/src/server/detect.rs`（进程检测模块）
- 文件: `desktop/src-tauri/src/server/agent.rs` 第 244-253 行（名称推导逻辑）

## 修复建议
1. 在 `register_detected_agents` 中过滤掉无效的 cwd 路径（如 `\\.\pipe\`、空字符串等）
2. 对 Windows 命名管道路径进行特殊处理，将其视为 null
