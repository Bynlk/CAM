# CAM 端到端测试计划书 — 10 小时累计测试

## 测试目标

验证单 exe 架构（Tauri Desktop 内嵌 HTTP Server）的完整功能链路，确保所有模块正常工作。本计划以**真人操作视角**编写，模拟真实用户的使用场景。

## 测试环境

- OS: Windows 11 Pro
- Node.js: v24+
- Rust: edition 2021
- Claude Code: 已安装，多个实例运行中
- 测试工具：浏览器 DevTools、PowerShell、curl

## 测试覆盖维度

| 维度 | 说明 |
|------|------|
| 功能正确性 | 每个功能按预期工作 |
| 实时性 | SSE 推送、状态变化的延迟 |
| 容错性 | 异常输入、网络中断、进程崩溃 |
| 性能 | 内存、CPU、数据库大小 |
| 安全性 | Token、XSS、注入 |
| UI/UX | 布局、动画、空状态、错误提示 |
| 数据持久化 | 重启后数据不丢失 |
| 并发 | 多 Agent、多 SSE 客户端 |

---

## Phase 1: 首次安装与启动体验 (2h)

> 模拟场景：用户第一次拿到 CAM，双击 exe 安装使用。

### 1.1 冷启动 — 首次运行 (45min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 1.1.1 | 干净环境启动 | 删除 `~/.cam-desktop/cam.db`、`~/.cam/token`、`~/.cam/port`，然后双击 exe | 窗口在 3 秒内正常打开，无报错弹窗 |
| 1.1.2 | 数据库自建 | 启动后检查 `~/.cam-desktop/cam.db` 是否存在 | 文件存在，大小 > 0 |
| 1.1.3 | Token 自动生成 | 打开 `~/.cam/token` 查看内容 | 文件存在，48 位字母数字字符串，无特殊字符 |
| 1.1.4 | Token 唯一性 | 删除 token 文件重启，重复 3 次 | 每次生成不同的 token |
| 1.1.5 | 端口文件写入 | 打开 `~/.cam/port` 查看内容 | 文件存在，内容为 `3900` |
| 1.1.6 | 服务器就绪 | 打开浏览器访问 `http://localhost:3900/health` | 页面显示 `{"status":"ok"}` |
| 1.1.7 | 配置端点 | 访问 `http://localhost:3900/api/config` | JSON 含 port=3900、token 非空、bind="127.0.0.1" |
| 1.1.8 | Hooks 自动注入 | 用文本编辑器打开 `~/.claude/settings.json`，搜索 `cam-auto-hook` | 找到 3 条 hook 记录 (PreToolUse/PostToolUse/Stop) |
| 1.1.9 | Hook 命令正确 | 检查 hook 中的 POST 地址和 Bearer token | URL 含正确端口，token 与 `~/.cam/token` 一致 |
| 1.1.10 | Hook 命令格式 | 检查 hook 的 command 字段 | 格式为 `node -e "fetch(...)"` 或等效 HTTP POST |
| 1.1.11 | 窗口标题 | 观察窗口标题栏 | 显示 "CAM" 或 "Claude Agent Monitor" |
| 1.1.12 | 窗口大小 | 观察窗口默认尺寸 | 合理大小（如 1200x800），不超出屏幕 |
| 1.1.13 | 启动耗时 | 用秒表计时从双击到窗口出现 | < 3 秒 |

### 1.2 重复启动与端口冲突 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 1.2.1 | 正常重启 | 关闭 Desktop 窗口，等待 2 秒，再次双击 exe | 窗口正常打开，端口仍为 3900 |
| 1.2.2 | 快速重启 | 关闭后立即（< 1 秒）重新打开 | 正常启动，不报端口冲突 |
| 1.2.3 | 端口 3900 被占 | 用 `python -m http.server 3900` 占住端口，再启动 Desktop | Desktop 正常启动，`~/.cam/port` 显示 3901 |
| 1.2.4 | 端口 3900-3909 全占 | 占住 3900-3909，启动 Desktop | 自动使用 3910，或显示友好错误 |
| 1.2.5 | 端口释放恢复 | 关闭占端口的进程，重启 Desktop | 端口恢复为 3900 |
| 1.2.6 | 多实例 | 已有一个 Desktop 运行中，再双击一次 exe | 第二个实例提示冲突或静默退出，不产生两个窗口 |
| 1.2.7 | 端口文件一致性 | 启动后检查 `~/.cam/port` 与实际监听端口一致 | 文件内容 = 实际端口 |

### 1.3 进程自动检测 (45min)
> 场景：用户已经开了几个 Claude Code 终端，然后打开 CAM。

| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 1.3.1 | 启动前有进程 | 先在 2 个终端各运行 `claude`，再打开 Desktop | Dashboard 在 5 秒内显示 2 个 Agent 卡片 |
| 1.3.2 | Agent 命名 | 观察卡片上的 Agent 名称 | 显示 `Claude Code (PID xxxx)` 格式 |
| 1.3.3 | PID 正确 | 对比卡片 PID 与 `tasklist` 中的 claude.exe PID | PID 一致 |
| 1.3.4 | 状态为运行中 | 观察 Agent 卡片状态标签 | 绿色圆点 + "RUNNING" 文字 |
| 1.3.5 | 心跳持续 | 打开 Dashboard 后什么都不做，等待 60 秒 | Agent 仍为 RUNNING，未变成 ERROR |
| 1.3.6 | 心跳间隔 | 观察 F12 Network 中的轮询请求 | 每 10 秒一次 GET /api/agents |
| 1.3.7 | 进程退出 | 在终端按 Ctrl+C 退出一个 Claude Code，等待 25 秒 | 对应 Agent 卡片从 Dashboard 消失 |
| 1.3.8 | 退出后列表 | 退出一个后检查 Agent 列表 | 只剩 1 个 Agent，总数正确 |
| 1.3.9 | 新进程出现 | 打开新终端运行 `claude`，等待 25 秒 | Dashboard 出现新的 Agent 卡片 |
| 1.3.10 | 全部退出 | 关闭所有 Claude Code 终端，等待 30 秒 | Dashboard 显示"暂无 Agent"空状态 |
| 1.3.11 | 全部恢复 | 重新打开 3 个 Claude Code 终端 | Dashboard 依次出现 3 个新卡片 |
| 1.3.12 | 快速启停 | 3 秒内启动再关闭一个 Claude Code | 不产生 ERROR 状态的残留 Agent |

### 1.4 首次使用引导感 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 1.4.1 | 无 Agent 时提示 | 确保没有 Claude Code 运行，打开 Dashboard | 显示空状态提示文字，如"等待 Claude Code 连接..." |
| 1.4.2 | 空状态图标 | 观察空状态区域 | 有友好的图标或插图（不只是文字） |
| 1.4.3 | 错误状态恢复 | 断网或停服务器，观察 UI | 显示加载失败状态，有"前往设置"按钮 |
| 1.4.4 | 设置按钮可点 | 点击"前往设置"按钮 | 跳转到设置页面 |

---

## Phase 2: Claude Code 实际使用联动 (2h)

> 场景：用户在 Claude Code 中正常编码，同时打开 CAM 观察。

### 2.1 全工具类型覆盖 (45min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 2.1.1 | Read 文件 | 在 Claude Code 中让它读一个文件 | Dashboard 显示当前工具 "Read"，消息列表出现 tool_use |
| 2.1.2 | Write 文件 | 让 Claude Code 写一个新文件 | 工具名变为 "Write"，tool_input 含 file_path 和 content |
| 2.1.3 | Edit 文件 | 让 Claude Code 编辑已有文件 | 工具名变为 "Edit"，tool_input 含 old_string/new_string |
| 2.1.4 | Bash 命令 | 让 Claude Code 执行 `ls` | 工具名变为 "Bash"，tool_input 含 command |
| 2.1.5 | Grep 搜索 | 让 Claude Code 搜索代码 | 工具名变为 "Grep"，tool_input 含 pattern |
| 2.1.6 | Glob 搜索 | 让 Claude Code 查找文件 | 工具名变为 "Glob"，tool_input 含 pattern |
| 2.1.7 | Agent 子任务 | 让 Claude Code 使用 Agent 工具 | 工具名变为 "Agent"，Monitor 显示子任务 |
| 2.1.8 | WebFetch | 让 Claude Code 抓取网页 | 工具名变为 "WebFetch"，tool_input 含 url |
| 2.1.9 | WebSearch | 让 Claude Code 搜索网络 | 工具名变为 "WebSearch"，tool_input 含 query |
| 2.1.10 | NotebookEdit | 让 Claude Code 编辑 Jupyter notebook | 工具名变为 "NotebookEdit" |
| 2.1.11 | TaskCreate | 让 Claude Code 创建任务 | 工具名变为 "TaskCreate" |
| 2.1.12 | Skill 调用 | 让 Claude Code 触发 skill | 工具名显示 "Skill" 或对应工具名 |

### 2.2 工具调用详情验证 (20min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 2.2.1 | 工具输入显示 | 点击一条 tool_use 消息 | 展开显示工具输入参数（如 file_path、command） |
| 2.2.2 | 工具结果显示 | 点击一条 tool_result 消息 | 展开显示工具执行结果 |
| 2.2.3 | 超长输入截断 | 让 Claude Code 读一个 10000 行文件 | tool_result 显示截断标记，不卡顿 |
| 2.2.4 | 超长输入截断 | 让 Claude Code 编辑一个很长的文件 | tool_input 截断，truncated=true |
| 2.2.5 | 特殊字符 | tool_input 含 JSON 嵌套、引号、换行 | 正确显示，不破坏布局 |
| 2.2.6 | 空结果 | 让 Claude Code 执行一个无输出的命令 | tool_result 正常显示（空或提示） |

### 2.3 状态变化观察 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 2.3.1 | IDLE→RUNNING | 在空闲的 Claude Code 中提问 | Agent 状态从 IDLE 变为 RUNNING，卡片移到顶部 |
| 2.3.2 | RUNNING→COMPLETED | 让 Claude Code 完成一个简单任务 | Agent 状态变为 COMPLETED，卡片颜色变化 |
| 2.3.3 | COMPLETED→IDLE | 等待一段时间 | Agent 状态从 COMPLETED 变为 IDLE |
| 2.3.4 | RUNNING→ERROR | 让 Claude Code 遇到致命错误 | Agent 状态变为 ERROR，红色指示 |
| 2.3.5 | 新任务开始 | 在 COMPLETED 的 Claude Code 中继续提问 | Agent 状态从 COMPLETED 回到 RUNNING |
| 2.3.6 | 多 Agent 并行 | 同时在 3 个终端用 Claude Code 执行不同任务 | Dashboard 显示 3 个 RUNNING 卡片，各自独立更新 |
| 2.3.7 | Thinking 状态 | 让 Claude Code 处理复杂问题 | 消息列表出现 "[Thinking...]" 和 "[Thinking complete]" |
| 2.3.8 | 连续快速操作 | 在 Claude Code 中快速连续提问 | 消息不丢失，状态正确切换 |

