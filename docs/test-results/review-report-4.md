# Review Report: Bug #4 — settings.json 重复 CAM Hook 条目

## 审查范围
- 修复文件: `desktop/src-tauri/src/server/hook_setup.rs` (第 70-93 行)
- 修复方案: 在 `setup_hooks()` 的 `has_cam_hook` 检查前添加 `retain` 清理逻辑

---

## 1. 正确性审查

### retain 逻辑分析

```rust
event_hooks.retain(|h| {
    let has_marker = /* 检查 cam-auto-hook 标记 */;
    if has_marker { return true; }  // 有标记的保留
    let is_old_cam = /* 检查 command 是否包含 "/api/hook" */;
    !is_old_cam  // 无标记但含 /api/hook 的移除，其余保留
});
```

判定逻辑:
| 条件 | 结果 | 说明 |
|------|------|------|
| 有 `cam-auto-hook` 标记 | 保留 | 当前版本的合法 hook |
| 无标记 + command 含 `/api/hook` | 移除 | 旧版本遗留的重复 hook |
| 无标记 + command 不含 `/api/hook` | 保留 | 用户自定义的其他 hook |

**结论: 逻辑正确。** 三路分支覆盖所有场景，不会误删用户 hook。

### 执行顺序审查

```
循环 event_name:
  1. retain() 清理无标记的旧 CAM hook     ← 新增
  2. has_cam_hook() 检查是否有带标记的 hook
  3. 如果没有，push 新的带标记 hook
```

**顺序正确。** 先清理旧条目，再判断是否需要添加新条目。避免了 "旧的没删又加了新的" 的问题。

### 边界场景验证

| 场景 | 预期行为 | 是否正确 |
|------|----------|----------|
| 首次运行 (无 hooks) | retain 无操作，添加带标记 hook | OK |
| 重复运行 (已有标记 hook) | retain 保留标记 hook，has_cam_hook=true，不重复添加 | OK |
| 从旧版升级 (无标记 hook 存在) | retain 移除旧条目，has_cam_hook=false，添加新条目 | OK |
| 混合状态 (旧 + 新共存) | retain 移除旧、保留新，has_cam_hook=true，不重复添加 | OK |
| 用户有非 CAM hook | retain 不影响 (command 不含 /api/hook) | OK |

---

## 2. 误删风险评估

### 误删条件
用户 hook 被误删需要同时满足:
1. hook entry 没有 `cam-auto-hook` 标记
2. hook entry 中某个子 hook 的 `command` 字段包含 `/api/hook` 子串

### 风险评估
- `/api/hook` 是 CAM 专用的 HTTP 端点路径
- 用户自定义 hook 的 command 通常是 shell 命令 (如 `npm test`, `git push`)
- 用户 hook 的 command 意外包含 `/api/hook` 的概率极低
- **潜在微风险**: `contains("/api/hook")` 是子串匹配，理论上会匹配 `/api/hook-custom` 等变体。但这种路径在实际场景中几乎不存在

**结论: 误删风险可忽略。**

---

## 3. 对 cleanup_hooks() 的影响

`cleanup_hooks()` (第 114-161 行) 仅通过 `CAM_MARKER` 标记识别 CAM hook 进行清理:
```rust
arr.retain(|h| !h.get("hooks")...any(|hh| hh.get(CAM_MARKER).is_some()))
```

- `cleanup_hooks()` 不依赖 `/api/hook` 子串匹配
- `setup_hooks()` 的 retain 逻辑在启动时执行，`cleanup_hooks()` 在关闭时执行
- 两者互不干扰

**结论: 不影响 cleanup_hooks() 的正常工作。**

---

## 4. 代码质量

| 项目 | 评价 |
|------|------|
| 代码风格 | 与文件现有风格一致 (闭包、链式调用) |
| 注释 | 第 70 行注释清晰说明了意图 |
| 可读性 | retain 闭包较长 (22 行)，但逻辑分层清晰 |
| 代码重复 | `has_marker` 逻辑与 `has_cam_hook()` 函数重复，可提取为辅助函数，但不影响正确性 |

---

## 5. 验证结果

- [x] `cargo check` — 编译通过
- [x] `cargo test` — 15/15 测试通过
- [x] 无新增 clippy 警告

---

## 审查结论

**APPROVED**

修复方案正确且安全:
1. retain 逻辑三路分支判定正确，不会误删用户 hook
2. 执行顺序 (先清理后检查) 避免了重复添加
3. 不影响 `cleanup_hooks()` 和其他功能
4. 覆盖了从旧版升级、重复运行、混合状态等所有边界场景

**备注**: `contains("/api/hook")` 采用子串匹配，未来若 CAM 端点路径变更需同步更新。建议后续可考虑提取 `has_marker` 为独立辅助函数减少重复。
