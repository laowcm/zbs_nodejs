# 阶段 5：定时执行 + 实时日志 + 收尾 实现计划

**Status:** Implemented

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 添加 node-cron 定时调度、SSE 实时日志推送到底部日志窗格、过期记录手动清理，完成项目收尾。

**Architecture:** node-cron 检查配置的执行时间（支持跳过周末），到点触发全局爬取。Express 添加 `/api/logs/stream` SSE endpoint，winston 增加 memory transport 做 500 行缓冲。前端 App.vue 底部增加日志窗格，通过 EventSource 接收实时日志。

**Tech Stack:** node-cron

---

## 文件结构

```
server/src/
├── index.ts                     # 修改：启动 cron + 日志 SSE
├── logger.ts                    # 修改：添加 memory transport（500 行缓冲 + SSE 广播）
├── routes/
│   └── index.ts                 # 修改：添加 GET /api/logs/stream SSE endpoint
└── test/
    └── sse.test.ts              # SSE 端点测试

client/src/
├── App.vue                      # 修改：底部日志窗格
├── api/
│   └── index.ts                 # 修改：无新增，日志走 EventSource
```

---

### Task 1: 安装依赖

- [ ] **Step 1: 安装 node-cron**

```bash
npm install --prefix server node-cron
npm install --prefix server -D @types/node-cron
```

- [ ] **Step 2: Commit**

```bash
git add server/package.json server/package-lock.json
git commit -m "chore: add node-cron"
```

---

### Task 2: 增强 logger.ts（内存缓冲 + SSE 广播）

**Files:**
- Modify: `server/src/logger.ts`

- [ ] **Step 1: 修改 logger.ts**

在文件末尾添加 memory transport 和 SSE 广播：

在现有 `logger.ts` 的 createLogger 调用之后，追加自定义 Transport 和 SSE 客户端管理：

```typescript
import Transport from 'winston-transport';

const MAX_LOG_LINES = 500;
const logBuffer: string[] = [];
const sseClients = new Set<(line: string) => void>();

class SseTransport extends Transport {
  log(info: { timestamp?: string; level: string; message: string }, callback: () => void) {
    const ts = info.timestamp?.slice(11, 19) || new Date().toTimeString().slice(0, 8);
    const line = `[${ts}] ${info.level.toUpperCase()}: ${info.message}`;

    logBuffer.push(line);
    if (logBuffer.length > MAX_LOG_LINES) logBuffer.shift();
    for (const cb of sseClients) cb(line);

    callback();
  }
}

export function addSseClient(cb: (line: string) => void): void {
  sseClients.add(cb);
  for (const line of logBuffer) cb(line);
}

export function removeSseClient(cb: (line: string) => void): void {
  sseClients.delete(cb);
}
```

并将 `SseTransport` 添加到 `createLogger` 的 transports 数组中：

```typescript
// 在现有 fileTransport 和 consoleTransport 之后追加：
new SseTransport({
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' })
  ),
}),
```

`winston-transport` 是 winston 的内置依赖，无需额外安装。

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 3: Commit**

```bash
git add server/src/logger.ts
git commit -m "feat: add in-memory log buffer and SSE client broadcast to logger"
```

---

### Task 3: 添加 SSE 日志流端点 + cron 调度

**Files:**
- Modify: `server/src/index.ts` (+ cron)
- Modify: `server/src/routes/index.ts` (+ SSE endpoint)

- [ ] **Step 1: 在 routes/index.ts 添加 SSE endpoint**

```typescript
import { addSseClient, removeSseClient } from '../logger.js';

// 追加到 router 定义之后、export default 之前：

router.get('/api/logs/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const send = (line: string) => {
    res.write(`data: ${line}\n\n`);
  };

  addSseClient(send);

  req.on('close', () => {
    removeSseClient(send);
  });
});
```

- [ ] **Step 2: 在 index.ts 添加 cron 调度**

```typescript
import cron from 'node-cron';
import { crawlGlobal } from './crawler/engine.js';

// 放在 server.listen 之后

let globalCrawlRunning = false;

// 每 60 秒检查一次是否匹配设定的执行时间
cron.schedule('* * * * *', async () => {
  const db = getDb();
  const scheduleTime = (
    db.prepare("SELECT value FROM config WHERE key='schedule_time'").get() as any
  )?.value || '08:00';
  const skipWeekend = (
    db.prepare("SELECT value FROM config WHERE key='skip_weekend'").get() as any
  )?.value === '1';

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  if (hhmm !== scheduleTime) return;

  if (skipWeekend) {
    const day = now.getDay();
    if (day === 0 || day === 6) {
      logger.info('Skipping scheduled crawl (weekend)');
      return;
    }
  }

  if (globalCrawlRunning) {
    logger.info('Scheduled crawl skipped — previous crawl still running');
    return;
  }

  globalCrawlRunning = true;
  logger.info('Scheduled global crawl triggered');

  const maxPages = parseInt(
    (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value || '10'
  );
  const searchDelay = parseInt(
    (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)?.value || '5'
  );

  try {
    const results = await crawlGlobal({ maxPages, searchIntervalSec: searchDelay });
    logger.info(`Scheduled crawl completed: ${results.length} channels`);
  } catch (err) {
    logger.error(`Scheduled crawl failed: ${err}`);
  } finally {
    globalCrawlRunning = false;
  }
});
```