### 2.4 Monitor 页面深度使用 (45min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 2.4.1 | 进入 Monitor | 点击一个 Agent 卡片 | 跳转到 Monitor 页面，显示该 Agent 的消息列表 |
| 2.4.2 | 消息排序 | 观察消息顺序 | 按时间正序排列（最早的在上面） |
| 2.4.3 | 消息类型区分 | 观察不同消息的样式 | tool_use、tool_result、complete、error 各有不同的气泡样式/颜色 |
| 2.4.4 | 消息时间戳 | 观察每条消息的时间 | 显示相对时间（如 "3 秒前"）或绝对时间 |
| 2.4.5 | 返回 Dashboard | 点击返回按钮或面包屑 | 回到 Dashboard 页面 |
| 2.4.6 | 切换 Agent | 在 Dashboard 点击另一个 Agent 卡片 | Monitor 显示另一个 Agent 的消息 |
| 2.4.7 | 消息截断 | 让 Claude Code 读一个超大文件 | tool_result 显示截断标记 "..."，不卡顿 |
| 2.4.8 | 长消息滚动 | Agent 有 100+ 条消息 | 页面可滚动，滚动流畅 |
| 2.4.9 | 实时追加 | 在 Monitor 页面时 Claude Code 继续工作 | 新消息自动追加到底部 |
| 2.4.10 | 消息计数同步 | Monitor 页面显示的消息数与 Dashboard 的 messageCount 一致 | 数字一致 |

---

## Phase 3: SSE 实时推送验证 (1.5h)

### 3.1 浏览器 DevTools 深度观察 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 3.1.1 | SSE 连接建立 | 打开 F12 → Network → 找 `/api/stream` 请求 | 状态 200，Type 为 `eventsource` |
| 3.1.2 | 握手消息 | 观察 SSE 流的第一条数据 | 收到 `: connected` 注释行 |
| 3.1.3 | 事件接收 | 在 Claude Code 中执行操作 | SSE 流中出现 `event: message` 和 `event: agent_update` |
| 3.1.4 | 数据格式 — message | 展开一条 message 事件 | JSON 含 agentId/type/content/toolName/toolInput/toolResult/timestamp |
| 3.1.5 | 数据格式 — agent_update | 展开一条 agent_update 事件 | JSON 含 id/status/name/currentTool/messageCount/lastMessage |
| 3.1.6 | 事件顺序 | 发送 PreToolUse 后紧跟 PostToolUse | SSE 收到的顺序与发送顺序一致 |
| 3.1.7 | 多标签页 | 在 Chrome 开 3 个标签页都打开 Desktop | 3 个 SSE 连接都正常接收事件 |
| 3.1.8 | Keep-alive | 等待 60 秒无事件 | SSE 连接不断开（有心跳或 keep-alive） |
| 3.1.9 | Content-Type | 检查 SSE 响应头 | Content-Type 为 `text/event-stream` |
| 3.1.10 | CORS 头 | 检查 SSE 响应头 | 无 CORS 错误（同源请求） |

### 3.2 断线与重连 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 3.2.1 | 服务器停止 | 在 Desktop 运行时，停止内置服务器 | Desktop 显示"连接中断"提示 banner |
| 3.2.2 | 断线提示样式 | 观察断线 banner 的位置和样式 | 不遮挡主要内容，有重试按钮 |
| 3.2.3 | 自动重连 | 恢复服务器 | banner 自动消失，数据恢复更新 |
| 3.2.4 | 重连延迟 | 从服务器恢复到 banner 消失 | < 5 秒（EventSource 自动重连间隔） |
| 3.2.5 | 网络中断 | 断开 WiFi 或禁用网络适配器 | Desktop 显示断线提示 |
| 3.2.6 | 网络恢复 | 重新连接 WiFi | Desktop 自动恢复连接 |
| 3.2.7 | 重连后数据 | 断线期间 Claude Code 有新活动，重连后检查 | 通过轮询获取最新数据，不丢失状态 |
| 3.2.8 | 反复断连 | 连续断开/恢复 5 次 | 每次都能正常重连，无内存泄漏 |

### 3.3 Agent 过滤与动态端口 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 3.3.1 | Agent 过滤 | `curl -N "localhost:3900/api/stream?agentId=xxx"` | 只收到该 Agent 的事件 |
| 3.3.2 | 过滤不影响其他 | 一个 SSE 连接过滤 Agent A，另一个不过滤 | 未过滤的收到所有事件，过滤的只收 A |
| 3.3.3 | 3901 端口启动 | 占住 3900，启动 Desktop | SSE 连接到 3901，功能正常 |
| 3.3.4 | 端口文件更新 | 检查 `~/.cam/port` | 内容为 `3901` |
| 3.3.5 | Hook 端口同步 | 检查 `~/.claude/settings.json` 中的 hook URL | POST 地址使用 3901 |
| 3.3.6 | 切换回 3900 | 释放 3900，重启 Desktop | SSE 连接回到 3900 |

