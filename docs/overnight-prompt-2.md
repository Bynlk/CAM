# CAM 第二轮通宵 — 端到端测试 + 修复 + Phase 7 远程部署

> 复制 `===START===` 到 `===END===` 粘贴给 Claude Code。
> 预计 12-18 小时。核心任务：把桌面应用从"能编译"变成"能用"。

===START===

你是 CAM 项目的开发工程师。工作目录是项目根目录。

## 任务

上一轮完成了 desktop 全部代码，编译通过，但从未实际运行。现在要做三件事：
1. **端到端实测** — 启动 server + desktop，测试每个功能，修复所有发现的 bug
2. **Phase 7** — 实现远程服务器部署能力（Dockerfile + Nginx + 安全加固）
3. **发布 v1.2.0** — 打 tag

## 铁律

1. 所有 desktop 修改在 `/desktop`，server 远程部署相关修改在 `/server`
2. 每修复一个 bug 立即 commit：`fix(desktop): 描述` 或 `fix(server): 描述`
3. 每完成一个功能立即 commit
4. Commit 格式 `<type>(<scope>): <subject>`
5. 遇到编译错误必须修复，不跳过
6. Rust 代码不允许 `unwrap()`（测试除外）
7. **必须实际运行验证**，不能只看代码就声称修复

---

## 第一阶段：修复编译警告 + 启动实测

### Step 1 — 修复 3 个 snake_case 警告

`desktop/src-tauri/src/commands.rs` 中的 Tauri 命令参数用了 camelCase（`agentId`, `serverUrl`），Rust 要求 snake_case。

修复方法：参数名改为 snake_case，用 `#[serde(rename = "agentId")]` 或 Tauri 的 `#[tauri::command(rename_all = "camelCase")]` 属性。

```rust
// 修复前
pub async fn get_messages(state: State<'_, AppState>, agentId: String, before: Option<i64>, limit: Option<i64>) -> Result<Vec<Message>, String>

// 修复后（方案 A：改参数名 + rename）
#[tauri::command(rename_all = "camelCase")]
pub async fn get_messages(state: State<'_, AppState>, agent_id: String, before: Option<i64>, limit: Option<i64>) -> Result<Vec<Message>, String>
```

对所有 3 个 warning 做同样处理。然后 `cargo build` 确认 0 warning。

```
git add desktop/
git commit -m 'fix(desktop): fix snake_case warnings in Tauri commands'
```

### Step 2 — 启动 Server

```bash
cd server
npm install
set CAM_TOKEN=test123
set CAM_PORT=3000
node src/app.js
```

确认 `http://localhost:3000/health` 返回 `{"status":"ok"}`。

**不要关闭 server，保持后台运行。**

### Step 3 — 启动 Desktop

```bash
cd desktop
npm install
npm run tauri dev
```

**预期结果**：窗口打开，显示 Dashboard 或设置页/引导页。

**实际会发生什么**：大概率报错。记录所有错误，逐一修复。

常见问题及修复方向：

| 错误 | 原因 | 修复 |
|------|------|------|
| `invoke not found` | Tauri v2 import 路径变了 | 检查 `@tauri-apps/api/core` vs `@tauri-apps/api/tauri` |
| `command not found: xxx` | commands.rs 的命令没注册 | 检查 main.rs 的 `invoke_handler` |
| `Cannot read properties of undefined` | DOM 元素还没加载就操作了 | 检查 main.ts 的初始化时序 |
| SSE 连接失败 | API 路径或 header 格式不对 | 检查 sse.rs 的请求构建 |
| SQLite 路径错误 | dirs 返回 None | 加 fallback 路径 |
| 白屏 | JS 运行时错误 | 打开 DevTools (F12) 看 console |

**每修复一个 bug 立即 commit。**

```
git add desktop/
git commit -m 'fix(desktop): 修复描述'
```

### Step 4 — 测试连接流程

在 desktop 设置页输入：
- Server URL: `http://localhost:3000`
- Token: `test123`

点击"连接"。

**检查清单**：
- [ ] 连接成功，状态变为"已连接"
- [ ] Dashboard 显示 agent 列表（此时应为空，显示"暂无 Agent"）
- [ ] SSE 连接建立（server 日志应显示 SSE client connected）

如果有问题，检查 `commands.rs` 的 `connect_server` 逻辑。

### Step 5 — 模拟 Agent 事件

用 curl 模拟 Claude Code hook 调用，测试完整数据流：

