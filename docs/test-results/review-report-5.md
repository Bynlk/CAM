# Review Report: Bug #5 — projectPath 返回 "\\.\pipe\"

## 审查范围
- 修复文件: `desktop/src-tauri/src/server/agent.rs` (第 243-256 行)
- 修复方案: 在 `register_detected_agents()` 中过滤无效 Windows 设备路径

---

## 1. 正确性审查

### 路径过滤逻辑

```rust
let project_path = proc.cwd.as_deref().filter(|cwd| {
    !cwd.is_empty() && !cwd.starts_with("\\\\.\\") && !cwd.starts_with("\\\\?\\")
});
```

Rust 字符串字面量解析:
| 字面量 | 实际值 | 匹配场景 |
|--------|--------|----------|
| `"\\\\.\\"` | `\\.\` | Windows 设备命名空间 (如 `\\.\pipe\cc-daemon`) |
| `"\\\\?\\"` | `\\?\` | Windows 扩展长度路径前缀 |

**转义正确。** 四个反斜杠在 Rust 字面量中表示两个实际反斜杠。

### 过滤覆盖范围

| 路径类型 | 示例 | 是否过滤 | 说明 |
|----------|------|----------|------|
| 空字符串 | `""` | 是 | 无效路径 |
| 命名管道 | `\\.\pipe\cc-daemon` | 是 | Windows 设备路径 |
| 物理磁盘 | `\\.\PHYSICALDRIVE0` | 是 | Windows 设备路径 |
| 扩展路径 | `\\?\C:\very\long\path` | 是 | 扩展长度前缀 |
| UNC 路径 | `\\server\share\folder` | 否 | 有效的网络路径 |
| 本地路径 | `C:\Users\me\project` | 否 | 有效路径 |
| Unix 路径 | `/home/user/project` | 否 | 有效路径 |

**结论: 覆盖完整。** `\\.\` 和 `\\?\` 两个前缀覆盖了所有 Windows 设备路径。UNC 路径 (`\\server\`) 不会被误过滤。

### 防御纵深

系统现在有两层设备路径过滤:

```
层 1: detect.rs — extract_cwd_from_cmdline()
  → 从命令行参数提取 CWD 时跳过设备路径

层 2: agent.rs — register_detected_agents()  [本次修复]
  → 使用 proc.cwd 注册 agent 前再次过滤无效路径
```

两层过滤覆盖不同入口:
- 层 1 处理从命令行推断 CWD 的场景
- 层 2 处理 `proc.cwd` 直接来自操作系统的场景 (如 `std::env::current_dir()` 或 `/proc/PID/cwd`)

**结论: 防御纵深合理。** 即使层 1 未拦截 (如 OS 直接返回设备路径)，层 2 仍能过滤。

---

## 2. Name 推导一致性

修复前后对比:

```rust
// 修复前: 直接使用原始 proc.cwd
let name = proc.cwd.as_deref().and_then(|cwd| { ... })

// 修复后: 使用过滤后的 project_path
let name = project_path.and_then(|cwd| { ... })
```

当 `project_path` 为 `None` (无效路径被过滤) 时:
- `name` 推导走 fallback: `format!("Claude Code (PID {})", proc.pid)`
- `project_path` 传入 `register_agent()` 为 `None`
- 前端收到 `null` 后显示 fallback 名称

**结论: name 和 project_path 一致性得到保证。** 修复前可能出现 name 从 `\\.\pipe\` 推导出 `pipe` 这种无意义名称的问题，现在已修复。

---

## 3. 其他 Windows 特殊路径评估

| 路径类型 | 是否需要额外处理 | 原因 |
|----------|------------------|------|
| `CON`, `NUL`, `COM1` 等裸设备名 | 否 | 不是路径格式，不会出现在 CWD 中 |
| `C:\$Recycle.Bin\...` | 否 | 有效路径，只是隐藏目录 |
| `C:\System Volume Information` | 否 | 有效路径 |
| 短路径 (8.3 格式) | 否 | 如 `C:\PROGRA~1`，仍是有效路径 |
| 路径含空格 | 否 | 有效路径 |

**结论: 当前过滤范围足够，无需额外处理。**

---

## 4. 代码质量

| 项目 | 评价 |
|------|------|
| 代码风格 | 与文件现有风格一致，闭包 + 链式调用 |
| 注释 | 第 243 行注释清晰说明过滤意图 |
| 可读性 | 过滤条件一行完成，简洁明了 |
| 日志 | 第 265 行仍记录原始 `proc.cwd` (用于调试)，过滤后的值通过 `project_path` 使用，合理 |

---

## 5. 验证结果

- [x] `cargo check` — 编译通过
- [x] `cargo test` — 15/15 测试通过 (含 `test_extract_cwd_from_cmdline_skip_device_paths`)
- [x] 无新增 clippy 警告

---

## 审查结论

**APPROVED**

修复方案正确且完备:
1. 设备路径过滤覆盖 `\\.\` 和 `\\?\` 两个 Windows 设备前缀，无遗漏
2. 不会误过滤 UNC 路径 (`\\server\share`) 或其他有效路径
3. 与 detect.rs 形成合理的防御纵深
4. Name 推导使用过滤后的路径，保证一致性
5. 对 hook 注册的 agent 无影响 (hook agent 有明确的 project path)

**备注**: 当前过滤仅针对 Windows 设备路径。若未来需要支持其他 OS 的设备路径 (如 Linux `/dev/`)，可扩展过滤条件。