---

## Phase 4: Dashboard UI 完整交互 (2h)

### 4.1 Agent 卡片视觉与交互 (45min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 4.1.1 | 卡片渲染 | 有 Agent 时打开 Dashboard | 网格布局显示 Agent 卡片，间距均匀 |
| 4.1.2 | 卡片 hover | 鼠标悬停在 Agent 卡片上 | 有 hover 效果（阴影、边框变化等） |
| 4.1.3 | 卡片点击 | 点击任意 Agent 卡片 | 跳转到该 Agent 的 Monitor 页面 |
| 4.1.4 | 状态圆点 — RUNNING | Agent 为 RUNNING | 绿色圆点 + "RUNNING" 标签 |
| 4.1.5 | 状态圆点 — ERROR | Agent 为 ERROR | 红色圆点 + "ERROR" 标签 |
| 4.1.6 | 状态圆点 — COMPLETED | Agent 为 COMPLETED | 蓝色/灰色圆点 + "COMPLETED" 标签 |
| 4.1.7 | 状态圆点 — IDLE | Agent 为 IDLE | 灰色圆点 + "IDLE" 标签 |
| 4.1.8 | 状态动画 | RUNNING 状态的圆点 | 有呼吸动画或脉冲效果 |
| 4.1.9 | 当前工具显示 | Claude Code 正在执行 Read | 卡片上显示工具名 "Read" |
| 4.1.10 | 工具图标 | 观察工具名旁边的图标 | 有对应的工具图标（如 Read 有文件图标） |
| 4.1.11 | 消息计数 | Claude Code 执行了 5 次工具调用 | messageCount 显示 5 |
| 4.1.12 | 最后消息 | Claude Code 最后一次调用是 Bash | 卡片显示最后消息摘要，截断合理长度 |
| 4.1.13 | 运行时长 | Agent 运行了 2 分钟 | 显示 "运行 2m" 或类似时长 |
| 4.1.14 | Agent 名称 | 观察 Agent 名称显示 | 名称不溢出，过长时有省略号 |
| 4.1.15 | 卡片动画 | Agent 状态从 RUNNING 变为 COMPLETED | 有过渡动画，不突兀 |

### 4.2 筛选功能 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 4.2.1 | 全部筛选 | 有 RUNNING + COMPLETED + ERROR Agent，点击"全部"按钮 | 显示所有 Agent |
| 4.2.2 | 运行中筛选 | 点击"运行中"按钮 | 只显示 RUNNING 状态的 Agent，其他隐藏 |
| 4.2.3 | 完成筛选 | 点击"完成"按钮 | 只显示 COMPLETED 状态的 Agent |
| 4.2.4 | 出错筛选 | 点击"出错"按钮 | 只显示 ERROR 状态的 Agent |
| 4.2.5 | 空闲筛选 | 点击"空闲"按钮 | 只显示 IDLE 状态的 Agent |
| 4.2.6 | 筛选按钮高亮 | 点击某个筛选按钮 | 该按钮高亮，其他不高亮 |
| 4.2.7 | 筛选切换 | 快速连续点击不同筛选按钮 | UI 平滑切换，无闪烁 |
| 4.2.8 | 筛选 + 实时更新 | 选中"运行中"筛选，然后有 Agent 变为 COMPLETED | 该 Agent 自动从列表消失 |
| 4.2.9 | 筛选 + 新 Agent | 选中"运行中"筛选，新检测到一个 RUNNING Agent | 新 Agent 出现在列表中 |
| 4.2.10 | 筛选结果计数 | 选中某个筛选 | 显示当前筛选下的 Agent 数量（如有） |

### 4.3 排序验证 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 4.3.1 | 默认排序 | 有 IDLE/COMPLETED/ERROR/RUNNING 各一个 | 排列顺序：RUNNING → ERROR → COMPLETED → IDLE |
| 4.3.2 | 状态变化排序 | 一个 IDLE Agent 变为 RUNNING | 该卡片自动移到最前面 |
| 4.3.3 | 同状态排序 | 3 个都是 RUNNING | 按更新时间或创建时间排列 |
| 4.3.4 | 动态排序 | 正在观察时一个 Agent 完成 | 卡片自动移到后面，无闪烁 |

### 4.4 定时刷新与轮询 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 4.4.1 | 自动刷新 | 打开 Dashboard 什么都不做，等待 15 秒 | Agent 数据自动更新（F12 Network 可见每 10s 的 GET 请求） |
| 4.4.2 | 刷新无闪烁 | 观察 30 秒内的自动刷新 | 卡片更新时无闪烁、无布局跳动 |
| 4.4.3 | 刷新无重复 | 观察刷新后的卡片 | 不出现重复卡片 |
| 4.4.4 | 服务器断开 | 刷新期间服务器不可用 | 静默失败，不弹错误，不卡 UI |
| 4.4.5 | SSE + 轮询协同 | SSE 推送更新的同时轮询也触发 | 不出现重复数据或闪烁 |