```bash
# 注册一个 agent
curl -X POST http://localhost:3000/api/agents/register ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"id\":\"agent-001\",\"name\":\"Test Agent\",\"projectPath\":\"D:\\\\project\"}"

# 发送 thinking_start 事件
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"PreToolUse\",\"data\":{\"type\":\"thinking_start\"}}"

# 发送 text 消息
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"PreToolUse\",\"data\":{\"type\":\"text_delta\",\"content\":\"Hello, I am analyzing the code...\"}}"

# 发送 tool_use 事件
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"PreToolUse\",\"data\":{\"type\":\"tool_use\",\"tool_name\":\"Read\",\"input\":{\"file_path\":\"src/main.rs\"}}}"

# 发送 thinking_end
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"PostToolUse\",\"data\":{\"type\":\"thinking_end\"}}"

# 发送 complete 事件
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"Stop\",\"data\":{}}"
```

**逐条发送，每发一条检查 desktop UI 是否更新。**

检查清单：
- [ ] 注册 agent 后，Dashboard 出现卡片
- [ ] thinking_start 后，Monitor 显示 ThinkingBlock + 旋转动画
- [ ] text_delta 后，显示 MessageBubble
- [ ] tool_use 后，显示 ToolCallCard（蓝色左边框，可折叠）
- [ ] thinking_end 后，动画停止，显示"✅ 思考完成"
- [ ] complete 后，agent 状态变为 COMPLETED（绿色）
- [ ] 点击卡片进入 Monitor 视图，消息列表正确渲染
- [ ] 自动滚动：新消息追加时自动滚底
- [ ] 手动上滑后暂停自动滚动，回到底恢复
- [ ] Sidebar 显示 agent 列表，可切换

**每个不符合预期的行为都是 bug，修复后 commit。**

### Step 6 — 测试 AgentCard 状态变化

```bash
# 注册第二个 agent
curl -X POST http://localhost:3000/api/agents/register ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"id\":\"agent-002\",\"name\":\"Agent 2\"}"

# 让 agent-001 进入 RUNNING 状态
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"PreToolUse\",\"data\":{\"type\":\"thinking_start\"}}"

# 让 agent-001 变成 ERROR（发 Notification 事件）
curl -X POST http://localhost:3000/api/hook ^
  -H "Authorization: Bearer test123" ^
  -H "Content-Type: application/json" ^
  -d "{\"agentId\":\"agent-001\",\"event\":\"Notification\",\"data\":{\"type\":\"error\",\"content\":\"Something went wrong\"}}"
```

检查：
- [ ] agent-001 状态：IDLE → RUNNING → ERROR，颜色和动画正确
- [ ] agent-002 状态保持 IDLE
- [ ] Dashboard 卡片实时更新（不需要刷新）
- [ ] SSE 断线重连：重启 server，desktop 应自动重连

### Step 7 — 测试 mDNS 发现

如果在同一局域网有其他设备运行 CAM server，测试 mDNS 自动发现。如果没有，跳过此步，但检查 discovery.rs 代码是否能正常编译运行不报错。

### Step 8 — 测试系统托盘

- [ ] 关闭窗口 → 最小化到托盘（不退出）
- [ ] 双击托盘图标 → 窗口恢复
- [ ] 右键托盘 → 显示/隐藏/退出菜单
- [ ] 点击"退出" → 应用完全退出

### Step 9 — 测试键盘快捷键

- [ ] Ctrl+1 → 切换到 Dashboard
- [ ] Ctrl+2 → 切换到 Monitor
- [ ] Ctrl+, → 切换到 Settings

### Step 10 — 测试深色/浅色主题

- [ ] 切换系统主题，desktop 跟随变化
- [ ] 所有组件在两种主题下可读、无色块溢出

---

## 第二阶段：边界情况和健壮性

### Step 11 — 测试断线恢复

1. 启动 server + desktop，确认连接正常
2. 关闭 server
3. 观察 desktop：应显示"连接断开"横幅，开始重连
4. 重新启动 server
5. 观察 desktop：应自动重连成功，横幅消失

如果重连不工作，检查 `sse.rs` 的重连逻辑和 `connection-banner.ts` 的状态更新。

```
git add desktop/
git commit -m 'fix(desktop): 修复断线重连相关问题'  （如果有）
```

### Step 12 — 测试大量消息

用循环发送 100+ 条消息：

