# Fix Report: Bug #4

## Bug 摘要
`settings.json` 中每个事件（PreToolUse/PostToolUse/Stop）存在 2 条 CAM hook 条目：一条带 `cam-auto-hook` 标记，一条不带。导致每次 hook 事件产生 2 个重复的 HTTP 请求。

## 根因分析
`setup_hooks()` 函数通过 `has_cam_hook()` 检测是否已存在带 `cam-auto-hook` 标记的条目，如果没有则添加新条目。但该函数不会清理不带标记但 command 包含 `/api/hook` 的旧条目（可能来自旧版本 CAM 或手动添加）。结果是：旧的无标记条目保留，新的带标记条目被添加，每个事件出现 2 条 hook。

## 修复方案
在 `setup_hooks()` 的每个事件循环中，添加 `retain` 清理逻辑：在检查 `has_cam_hook` 之前，先移除不带 `cam-auto-hook` 标记但 command 包含 `/api/hook` 的重复条目。保留带标记的条目和非 CAM 的其他 hook。

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `desktop/src-tauri/src/server/hook_setup.rs` | 在 `setup_hooks()` 的 `has_cam_hook` 检查前添加 `event_hooks.retain(...)` 清理逻辑，移除无标记的重复 CAM hook 条目 |

## 验证结果
- [x] cargo check 通过
- [x] cargo clippy 无新增警告（已有的 `too_many_arguments` 等为预存问题）
- [x] cargo test 全部 15 个测试通过

## 影响范围
- 仅影响 `setup_hooks()` 函数的 hook 注册逻辑
- 不影响 `cleanup_hooks()` 的清理逻辑
- 不影响其他 API 或功能
- 每次启动时自动清理历史遗留的重复条目