### 4.5 空状态与错误状态 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 4.5.1 | 无 Agent 空状态 | 确保没有 Claude Code 运行，打开 Dashboard | 显示友好的空状态提示 |
| 4.5.2 | 空状态到有 Agent | 在空状态下启动一个 Claude Code | 平滑过渡到卡片显示 |
| 4.5.3 | 有 Agent 到全退出 | 所有 Claude Code 退出后 | 自动回到空状态 |
| 4.5.4 | 服务器不可用 | 停止 Desktop 后端，刷新页面 | 显示错误状态 + "前往设置"按钮 |
| 4.5.5 | 错误恢复 | 服务器恢复后 | 自动恢复到正常状态 |
| 4.5.6 | 设置按钮 | 点击"前往设置" | 跳转到设置页面 |

---

## Phase 5: Hooks 生命周期完整验证 (1h)

### 5.1 自动配置验证 (20min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 5.1.1 | 启动自动注入 | 删除 settings.json 中的 cam-auto-hook，重启 Desktop | 自动添加 3 条 hook |
| 5.1.2 | 不重复注入 | 正常退出再启动 Desktop | hook 数量不变，不重复 |
| 5.1.3 | 保留已有 hook | settings.json 有 Prettier hook，启动 Desktop | Prettier hook 保留，cam-auto-hook 追加 |
| 5.1.4 | Hook 内容正确 | 用编辑器查看 hook 命令 | 包含正确的端口和 token |
| 5.1.5 | 3 种 hook 都存在 | 检查 settings.json | PreToolUse、PostToolUse、Stop 各一条 |
| 5.1.6 | Hook 命令可执行 | 复制 hook 命令在终端手动执行 | 能成功 POST 到服务器 |

### 5.2 清理验证 (20min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 5.2.1 | 正常退出清理 | 关闭 Desktop 窗口（点 X） | settings.json 中 cam-auto-hook 被移除 |
| 5.2.2 | 其他 hook 保留 | 退出前有 Prettier hook | 退出后 Prettier hook 仍在 |
| 5.2.3 | 其他 hook 格式不变 | 退出前有格式化的 hook | 退出后 hook 格式不变（不破坏缩进） |
| 5.2.4 | 重复退出 | 连续退出 3 次 | 每次都正确清理，不报错 |
| 5.2.5 | settings.json 合法 | 退出后验证 JSON 格式 | `jq . ~/.claude/settings.json` 不报错 |
| 5.2.6 | 空 settings.json | settings.json 为空 `{}` 时退出 | 不报错，文件保持 `{}` |

### 5.3 Hook 端到端触发 (20min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 5.3.1 | PreToolUse 触发 | 在 Claude Code 中执行任何操作 | Desktop 实时收到事件，Monitor 显示新消息 |
| 5.3.2 | PostToolUse 触发 | 工具执行完成 | Monitor 显示 tool_result 消息 |
| 5.3.3 | Stop 触发 | Claude Code 任务完成 | Agent 状态变为 COMPLETED |
| 5.3.4 | Notification 触发 | Claude Code 遇到错误 | Agent 状态变为 ERROR |
| 5.3.5 | Hook 失败不影响 Claude Code | 服务器不可用时 Claude Code 执行操作 | Claude Code 正常工作，不受 hook 失败影响 |
| 5.3.6 | Hook 恢复 | 服务器恢复后 Claude Code 继续操作 | 事件重新被接收 |

---

## Phase 6: 边界情况与压力测试 (2h)

### 6.1 异常输入 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 6.1.1 | 空 body 请求 | `curl -X POST localhost:3900/api/hook` 不带 body | 400 错误，服务器不崩溃 |
| 6.1.2 | 无效 JSON | `curl -X POST localhost:3900/api/hook -d "not json"` | 400 错误 |
| 6.1.3 | 不存在的 Agent | `curl -X POST localhost:3900/api/hook -d '{"agentId":"fake","event":"PreToolUse","data":{}}'` | 404 错误 |
| 6.1.4 | 超长 tool_input | 发送 tool_input 为 100KB 字符串 | 截断处理，不崩溃，truncated=true |
| 6.1.5 | emoji/中文名 | Agent name 含 emoji 🎉 和中文 "测试Agent" | 正确存储，前端正常显示 |
| 6.1.6 | 并发 hook | 同时发 10 个 POST /api/hook | 全部正确处理，消息完整 |
| 6.1.7 | XSS 尝试 | Agent name 含 `<script>alert(1)</script>` | 前端转义显示，不执行脚本 |
| 6.1.8 | SQL 注入 | agentId 含 `'; DROP TABLE agents;--` | 无影响，参数化查询防护 |
| 6.1.9 | 路径遍历 | tool_input 含 `../../etc/passwd` | 正确存储为字符串，不触发文件操作 |
| 6.1.10 | 超长 Agent ID | agentId 为 10000 字符 | 截断或拒绝，不崩溃 |
| 6.1.11 | 空 event 字段 | POST body 含 `{"agentId":"x","event":"","data":{}}` | 返回错误或忽略 |
| 6.1.12 | 未知 event 类型 | POST body 含 `{"agentId":"x","event":"UnknownEvent","data":{}}` | 正常处理，不崩溃 |
| 6.1.13 | null data | POST body 含 `{"agentId":"x","event":"PreToolUse","data":null}` | 返回 400 错误 |
| 6.1.14 | 嵌套 JSON | tool_input 为 5 层嵌套 JSON | 正确序列化存储 |