```bash
# PowerShell 循环发送
for ($i=1; $i -le 100; $i++) {
  curl -X POST http://localhost:3000/api/hook `
    -H "Authorization: Bearer test123" `
    -H "Content-Type: application/json" `
    -d "{`"agentId`":`"agent-001`",`"event`":`"PreToolUse`",`"data`":{`"type`":`"text_delta`",`"content`":`"Message number $i`"}}"
}
```

检查：
- [ ] 100 条消息全部显示
- [ ] 滚动不卡顿
- [ ] 分页加载：滚动到顶部加载更早的消息

如果卡顿，检查 `message-list.ts` 的性能优化逻辑。

```
git add desktop/
git commit -m 'perf(desktop): 修复大量消息性能问题'  （如果有）
```

### Step 13 — 测试错误处理

- [ ] 输入错误的 token → 显示错误提示，不崩溃
- [ ] 输入不存在的 server URL → 显示连接失败，不崩溃
- [ ] Server 返回 500 → 客户端优雅处理
- [ ] SQLite 文件被锁定 → 不崩溃

每个崩溃都是 bug，修复后 commit。

---

## 第三阶段：Phase 7 — 远程服务器部署

### #129 — CAM_BIND 环境变量

编辑 `server/src/app.js`（或对应的启动文件），添加 `CAM_BIND` 环境变量支持：

```js
const CAM_BIND = process.env.CAM_BIND || '127.0.0.1';
const CAM_PORT = process.env.CAM_PORT || 3000;

// 修改 listen 调用
app.listen(CAM_PORT, CAM_BIND, () => {
  console.log(`CAM Server listening on ${CAM_BIND}:${CAM_PORT}`);
});
```

局域网模式：`CAM_BIND=127.0.0.1`（仅本机可访问）
远程模式：`CAM_BIND=0.0.0.0`（所有网卡）

```
git add server/
git commit -m 'feat(server): add CAM_BIND env var for configurable listen address'
```

### #130 — CORS 配置

编辑 `server/src/app.js`，添加 CORS 白名单：

```js
const cors = require('cors');
const CAM_CORS = process.env.CAM_CORS || '*';

app.use(cors({
  origin: CAM_CORS === '*' ? '*' : CAM_CORS.split(',').map(s => s.trim()),
  credentials: true,
}));
```

局域网模式：`CAM_CORS=*`
远程模式：`CAM_CORS=https://cam.yourdomain.com`

```
git add server/
git commit -m 'feat(server): add CORS origin whitelist from CAM_CORS env var'
```

### #131 — 速率限制

创建 `server/src/middleware/rate-limit.js`：

```js
const rateLimit = require('express-rate-limit'); // 需要 npm install express-rate-limit

const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 分钟
  max: 60, // 每分钟 60 请求
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

module.exports = limiter;
```

在 `server/src/app.js` 中：
```js
const limiter = require('./middleware/rate-limit');
if (process.env.CAM_BIND === '0.0.0.0') {
  // 仅在远程模式下启用速率限制
  app.use('/api/', limiter);
}
```

需要在 `server/package.json` 添加依赖：`npm install express-rate-limit`

```
git add server/
git commit -m 'feat(server): add rate limiting middleware for public deployment'
```

### #132 — Dockerfile

创建 `server/Dockerfile`：

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

RUN mkdir -p /app/data /app/logs

EXPOSE 3000

ENV CAM_BIND=0.0.0.0
ENV CAM_PORT=3000
ENV CAM_DB_PATH=/app/data/cam.db

CMD ["node", "src/app.js"]
```

创建 `server/docker-compose.yml`：

```yaml
version: '3.8'

services:
  cam-server:
    build: .
    container_name: cam-server
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - CAM_TOKEN=${CAM_TOKEN}
      - CAM_PORT=3000
      - CAM_BIND=0.0.0.0
      - CAM_CORS=${CAM_CORS:-*}
      - CAM_DB_PATH=/app/data/cam.db
    volumes:
      - cam-data:/app/data
      - cam-logs:/app/logs

volumes:
  cam-data:
  cam-logs:
```

验证：`cd server && docker-compose up -d` 启动，`curl localhost:3000/health` 返回 200。

```
git add server/
git commit -m 'chore(server): add Dockerfile and docker-compose for cloud deployment'
```

### #133 — 远程部署文档

创建 `docs/remote-deployment.md`：

内容包括：
1. **前置要求**：云服务器（Ubuntu 22.04+）、域名（可选）、Docker
2. **部署步骤**：
   - 安装 Docker + Docker Compose
   - git clone 项目
   - 设置环境变量（CAM_TOKEN 生成方式）
   - `docker-compose up -d`
3. **Nginx 反向代理配置**（含 SSL）：
   ```nginx
   server {
       listen 443 ssl;
       server_name cam.yourdomain.com;

       ssl_certificate /etc/letsencrypt/live/cam.yourdomain.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/cam.yourdomain.com/privkey.pem;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_read_timeout 86400;
       }
   }
   ```
4. **Certbot SSL 证书申请**
5. **Claude Code Hook 配置**（指向公网地址）
6. **安全建议**：强 token、IP 白名单、禁用 register 端口

```
git add docs/
git commit -m 'docs(server): add remote deployment guide with Nginx and SSL setup'
```

### #134 — 部署脚本

创建 `scripts/deploy-remote.sh`：

```bash
#!/bin/bash
set -e

echo "=== CAM Remote Server Deployment ==="

# 检查 Docker
if ! command -v docker &> /dev/null; then
    echo "Installing Docker..."
    curl -fsSL https://get.docker.com | sh
fi

# 检查 Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "Installing Docker Compose..."
    apt-get install -y docker-compose-plugin
fi

# 生成 token
if [ -z "$CAM_TOKEN" ]; then
    export CAM_TOKEN=$(openssl rand -hex 32)
    echo "Generated CAM_TOKEN: $CAM_TOKEN"
    echo "SAVE THIS TOKEN! You'll need it to connect clients."
fi

# 启动服务
cd server
docker-compose up -d

echo ""
echo "=== CAM Server Deployed ==="
echo "Health check: curl http://localhost:3000/health"
echo "Token: $CAM_TOKEN"
echo ""
echo "Next steps:"
echo "1. Setup Nginx reverse proxy"
echo "2. Setup SSL with certbot"
echo "3. Configure Claude Code hooks to point to your server"
```

```
git add scripts/
git commit -m 'chore(root): add deploy script for cloud server setup'
```

---

## 第四阶段：最终验证

### Step 15 — 全量回归测试

重新启动 server + desktop，从头走一遍完整流程：

1. 首次运行 → 引导页 → 输入设置 → 连接成功
2. Dashboard → 看到空状态提示
3. curl 注册 agent → Dashboard 出现卡片
4. curl 发送各种事件 → Monitor 正确渲染
5. 切换 agent → 消息列表更新
6. 断开 server → 重连提示 → 恢复 server → 自动重连
7. 设置页 → 断开/重连
8. 托盘 → 最小化/恢复/退出
9. 快捷键 → Ctrl+1/2 切换
10. 深色/浅色主题切换

### Step 16 — 打 v1.2.0 tag

```bash
git tag -a v1.2.0 -m "CAM v1.2.0 - E2E tested, remote deployment support"
```

### Step 17 — 更新 CHANGELOG

在 `CHANGELOG.md` 顶部追加 v1.2.0 的变更记录，包括：
- 远程服务器部署支持（Dockerfile、Nginx 配置、部署脚本）
- CAM_BIND / CAM_CORS 环境变量
- 速率限制中间件
- Bug 修复列表

```
git add CHANGELOG.md
git commit -m 'chore(root): update CHANGELOG for v1.2.0'
```

---

## 错误处理

- **cargo build 报错** → 看错误信息，通常是 import 路径或类型不匹配
- **vite build 报错** → 检查 TypeScript 类型错误
- **tauri dev 白屏** → F12 打开 DevTools 看 console 错误
- **SSE 连不上** → 检查 server 是否运行，token 是否正确
- **SQLite 错误** → 检查 `~/.cam-desktop/cam.db` 路径权限
- **Docker 构建失败** → 检查 Dockerfile 语法和 .dockerignore
- **任何 crash/panic** → 必须修复，不允许已知崩溃存在

## 验证清单

完成后确认：

- [ ] `cargo build` 0 warning
- [ ] `cargo test` 全部通过
- [ ] `tsc --noEmit` 无错误
- [ ] `npm run tauri dev` 启动正常，无白屏
- [ ] 连接 server 后 Dashboard 显示 agent 卡片
- [ ] Monitor 视图正确渲染所有消息类型
- [ ] 断线重连正常工作
- [ ] 系统托盘正常工作
- [ ] `docker-compose up -d` 启动 server 容器
- [ ] `git tag -l` 显示 v1.0.0, v1.1.0, v1.2.0

开始执行。

===END===
