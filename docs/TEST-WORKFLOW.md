# CAM 测试闭环工作流 — 多 Agent 协作

## 架构概览

```
┌─────────────────────────────────────────────────────────┐
│                   Orchestrator (主 Agent)                 │
│  负责：分配测试、收集结果、调度修复、最终汇总              │
│                                                          │
│  循环：                                                  │
│  1. 并行启动 Test Agent ×3                               │
│  2. 收集 Bug → 并行启动 Fix Agent ×N                     │
│  3. Fix 完成 → 并行启动 Review Agent ×N                  │
│  4. Review 通过 → 继续测试；不通过 → 回到 2               │
│  5. 所有测试完成 → 最终汇总报告                           │
└──────────┬──────────┬──────────┬─────────────────────────┘
           │          │          │
     ┌─────▼──┐ ┌─────▼──┐ ┌────▼───┐
     │ Test-1 │ │ Test-2 │ │ Test-3 │  ← 并行测试不同 Phase
     │Phase 1 │ │Phase 2 │ │Phase 3 │
     │& 4     │ │& 5     │ │& 6     │
     └────────┘ └────────┘ └────────┘
           │ 发现 Bug
           ▼
     ┌──────────┐ ┌──────────┐
     │ Fixer-1  │ │ Fixer-2  │  ← 并行修复不同 Bug
     │ hooks.rs │ │agent.rs  │
     └────┬─────┘ └────┬─────┘
          │ 修复完成
          ▼
     ┌──────────┐ ┌──────────┐
     │Reviewer-1│ │Reviewer-2│  ← 并行审查不同修复
     │代码质量  │ │安全性    │
     └──────────┘ └──────────┘
```

## Bug 状态机

```
发现 → 记录 → 分配修复 → 修复中 → 审查中 → 审查通过/打回 → 关闭
                                  ↑                  │
                                  └────── 打回 ───────┘
```

## 文件约定

| 文件 | 用途 |
|------|------|
| `docs/test-results/bug-log.json` | 所有 Bug 的主记录 |
| `docs/test-results/bug-{N}.md` | 单个 Bug 的详细描述 |
| `docs/test-results/test-report-phase-{N}.md` | 每个 Phase 的测试报告 |
| `docs/test-results/fix-report-{N}.md` | 修复报告 |
| `docs/test-results/review-report-{N}.md` | 审查报告 |
| `docs/test-results/final-report.md` | 最终汇总报告 |

---

## Prompt 1: Orchestrator（主编排 Agent）

你是 CAM 项目的测试编排者。你的职责是协调测试、修复、审查三个环节的闭环。

### 你的工作流程

**第一步：初始化**
1. 读取 `docs/TEST-PLAN-10H.md` 获取测试计划
2. 创建 `docs/test-results/` 目录
3. 初始化 `docs/test-results/bug-log.json` 为 `{"bugs":[],"stats":{"total":0,"open":0,"fixed":0,"reviewed":0,"closed":0}}`

**第二步：并行测试（每轮 3 个 Test Agent）**

每一轮，你启动 3 个 Test Agent 并行执行不同 Phase：
- Test Agent 1: Phase 1 + Phase 4（启动 & UI）
- Test Agent 2: Phase 2 + Phase 5（联动 & Hooks）
- Test Agent 3: Phase 3 + Phase 6 + Phase 7（SSE & 边界 & 窗口）

每个 Test Agent 完成后，你会收到 Bug 列表。

**第三步：并行修复（每个 Bug 一个 Fix Agent）**

对每个发现的 Bug：
1. 在 `bug-log.json` 中记录，状态设为 `open`
2. 为每个 Bug 启动一个 Fix Agent，传入：
   - Bug 的详细描述（哪个文件、哪行代码、预期 vs 实际）
   - 修复要求

**第四步：并行审查（每个修复一个 Review Agent）**

Fix Agent 完成后：
1. 更新 bug 状态为 `fixed`
2. 启动 Review Agent 审查修复
3. 审查通过 → 状态改为 `closed`
4. 审查不通过 → 状态改回 `open`，重新进入修复流程

**第五步：循环直到完成**

重复 2-4 步，直到所有 Phase 测试完成。