### 6.2 长时间稳定性 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 6.2.1 | 内存观察 | 运行 Desktop 1 小时，期间 Claude Code 持续工作 | 任务管理器中 Desktop 内存无明显增长（< 200MB） |
| 6.2.2 | CPU 观察 | 空闲时观察 CPU 使用 | < 1%（无 busy loop） |
| 6.2.3 | 数据库增长 | 插入 10000 条消息后检查 db 文件 | 数据库 < 50MB |
| 6.2.4 | 数据库 WAL | 检查 `~/.cam-desktop/cam.db-wal` 文件 | WAL 文件存在且大小合理 |
| 6.2.5 | SSE 长连接 | SSE 连接保持 30 分钟不断开 | 连接稳定，持续接收事件 |
| 6.2.6 | 大量 Agent | 注册 50 个 Agent | Dashboard 不卡顿 |
| 6.2.7 | 高频 hook | 每秒发送 10 个 hook | 全部正确处理，不丢失 |

### 6.3 资源释放 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 6.3.1 | 正常退出 | 关闭 Desktop | 进程完全退出，端口释放 |
| 6.3.2 | 端口释放 | 退出后立即 `curl localhost:3900/health` | 连接失败（端口已释放） |
| 6.3.3 | 数据持久化 | 退出后重启 Desktop | Agent 历史消息仍在 |
| 6.3.4 | Token 不变 | 退出后重启 Desktop | `~/.cam/token` 内容不变 |
| 6.3.5 | 设置持久化 | 修改通知设置后重启 | 设置保留 |

### 6.4 API 响应格式验证 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 6.4.1 | GET /health 格式 | 检查响应 | `{"status":"ok"}` |
| 6.4.2 | GET /api/config 格式 | 检查响应 | 含 port/token/bind 字段 |
| 6.4.3 | GET /api/agents 格式 | 检查响应 | `{"agents":[...],"total":N}` |
| 6.4.4 | GET /api/agents/:id 格式 | 检查响应 | 含 id/name/status/currentTool/messageCount/lastMessage |
| 6.4.5 | GET /api/agents/:id/messages 格式 | 检查响应 | `{"messages":[...],"hasMore":bool}` |
| 6.4.6 | 错误响应格式 | 请求不存在的路由 | 404 + JSON 错误信息 |
| 6.4.7 | Content-Type | 检查所有响应头 | `Content-Type: application/json` |

---

## Phase 7: 窗口管理与导航 (1h)

### 7.1 窗口行为 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 7.1.1 | 窗口拖拽 | 拖拽标题栏移动窗口 | 窗口跟随鼠标移动，不卡顿 |
| 7.1.2 | 窗口缩放 | 拖拽窗口边缘调整大小 | 内容自适应，不溢出不截断 |
| 7.1.3 | 最小化 | 点击最小化按钮 | 窗口最小化到任务栏 |
| 7.1.4 | 最小化恢复 | 点击任务栏图标恢复 | 窗口恢复，数据仍为最新 |
| 7.1.5 | 最大化 | 点击最大化按钮 | 窗口全屏，布局自适应 |
| 7.1.6 | 最大化恢复 | 再次点击最大化按钮 | 恢复原始大小 |
| 7.1.7 | 窗口关闭 | 点击 X 按钮 | 窗口关闭，进程退出，hooks 清理 |
| 7.1.8 | Alt+F4 | 按 Alt+F4 | 同正常关闭 |
| 7.1.9 | DPI 缩放 | 系统 DPI 设为 150%，重启 Desktop | UI 不模糊，文字清晰 |
| 7.1.10 | 高 DPI 多显示器 | 在 100% 和 150% DPI 的双屏间拖拽 | 自动适应 DPI 变化 |

### 7.2 页面导航 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 7.2.1 | Dashboard→Monitor | 点击 Agent 卡片 | 跳转到 Monitor 页面，URL 变化 |
| 7.2.2 | Monitor→Dashboard | 点击返回按钮 | 回到 Dashboard |
| 7.2.3 | Dashboard→Settings | 点击设置导航 | 跳转到设置页面 |
| 7.2.4 | Settings→Dashboard | 点击返回或 Dashboard 导航 | 回到 Dashboard |
| 7.2.5 | 浏览器后退 | 在 Monitor 页面按浏览器后退 | 回到 Dashboard |
| 7.2.6 | 浏览器前进 | 后退后再按前进 | 回到 Monitor |
| 7.2.7 | 直接 URL 访问 | 在地址栏输入 Monitor URL | 直接显示对应 Agent 的 Monitor |
| 7.2.8 | 无效 URL | 输入不存在的路由 | 显示 Dashboard 或 404 提示 |
| 7.2.9 | 页面刷新 | 在 Monitor 页面按 F5 | 重新加载，仍显示 Monitor |
| 7.2.10 | 导航不中断 SSE | 在页面间切换 | SSE 连接保持，不中断 |

---

## Phase 8: 设置页面完整验证 (45min)

### 8.1 设置页面布局 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 8.1.1 | 页面加载 | 点击设置导航 | 页面 < 1 秒内加载完成 |
| 8.1.2 | 布局整齐 | 观察设置项排列 | 对齐、间距一致 |
| 8.1.3 | 标签清晰 | 观察每个设置项的标签和描述 | 文字清晰，无歧义 |

### 8.2 通知设置 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 8.2.1 | 通知开关默认 | 首次打开设置 | 通知开关为开启状态 |
| 8.2.2 | 关闭通知 | 关闭通知开关 | 开关变为关闭，设置立即生效 |
| 8.2.3 | 重启保持 | 关闭通知后重启 Desktop | 通知仍为关闭状态 |
| 8.2.4 | 重新开启 | 重新打开通知开关 | 开关变为开启 |

