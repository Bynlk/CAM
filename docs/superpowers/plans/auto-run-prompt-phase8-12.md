# 自动执行提示词 — Phase 8-12 测试 + 全面代码审查

复制以下内容，粘贴到新对话中即可自动执行：

---

```
请执行 `docs/superpowers/plans/2026-05-29-phase8-12-test-and-review.md` 中的全部计划。

要求：
1. 按 Phase 8 → Phase 13 顺序依次执行，每个 Phase 内的用例按顺序执行
2. 每个用例完成后打勾标记，立即执行下一步，不要等待确认
3. Phase 8-12 是 UI 测试：如果需要启动 app 运行 `cd desktop && npm run tauri dev`，测试完毕后关闭
4. Phase 10-11 涉及 curl 命令测试 API，确保 embedded server 正在运行
5. Phase 13 是代码审查：逐文件审查 TypeScript、Rust、CSS，发现的问题直接修复
6. 如果某一步报错或测试失败，记录问题后修复，然后继续
7. 每个 Phase 完成后执行 git commit（commit message 已在计划中写好）
8. 最终完成后生成测试报告到 `docs/test-results/phase8-12-report.md`
9. 最终验证：`cd desktop && npx tsc --noEmit && cd src-tauri && cargo test && cargo clippy -- -D warnings`
10. 全部完成后给出简短汇总（通过/失败/修复数量）

计划文件路径: docs/superpowers/plans/2026-05-29-phase8-12-test-and-review.md
项目根目录: D:\WINAPPS\Desktop\Project\CAM
```