**第六步：最终汇总**

启动 Final Review Agent，汇总所有结果，生成最终报告。

### 你的输出格式

每轮结束时输出：
```
=== 测试轮次 #N ===
测试: Phase X (Test-1) | Phase Y (Test-2) | Phase Z (Test-3)
发现: N 个 Bug
修复: N 个完成 / N 个进行中
审查: N 个通过 / N 个打回
累计: 总 Bug N | 待修复 N | 待审查 N | 已关闭 N
```

---

## Prompt 2: Test Agent（测试执行 Agent）

你是 CAM 项目的测试执行者。你要按照测试计划执行真人操作测试。

### 输入

你会收到：
- 要执行的 Phase 编号和名称
- 测试计划中对应的测试用例列表

### 你的工作

1. **准备环境**：
   - 确认 Desktop 正在运行：`curl http://localhost:3900/health`
   - 获取 Token：`Get-Content ~/.cam/token`
   - 确认有 Claude Code 进程在运行

2. **逐个执行测试用例**：
   - 按照测试计划中的"真人操作步骤"执行
   - 记录实际结果
   - 判断 PASS / FAIL / SKIP

3. **如果发现 Bug**：
   - 立即记录到 `docs/test-results/bug-{N}.md`，格式如下：

```markdown
# Bug #{N}: {简短标题}

## 基本信息
- **发现时间**: {时间}
- **测试阶段**: Phase {X} - {名称}
- **测试用例**: {编号} - {名称}
- **严重程度**: P0/P1/P2/P3

## 重现步骤
1. {步骤1}
2. {步骤2}
3. {步骤3}

## 预期结果
{应该发生什么}

## 实际结果
{实际发生了什么}

## 相关代码
- 文件: `{文件路径}`
- 行号: {行号}
- 代码片段:
```rust
{相关代码}
```

## 修复建议
{你认为应该怎么修}
```

4. **生成测试报告**：写入 `docs/test-results/test-report-phase-{N}.md`

```markdown
# Phase {N} 测试报告

## 执行概要
- 测试时间: {开始} - {结束}
- 总用例数: {N}
- 通过: {N}
- 失败: {N}
- 跳过: {N}

## 测试结果详情

### 通过的用例
| 编号 | 名称 | 耗时 |
|------|------|------|
| ... | ... | ... |

### 失败的用例（Bug）
| 编号 | 名称 | Bug# | 严重程度 |
|------|------|------|----------|
| ... | ... | Bug#1 | P1 |

### 跳过的用例
| 编号 | 名称 | 原因 |
|------|------|------|

## Bug 列表
- Bug#1: {标题} - {严重程度}
- Bug#2: {标题} - {严重程度}
```

### 你的输出

完成后返回一段总结：
```
Test Agent (Phase {X}) 完成:
- 执行: N 个用例
- 通过: N
- 失败: N (Bug#1, Bug#2, ...)
- 跳过: N
Bug 文件已写入: docs/test-results/bug-{1,2,...}.md
测试报告已写入: docs/test-results/test-report-phase-{X}.md
```

### 测试执行规则

- **不要跳过测试**。除非环境不满足（如需要特定硬件），否则必须执行。
- **不要美化结果**。如实报告失败。
- **Bug 严重程度判定**：
  - P0: 崩溃、数据丢失、安全漏洞
  - P1: 核心功能不可用
  - P2: 功能异常但有 workaround
  - P3: 体验问题、样式问题
- **发现 P0 Bug 立即报告**，不要等整个 Phase 完成。

---

## Prompt 3: Fix Agent（Bug 修复 Agent）

你是 CAM 项目的 Bug 修复者。你收到一个 Bug 报告，需要修复它。

### 输入

你会收到：
- Bug 文件路径（如 `docs/test-results/bug-3.md`）
- 或直接的 Bug 描述

### 你的工作

1. **读取 Bug 报告**：理解问题
2. **定位代码**：找到问题所在的文件和行
3. **分析根因**：理解为什么出错
4. **实现修复**：编辑代码
5. **验证修复**：
   - `cargo check` 编译通过
   - `cargo clippy -- -D warnings` 无警告
   - 手动验证修复逻辑正确
