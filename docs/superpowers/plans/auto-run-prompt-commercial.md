# 自动执行提示词 — 商业级全面优化

复制以下内容，粘贴到新对话中即可自动执行：

---

```
请执行 `docs/superpowers/plans/2026-05-29-commercial-grade-overhaul.md` 中的全部计划。

这是将 CAM 桌面应用从原型升级为商业级产品的全面优化，包含 8 个子计划、128 个任务。

要求：
1. 按 Plan A → Plan H 顺序执行（A 是安全加固，必须最先完成）
2. 每个 Plan 内的 Task 按编号顺序执行，每个 Step 完成后立即执行下一步
3. Plan A（安全）和 Plan B（Rust 质量）是 P0 优先级，必须完整执行
4. 每个 Task 完成后执行 git commit（commit message 已在计划中写好）
5. 每个 Plan 完成后执行验证：
   - `cd desktop && npx tsc --noEmit`（前端类型检查）
   - `cd desktop/src-tauri && cargo test`（Rust 测试）
   - `cd desktop/src-tauri && cargo clippy -- -D warnings`（Rust lint）
   - `cd desktop && npm run build`（前端构建）
6. 如果某一步报错，修复后继续，不要停下来问
7. 最终完成后给出详细汇总（每个 Plan 的完成状态、修复数量、新增测试数量）

关键注意事项：
- Plan A 中删除 token 暴露端点后，前端可能需要同步修改
- Plan B 中删除 dead code 模块后，检查 Cargo.toml 依赖是否可以移除
- Plan C 中合并 utils 函数后，确保所有 import 路径正确
- Plan F 中 ESLint 可能发现大量现有问题，优先修复 error 级别，warn 可以后续处理

计划文件路径: docs/superpowers/plans/2026-05-29-commercial-grade-overhaul.md
项目根目录: D:\WINAPPS\Desktop\Project\CAM
```