### 8.3 连接信息 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 8.3.1 | 本机 IP | 查看设置页的连接信息 | 显示本机局域网 IP（如 192.168.x.x） |
| 8.3.2 | Token 显示 | 查看 Token 字段 | Token 可复制，显示为掩码或明文 |
| 8.3.3 | 端口显示 | 查看端口信息 | 显示当前监听端口 |
| 8.3.4 | 复制功能 | 点击复制按钮 | 信息复制到剪贴板 |

---

## Phase 9: 通知系统验证 (30min)

### 9.1 桌面通知 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 9.1.1 | 完成通知 | Claude Code 完成任务 | 收到桌面通知 "Agent 完成" |
| 9.1.2 | 错误通知 | Claude Code 遇到错误 | 收到桌面通知 "Agent 出错" |
| 9.1.3 | 通知关闭 | 设置中关闭通知后触发完成 | 不弹出通知 |
| 9.1.4 | 通知点击 | 点击桌面通知 | Desktop 窗口弹到前台，显示对应 Agent |

### 9.2 通知去重 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 9.2.1 | 快速完成 | Agent 在 1 秒内完成 | 只弹一次通知 |
| 9.2.2 | 多 Agent 完成 | 3 个 Agent 同时完成 | 收到 3 条通知，不合并 |
| 9.2.3 | 重复状态 | Agent 连续完成 2 次 | 每次都弹通知 |

---

## Phase 10: 安全性验证 (30min)

### 10.1 Token 安全 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 10.1.1 | Token 文件权限 | 检查 `~/.cam/token` 文件权限 | 只有当前用户可读 |
| 10.1.2 | Token 不泄露 | 检查所有 API 响应 | Token 不出现在响应体中（/api/config 除外） |
| 10.1.3 | Token 不日志 | 检查 Desktop 日志 | Token 不出现在日志中 |
| 10.1.4 | Bearer 格式 | 发送 `Authorization: xxx`（无 Bearer 前缀） | 401 错误 |
| 10.1.5 | 大小写 | 发送 `authorization: Bearer xxx` | 正确识别（或拒绝，取决于实现） |

### 10.2 输入安全 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 10.2.1 | XSS — Agent 名称 | Agent name 含 `<img onerror=alert(1)>` | 前端转义显示，不执行 |
| 10.2.2 | XSS — 消息内容 | tool_result 含 `<script>alert(1)</script>` | 前端转义显示，不执行 |
| 10.2.3 | XSS — tool_input | tool_input 含 HTML 标签 | 前端转义显示 |
| 10.2.4 | 目录遍历 | tool_input 含 `../../../etc/passwd` | 作为字符串存储，不触发文件操作 |
| 10.2.5 | 原型污染 | POST body 含 `{"__proto__":{"admin":true}}` | 无影响 |
| 10.2.6 | 超大 payload | POST body 为 10MB | 拒绝请求，不 OOM |

---

## Phase 11: 数据库完整性 (30min)

### 11.1 数据持久化 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 11.1.1 | Agent 持久化 | 注册 Agent 后重启 Desktop | Agent 记录仍在数据库中 |
| 11.1.2 | 消息持久化 | 发送 hook 后重启 Desktop | 消息记录仍在 |
| 11.1.3 | 状态持久化 | Agent 为 ERROR 后重启 | 重启后仍为 ERROR |
| 11.1.4 | 设置持久化 | 修改设置后重启 | 设置保留 |

### 11.2 数据一致性 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 11.2.1 | Agent 与消息关联 | 检查 messages 表的 agent_id | 全部指向存在的 Agent |
| 11.2.2 | 消息计数准确 | 手动数 messages 表记录 vs API 返回的 messageCount | 一致 |
| 11.2.3 | 并发写入 | 同时发 10 个 hook | 不出现数据库锁错误 |
| 11.2.4 | WAL 模式 | 检查数据库 journal_mode | 为 WAL |
| 11.2.5 | 数据库完整性 | `sqlite3 cam.db "PRAGMA integrity_check"` | 返回 ok |

---

## Phase 12: 真实工作流综合测试 (1h)

> 完全模拟真实用户一天的工作流程。

### 12.1 日常开发流程 (30min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 12.1.1 | 早上开机 | 双击 CAM exe，打开 2 个 Claude Code 终端 | Dashboard 显示 2 个 Agent |
| 12.1.2 | 写代码 | 在 Claude Code #1 中让它写一个 React 组件 | Monitor 实时显示 Read→Write→Bash 工具链 |
| 12.1.3 | 跑测试 | 在 Claude Code #2 中让它跑测试 | Monitor 显示 Bash 工具调用，test 输出 |
| 12.1.4 | 切换观察 | 点击 Claude Code #1 的卡片查看进度 | 切换流畅，数据正确 |
| 12.1.5 | 任务完成 | Claude Code #1 完成任务 | 卡片变为 COMPLETED，有完成通知 |
| 12.1.6 | 午休挂机 | Desktop 保持打开，Claude Code 空闲 30 分钟 | Agent 自动变为 IDLE，无异常 |
| 12.1.7 | 下午继续 | 在 Claude Code #1 继续提问 | Agent 回到 RUNNING |
| 12.1.8 | 下班关闭 | 关闭 Desktop 窗口 | hooks 清理，进程退出 |
| 12.1.9 | 次日启动 | 第二天重新打开 Desktop | 数据库保留昨天的历史消息 |

