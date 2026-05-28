# 自动执行提示词 — 前端UI全面优化

复制以下内容，粘贴到新对话中即可自动执行：

---

```
请执行 `docs/superpowers/plans/2026-05-29-frontend-ui-overhaul.md` 中的全部计划。

要求：
1. 按 Task 1 → Task 10 顺序依次执行，每个 Task 内的 Step 按顺序执行
2. 每个 Step 完成后立即执行下一步，不要等待确认
3. 每个 Task 完成后执行一次 `cd desktop && npx tsc --noEmit` 验证无报错
4. 每个 Task 完成后执行 git commit（commit message 已在计划中写好）
5. 如果某一步报错，修复后继续，不要停下来问
6. 最终完成后运行 `cd desktop && npm run build` 确认构建通过
7. 全部完成后给出简短汇总

计划文件路径: docs/superpowers/plans/2026-05-29-frontend-ui-overhaul.md
项目根目录: D:\WINAPPS\Desktop\Project\CAM
```
