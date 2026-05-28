# Fix Report: Bug #5

## Bug 摘要
detected agent 的 `projectPath` 返回 `"\\\\.\\pipe\\"`（Windows 命名管道路径）而非实际项目路径。前端显示无效的管道路径作为项目目录名。

## 根因分析
`register_detected_agents()` 直接将 `proc.cwd` 作为 `project_path` 传入 `register_agent()`，没有验证路径有效性。虽然 `extract_cwd_from_cmdline()` 已有跳过设备路径的逻辑，但某些情况下 cwd 仍可能包含无效值（如空字符串、Windows 设备路径 `\\.\pipe\`、`\\?\` 等）。同时，name 推导也直接使用原始 cwd，可能导致从无效路径推导出无意义的名称。

## 修复方案
在 `register_detected_agents()` 中：
1. 在 name 推导之前，先对 `proc.cwd` 进行过滤，排除空字符串和 Windows 设用路径（`\\.\`、`\\?\` 前缀）
2. 使用过滤后的 `project_path` 进行 name 推导，确保名称和路径的一致性
3. 无效路径被过滤为 `None`，前端收到 `null` 后会显示 fallback 名称

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `desktop/src-tauri/src/server/agent.rs` | 在 `register_detected_agents()` 中添加 cwd 路径过滤逻辑，将无效路径（空字符串、`\\.\`、`\\?\` 前缀）过滤为 `None`；name 推导改为使用过滤后的 `project_path` 而非原始 `proc.cwd` |

## 验证结果
- [x] cargo check 通过
- [x] cargo clippy 无新增警告（已有的 `too_many_arguments` 等为预存问题）
- [x] cargo test 全部 15 个测试通过

## 影响范围
- 仅影响 `register_detected_agents()` 函数
- 不影响 hook 注册的 agent（hook agent 有明确的 project path）
- 不影响进程检测逻辑（`detect.rs` 无需修改）
- 已有测试 `test_extract_cwd_from_cmdline_skip_device_paths` 验证了设备路径过滤的正确性
