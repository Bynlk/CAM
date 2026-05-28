# Bug #3: ~/.claude/settings.json 中存在重复的 CAM Hook 条目

## 基本信息
- **发现时间**: 2026-05-28
- **测试阶段**: Phase 1 - 冷启动验证
- **测试用例**: 1.1.8 - 检查 cam-auto-hook 标记
- **严重程度**: P2

## 重现步骤
1. 打开 `~/.claude/settings.json`
2. 检查 `hooks.PreToolUse`、`hooks.PostToolUse`、`hooks.Stop` 三个事件的 hook 列表
3. 发现每个事件都有 2 条 CAM 相关 hook：一条带 `cam-auto-hook: true` 标记，一条不带

## 预期结果
每个事件应该只有一条 CAM hook（带 `cam-auto-hook: true` 标记的那条）

## 实际结果
每个事件有 2 条 CAM hook，导致每次 Claude Code 触发事件时会发送 2 次重复的 HTTP 请求到 `/api/hook`。

## 相关代码
- 文件: `~/.claude/settings.json`（运行时配置）
- 相关模块: `desktop/src-tauri/src/server/hook_setup.rs`

## 影响
- 每次 hook 事件会产生 2 个 HTTP 请求（1 个有效 + 1 个重复）
- 重复请求可能产生重复消息记录
- cleanup 只移除带 `cam-auto-hook` 标记的条目，不带标记的条目会残留

## 修复建议
1. 用户手动清理：删除不带 `cam-auto-hook: true` 标记的 hook 条目
2. 代码层面：在 `setup_hooks()` 中增加检测逻辑，如果发现同事件中存在不带标记但 command 包含 `/api/hook` 的条目，一并清理
