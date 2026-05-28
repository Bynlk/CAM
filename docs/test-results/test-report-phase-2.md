# Phase 2 Test Report: Claude Code 实际使用联动

**Date**: 2026-05-28
**Tester**: Test Agent (Phase 2 & 5)
**Server**: http://localhost:3900 (port 3900, verified)

## 2.1 工具类型覆盖

### 2.1.1-2.1.12 PreToolUse Hook 测试

| # | Tool Name | Status | Notes |
|---|-----------|--------|-------|
| 2.1.1 | Read | PASS | eventType=tool_use, toolName=Read |
| 2.1.2 | Write | PASS | eventType=tool_use, toolName=Write |
| 2.1.3 | Edit | PASS | eventType=tool_use, toolName=Edit |
| 2.1.4 | Bash | PASS | eventType=tool_use, toolName=Bash |
| 2.1.5 | Grep | PASS | eventType=tool_use, toolName=Grep |
| 2.1.6 | Glob | PASS | eventType=tool_use, toolName=Glob |
| 2.1.7 | Agent | PASS | eventType=tool_use, toolName=Agent |
| 2.1.8 | WebFetch | PASS | eventType=tool_use, toolName=WebFetch |
| 2.1.9 | WebSearch | PASS | eventType=tool_use, toolName=WebSearch |
| 2.1.10 | NotebookEdit | PASS | eventType=tool_use, toolName=NotebookEdit |
| 2.1.11 | TaskCreate | PASS | eventType=tool_use, toolName=TaskCreate |
| 2.1.12 | Skill | PASS | eventType=tool_use, toolName=Skill |

All 12 tool types correctly mapped to `tool_use` event type with proper toolName preservation.

### PostToolUse Hook 测试

All 12 tool types correctly mapped to `tool_result` event type with proper toolName preservation.

**Result**: 24/24 PASS

## 2.2 工具调用详情验证

### 2.2.3 超长 tool_input 截断

| Item | Value |
|------|-------|
| Input size | 50,000 chars |
| Truncated | true |
| Output size | 32,784 chars (32KB + "... [truncated]") |
| Status | PASS |

Truncation limit: 32KB (`MAX_SIZE = 32 * 1024` in utils.rs)

### 2.2.4 超长 tool_result 截断

| Item | Value |
|------|-------|
| Input size | 50,000 chars |
| Truncated | true |
| Output size | 32,784 chars (32KB + "... [truncated]") |
| Status | PASS |

Same 32KB truncation limit applies to tool_result.

### 2.2.5 特殊字符 tool_input

| Item | Value |
|------|-------|
| Content | JSON with nested objects, quotes, backslashes, newlines, tabs |
| Status | PASS |

Special characters (JSON nesting, quotes, backslash, newlines) are correctly serialized and stored.

### 2.2.6 空 result

| Item | Value |
|------|-------|
| Content | empty string |
| Status | PASS |

Empty string result is handled without error. toolResult stored as empty string.

**Result**: 4/4 PASS

## 2.3 状态变化观察

### 2.3.1-2.3.4 状态转换序列

| Step | Action | Expected Status | Actual Status | Result |
|------|--------|-----------------|---------------|--------|
| 2.3.1 | Register agent | IDLE | IDLE | PASS |
| 2.3.2 | Check initial | IDLE | IDLE | PASS |
| 2.3.3 | PreToolUse | RUNNING | RUNNING | PASS |
| 2.3.4 | Stop | COMPLETED | COMPLETED | PASS |

Full lifecycle: IDLE -> RUNNING -> COMPLETED works correctly.

### 2.3.5 PreToolUse on COMPLETED Agent

| Item | Value |
|------|-------|
| HTTP Status | 201 (Created) |
| Agent Status After | COMPLETED (unchanged) |
| Message Stored | Yes |
| Result | **BUG** - See Bug 101 |

The server returns 201 but the status transition silently fails. The message is stored but the agent remains COMPLETED.

### 2.3.6 多 Agent 并行支持

| Agent | Registration | PreToolUse | Status |
|-------|-------------|------------|--------|
| test-parallel-1 | PASS | PASS | RUNNING (at time of test) |
| test-parallel-2 | PASS | PASS | RUNNING (at time of test) |
| test-parallel-3 | PASS | PASS | RUNNING (at time of test) |

Total agents at test time: 10, Running: 8 (includes 3 parallel + detected agents)

**Result**: 4/5 PASS, 1 BUG (2.3.5)

## 2.4 Monitor 页面数据

### 2.4.1 消息获取

| Item | Value |
|------|-------|
| Agent | test-agent-001 |
| Total Messages | 28 |
| hasMore | false |
| Status | PASS |

### 2.4.2 消息排序

| Item | Value |
|------|-------|
| Order | ASC by timestamp |
| Status | PASS |

Messages are returned in ascending chronological order (oldest first).

### 2.4.3 消息类型区分

| Event Type | Count |
|------------|-------|
| tool_use | 15 |
| tool_result | 14 |
| complete | 0 (Stop was sent to test-state-agent, not test-agent-001) |

All 12 tool types found in tool_use messages: Agent, Bash, Edit, Glob, Grep, NotebookEdit, Read, Skill, TaskCreate, WebFetch, WebSearch, Write.

Status: PASS

### 2.4.4 分页

| Page | Limit | Messages Returned | hasMore | Status |
|------|-------|-------------------|---------|--------|
| 1 | 3 | 3 | true | PASS |
| 2 (before cursor) | 3 | 3 | true | PASS |

Pagination with `limit` and `before` cursor parameters works correctly.

### 2.4.5 工具类型区分

**Status**: PASS (corrected - script bug used wrong property names)

The API correctly returns `eventType` and `toolName` in camelCase. Messages with `eventType=tool_use` have `toolName` set to the tool type. Messages with `eventType=tool_result` have `toolName` set and `toolResult` containing the output.

**Result**: 5/5 PASS (after correcting property name issue in test script)

## Summary

| Category | Pass | Fail | Bug | Total |
|----------|------|------|-----|-------|
| 2.1 Tool Types | 24 | 0 | 0 | 24 |
| 2.2 Details | 4 | 0 | 0 | 4 |
| 2.3 State | 4 | 0 | 1 | 5 |
| 2.4 Messages | 5 | 0 | 0 | 5 |
| **Total** | **37** | **0** | **1** | **38** |

### Bugs Found

- **Bug 101** (P1): PreToolUse on COMPLETED agent silently fails status transition, returns 201
