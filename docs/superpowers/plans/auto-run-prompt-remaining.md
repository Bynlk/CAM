# 自动执行提示词 — 剩余任务（23个）

复制以下内容，粘贴到新对话中即可自动执行：

---

```
请执行 `docs/superpowers/plans/2026-05-29-remaining-tasks.md` 中的全部计划。

这是 CAM 商业级优化的剩余 23 个任务。Plan A（安全）和 Plan B（Rust 质量）已全部完成。

要求：
1. 按文档中的顺序执行：Plan C 剩余 → Plan D → Plan E 剩余 → Plan F → Plan G 剩余 → Plan H
2. 每个 Task 完成后执行 git commit（commit message 已在计划中写好）
3. 每个 Plan 完成后执行验证：
   - `cd desktop && npx tsc --noEmit`
   - `cd desktop/src-tauri && cargo test`
   - `cd desktop/src-tauri && cargo clippy -- -D warnings`
   - `cd desktop && npm run build`
4. Plan F 安装 npm 依赖时如果网络超时，重试一次即可
5. Plan H 的 Vitest 测试必须全部通过
6. 如果某一步报错，修复后继续，不要停下来问
7. 最终完成后给出汇总（完成数量、验证结果）

计划文件路径: docs/superpowers/plans/2026-05-29-remaining-tasks.md
项目根目录: D:\WINAPPS\Desktop\Project\CAM
```