### 12.2 多项目并行 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 12.2.1 | 项目 A | 在 `D:\project-a` 目录运行 Claude Code | Agent 卡片显示 |
| 12.2.2 | 项目 B | 在 `D:\project-b` 目录运行 Claude Code | 两个 Agent 独立显示 |
| 12.2.3 | 并行工作 | 两个 Claude Code 同时执行任务 | Dashboard 实时更新两个卡片 |
| 12.2.4 | 独立 Monitor | 分别点击两个 Agent 查看 | 各自显示自己的消息流 |
| 12.2.5 | 一个完成一个运行 | Agent A 完成，Agent B 仍在运行 | A 变为 COMPLETED，B 仍为 RUNNING |

### 12.3 异常恢复 (15min)
| # | 测试项 | 真人操作步骤 | 预期结果 | 状态 |
|---|--------|-------------|----------|------|
| 12.3.1 | Claude Code 崩溃 | kill 一个 Claude Code 进程 | Agent 25 秒后从 Dashboard 消失 |
| 12.3.2 | Desktop 卡死 | 强制 kill Desktop 进程 | hooks 残留（可接受），重新启动后自动覆盖 |
| 12.3.3 | 恢复后重连 | 重启 Desktop 后 | 自动连接，历史数据保留 |
| 12.3.4 | 磁盘满 | 磁盘空间不足时写入 db | 优雅处理，不崩溃 |

## 测试执行记录

| Phase | 计划时间 | 测试项数 | 实际时间 | 通过 | 失败 | 跳过 |
|-------|----------|----------|----------|------|------|------|
| 1. 首次安装启动 | 2h | 25 | | | | |
| 2. Claude Code 联动 | 2h | 30 | | | | |
| 3. SSE 实时推送 | 1.5h | 22 | | | | |
| 4. Dashboard UI 交互 | 2h | 37 | | | | |
| 5. Hooks 生命周期 | 1h | 16 | | | | |
| 6. 边界与压力 | 2h | 28 | | | | |
| 7. 窗口管理与导航 | 1h | 20 | | | | |
| 8. 设置页面 | 45min | 10 | | | | |
| 9. 通知系统 | 30min | 7 | | | | |
| 10. 安全性 | 30min | 12 | | | | |
| 11. 数据库完整性 | 30min | 10 | | | | |
| 12. 真实工作流 | 1h | 14 | | | | |
| **总计** | **14h** | **231** | | | | |

## 测试优先级

| 优先级 | Phase | 说明 |
|--------|-------|------|
| P0 必测 | 1, 2, 5 | 核心功能：启动、联动、hooks |
| P1 重要 | 3, 4, 12 | 实时性、UI、工作流 |
| P2 建议 | 6, 7, 11 | 边界、窗口、数据库 |
| P3 可选 | 8, 9, 10 | 设置、通知、安全 |

## 已知问题

1. Agent projectPath 为 null — Claude Code 不在命令行传递项目路径，暂无法获取
2. Agent name 格式为 `Claude Code (PID xxxx)` — 无法区分不同项目的 Claude Code 实例
3. Auth middleware 未实际验证 token — `expected_token` 始终为空，所有请求放行
4. 端口 3900-3910 全占时无友好提示

## 自动化辅助脚本

测试过程中可用以下命令快速验证：

```powershell
# === 基础健康检查 ===
curl http://localhost:3900/health
curl http://localhost:3900/api/config

# === Agent 操作 ===
$TOKEN = Get-Content ~/.cam/token
curl -H "Authorization: Bearer $TOKEN" http://localhost:3900/api/agents
curl -H "Authorization: Bearer $TOKEN" http://localhost:3900/api/agents/detected-12345
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3900/api/agents/detected-12345/messages?limit=10"

# === SSE 监听 ===
curl -N http://localhost:3900/api/stream

# === Hook 手动触发 ===
curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"detected-12345","event":"PreToolUse","data":{"tool_name":"Read","tool_input":{"file_path":"/test.rs"}}}'
curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"detected-12345","event":"PostToolUse","data":{"tool_name":"Read","result":"file content"}}'
curl -X POST http://localhost:3900/api/hook -H "Content-Type: application/json" -d '{"agentId":"detected-12345","event":"Stop","data":{"message":"Done"}}'

# === 配置检查 ===
Get-Content ~/.claude/settings.json | Select-String "cam-auto-hook"
Get-Content ~/.cam/port
Get-Content ~/.cam/token

# === 数据库检查 ===
sqlite3 ~/.cam-desktop/cam.db "SELECT id, name, status FROM agents"
sqlite3 ~/.cam-desktop/cam.db "SELECT COUNT(*) FROM messages"
sqlite3 ~/.cam-desktop/cam.db "PRAGMA integrity_check"
sqlite3 ~/.cam-desktop/cam.db "PRAGMA journal_mode"

# === 进程检查 ===
Get-Process | Where-Object { $_.ProcessName -like "*cam*" -or $_.ProcessName -like "*tauri*" }
netstat -ano | Select-String ":3900"

# === 内存监控 ===
(Get-Process | Where-Object { $_.ProcessName -like "*cam*" }).WorkingSet64 / 1MB
```