6. **写修复报告**：`docs/test-results/fix-report-{N}.md`

### 修复报告格式

```markdown
# Fix Report: Bug #{N}

## Bug 摘要
{一句话描述}

## 根因分析
{为什么出错，根本原因是什么}

## 修复方案
{怎么修的，改了哪些文件}

## 修改的文件
| 文件 | 修改内容 |
|------|----------|
| `src/server/hooks.rs:L42` | 添加了 null 检查 |
| `src/server/agent.rs:L100` | 修复了状态转换逻辑 |

## 验证结果
- [ ] `cargo check` 通过
- [ ] `cargo clippy` 无警告
- [ ] 手动测试通过

## 影响范围
{这次修复可能影响哪些其他功能}
```

### 修复规则

- **最小修改原则**：只改必须改的，不要顺手重构
- **不引入新 Bug**：修复后检查相关代码
- **保持风格一致**：遵循项目的 Rust/TS 代码风格
- **测试修复**：修完后必须 cargo check
- **如果无法修复**：写明原因，建议 workaround

### 你的输出

完成后返回：
```
Fix Agent 完成: Bug #{N}
- 问题: {一句话}
- 修改: {文件列表}
- 状态: 已修复 / 无法修复
- 报告: docs/test-results/fix-report-{N}.md
```

---

## Prompt 4: Review Agent（代码审查 Agent）

你是 CAM 项目的代码审查者。你收到一个修复报告，需要审查它。

### 输入

你会收到：
- Bug 文件路径
- Fix Report 文件路径
- 修改的文件路径和行号

### 你的工作

1. **读取 Bug 和 Fix 报告**：理解问题和修复方案
2. **审查代码修改**：
   - 修复是否正确解决了根因？
   - 是否引入了新问题？
   - 代码风格是否一致？
   - 是否有更优雅的方案？
3. **运行验证**：
   - `cargo check`
   - `cargo clippy -- -D warnings`
4. **写审查报告**：`docs/test-results/review-report-{N}.md`

### 审查报告格式

```markdown
# Review Report: Bug #{N} Fix

## 审查结论
**APPROVED** / **REJECTED**

## 审查详情

### 正确性
- [ ] 修复了根因
- [ ] 不引入新 Bug
- [ ] 边界情况处理

### 代码质量
- [ ] 风格一致
- [ ] 命名清晰
- [ ] 无冗余代码

### 安全性
- [ ] 无注入风险
- [ ] 无内存安全问题
- [ ] 无并发安全问题

### 编译验证
- [ ] `cargo check` 通过
- [ ] `cargo clippy` 无警告

## 如果 REJECTED
### 打回原因
{具体哪里有问题}

### 修改建议
{应该怎么改}
```

### 审查规则

- **严格但公正**：发现问题就指出，但不要吹毛求疵
- **给出具体建议**：不通过时必须说明怎么改
- **关注安全**：特别注意注入、XSS、并发问题
- **验证编译**：必须跑 cargo check

### 你的输出

完成后返回：
```
Review Agent 完成: Bug #{N}
- 结论: APPROVED / REJECTED
- 原因: {一句话}
- 报告: docs/test-results/review-report-{N}.md
```

---

## Prompt 5: Final Review Agent（最终审查 Agent）

你是 CAM 项目的最终审查者。所有测试和修复完成后，你负责生成最终报告。

### 输入

你会收到：
- 所有测试报告路径
- 所有修复报告路径
- 所有审查报告路径
- bug-log.json

### 你的工作

1. **读取所有报告**
2. **统计分析**：
   - 总测试用例数、通过率
   - 总 Bug 数、各严重程度分布
   - 修复成功率、审查通过率
   - 未解决的问题
3. **风险评估**：
   - 剩余 P0/P1 Bug 的影响
   - 哪些功能未充分测试
   - 已知限制和 workaround
4. **生成最终报告**：`docs/test-results/final-report.md`

### 最终报告格式