**互斥锁设计说明：** `globalCrawlRunning` 标志位防止定时触发和上一次爬取并发执行。正常场景下时间匹配本身就是天然防重（如 `schedule_time = "08:00"` 只在 08:00 触发一次），互斥锁仅在两种边界情况生效：① 用户修改 `schedule_time` 落入当前爬虫执行窗口；② 一次全局爬取耗时 > 24 小时。此时跳过本次触发，等下一轮匹配。

需要在 `index.ts` 顶部添加 import `getDb`：

```typescript
import { getDb } from './db/connection.js';
```

- [ ] **Step 3: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 4: Commit**

```bash
git add server/src/index.ts server/src/routes/index.ts
git commit -m "feat: add SSE log stream endpoint and cron-based scheduled crawl"
```

---

### Task 4: 前端底部日志窗格

**Files:**
- Modify: `client/src/App.vue`

- [ ] **Step 1: 修改 App.vue 添加底部日志窗格**

在 `<el-container>` 的最外层 container 中，`<el-main>` 下方添加：

```vue
<template>
  <el-container style="height: 100vh">
    <el-aside width="200px">
      <!-- 菜单不变 -->
    </el-aside>
    <el-container>
      <el-main>
        <router-view />
      </el-main>
      <el-footer height="150px" style="padding:0;border-top:1px solid #dcdfe6">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 12px;background:#f5f7fa">
          <span style="font-weight:bold">实时日志</span>
          <el-button size="small" @click="clearLogs">清空</el-button>
        </div>
        <div ref="logContainer" style="height:120px;overflow-y:auto;padding:4px 12px;font-family:monospace;font-size:12px;background:#1e1e1e;color:#d4d4d4">
          <div v-for="(line, i) in logLines" :key="i">{{ line }}</div>
        </div>
      </el-footer>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { /* existing imports */ } from '@element-plus/icons-vue';

const logLines = ref<string[]>([]);
const logContainer = ref<HTMLElement | null>(null);
let eventSource: EventSource | null = null;

onMounted(() => {
  eventSource = new EventSource('/api/logs/stream');
  eventSource.onmessage = (event) => {
    logLines.value.push(event.data);
    if (logLines.value.length > 500) logLines.value.shift();
    nextTick(() => {
      if (logContainer.value) {
        logContainer.value.scrollTop = logContainer.value.scrollHeight;
      }
    });
  };
  eventSource.onerror = () => {
    // 自动重连是 EventSource 的默认行为
  };
});

onUnmounted(() => {
  eventSource?.close();
});

function clearLogs() {
  logLines.value = [];
}
</script>
```

- [ ] **Step 2: 验证编译 + 构建**

```bash
npx vue-tsc --noEmit -p client/tsconfig.json && npm --prefix client run build
```

- [ ] **Step 3: 手动验证全栈**

```bash
npm run dev
```

访问 `http://localhost:5173`，确认底部日志窗格实时显示后端日志（如 `Server running on...`、`Database connected...`）。

- [ ] **Step 4: Commit**

```bash
git add client/src/App.vue
git commit -m "feat: add bottom real-time log pane with SSE"
```

---

### Task 5: 最终验证与自检

- [ ] **Step 1: 运行全部测试**

```bash
npm test
```

- [ ] **Step 2: 运行前端构建**

```bash
npm run build
```

- [ ] **Step 3: 启动全栈并执行完整流程**

```bash
npm run dev
```

手动测试：
1. 频道配置页：添加一个频道 → 编辑 → 搜索 → 执行
2. 邮件组页：添加邮件组 → 关联频道 → 配置关键字 → 按组执行
3. AI 配置页：配置 API → 获取模型 → 测试提取
4. 邮件配置页：配置 SMTP → 测试发送
5. 系统配置页：配置参数 → 全局执行
6. 历史数据页：查看结果 → 搜索 → 删除 → 清理过期
7. 底部日志窗格：实时显示操作日志，自动滚动

- [ ] **Step 4: Commit any fixes**

---

## 阶段 5 验收标准

- [ ] `npm run dev` 启动后，cron 每分钟检查是否匹配定时，日志输出 `Scheduled crawl triggered` 字样
- [ ] 配置的每日时间到达且非周末时触发全局爬取
- [ ] 前端底部日志窗格（150px 高、暗色背景、等宽字体）实时显示后端日志
- [ ] 日志最多保留 500 行，自动滚动
- [ ] SSE 连接断开时自动重连
- [ ] `npm test` 所有测试通过
- [ ] `npm run build` 构建成功
- [ ] 6 个页面 + 底部日志全部正常工作