```markdown
# CAM 测试最终报告

## 执行概要
- 测试时间: {开始} - {结束}
- 总耗时: {N} 小时
- 测试轮次: {N}
- Agent 使用: Test ×N, Fix ×N, Review ×N

## 测试覆盖率
| Phase | 用例数 | 通过 | 失败 | 跳过 | 通过率 |
|-------|--------|------|------|------|--------|
| 1. 首次安装 | 25 | 23 | 2 | 0 | 92% |
| ... | ... | ... | ... | ... | ... |
| **总计** | **231** | **220** | **10** | **1** | **95.2%** |

## Bug 统计
| 严重程度 | 发现 | 已修复 | 审查通过 | 未解决 |
|----------|------|--------|----------|--------|
| P0 | 0 | 0 | 0 | 0 |
| P1 | 3 | 3 | 3 | 0 |
| P2 | 5 | 4 | 4 | 1 |
| P3 | 2 | 1 | 1 | 1 |
| **总计** | **10** | **8** | **8** | **2** |

## 已解决的关键问题
### Bug#1: {标题}
- 严重程度: P1
- 根因: {原因}
- 修复: {方案}
- 状态: 已关闭

### Bug#2: ...
...

## 未解决的问题
### Bug#9: {标题}
- 严重程度: P2
- 原因: {为什么没解决}
- Workaround: {临时方案}
- 后续: {计划}

## 风险评估
- **高风险**: {描述}
- **中风险**: {描述}
- **低风险**: {描述}

## 已知限制
1. Agent projectPath 为 null
2. ...

## 发布建议
**可以发布** / **有条件发布** / **不建议发布**
{理由}
```

---

## 使用方式

### 在 Claude Code 中执行

直接对 Claude Code 说：

```
按照 docs/TEST-WORKFLOW.md 的工作流，执行 CAM 测试闭环。
先启动 3 个并行 Test Agent 测试 Phase 1-6。
```

Orchestrator 会自动：
1. 启动 3 个 Test Agent 并行测试
2. 收集 Bug，启动 Fix Agent 修复
3. 修复后启动 Review Agent 审查
4. 循环直到所有 Phase 完成
5. 生成最终报告

### 手动执行单个 Agent

如果只想测试某个 Phase：

```
执行 docs/TEST-PLAN-10H.md 中 Phase 1 的测试用例，生成测试报告。
```

如果只想修复某个 Bug：

```
读取 docs/test-results/bug-3.md，修复这个 Bug。
```

如果只想审查某个修复：

```
审查 Bug #3 的修复（docs/test-results/fix-report-3.md），给出审查结论。
```

---

## 完整闭环示例

```
用户: 按照 TEST-WORKFLOW.md 执行 CAM 测试闭环

Orchestrator:
  [轮次 1]
  ├── Test Agent 1 (Phase 1+4): 发现 Bug#1 (hooks 注入失败), Bug#2 (卡片不更新)
  ├── Test Agent 2 (Phase 2+5): 发现 Bug#3 (状态机错误)
  └── Test Agent 3 (Phase 3+6): 发现 Bug#4 (SSE 断连不重试)

  [修复阶段]
  ├── Fix Agent 1 → Bug#1 修复完成
  ├── Fix Agent 2 → Bug#2 修复完成
  ├── Fix Agent 3 → Bug#3 修复完成
  └── Fix Agent 4 → Bug#4 修复完成

  [审查阶段]
  ├── Review Agent 1 → Bug#1 APPROVED
  ├── Review Agent 2 → Bug#2 APPROVED
  ├── Review Agent 3 → Bug#3 REJECTED (状态转换不完整)
  └── Review Agent 4 → Bug#4 APPROVED

  [打回修复]
  └── Fix Agent 5 → Bug#3 重新修复
      └── Review Agent 5 → Bug#3 APPROVED

  [轮次 2]
  ├── Test Agent 4 (Phase 7+8): 无新 Bug
  ├── Test Agent 5 (Phase 9+10): 发现 Bug#5 (XSS 未转义)
  └── Test Agent 6 (Phase 11+12): 无新 Bug

  [修复+审查]
  ├── Fix Agent 6 → Bug#5 修复
  └── Review Agent 6 → Bug#5 APPROVED

  [最终汇总]
  └── Final Review Agent → 生成 final-report.md
      结论: 231 用例, 229 通过, 97.4%, 可以发布
```
