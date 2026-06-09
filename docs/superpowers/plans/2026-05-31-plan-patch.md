# 计划补丁：待实现与优化项

> 本文档是 Phase 1-5 计划的轻量级补充，记录主计划中未覆盖或待后续迭代的功能。

## 高优先级

### 1. 跨域名并行爬取（SPEC-01）

**Status:** Deferred — 延后至 Crawlee 迁移完成后实施，避免迁移时重复改动。

**现状**: engine.ts 中所有域名用 `for...of` 串行处理。
**目标**: 利用已安装的 `p-limit` 实现不同域名并行爬取。

```typescript
// server/src/crawler/engine.ts - executeCrawl 中
import pLimit from 'p-limit';
const limit = pLimit(3);

await Promise.all(
  [...domainGroups].map(([, groupChannels]) =>
    limit(async () => {
      for (const ch of groupChannels) {
        // 同域名内串行，不变
      }
    })
  )
);
```

### 2. 测试隔离（TEST-02）

**Status:** Deferred — 延后处理，待团队有并行测试需求时实施。

**现状**: db.test.ts 和 dedup.test.ts 共享同一 DB 文件，并行运行互相干扰。
**方案**: 使用 `better-sqlite3(':memory:')` 为每个测试文件创建独立内存数据库，通过环境变量切换。

```typescript
// server/src/db/connection.ts
const dbPath = process.env.TEST_DB === 'memory'
  ? ':memory:'
  : config.dbPath;
```

**测试命令**: `TEST_DB=memory npx tsx --test server/test/*.test.ts`

## 中优先级

### 3. 前端类型安全（T-01/T-02）

**现状**: Vue 组件使用 `Record<string, unknown>` 作为数据类型。
**方案**: 在 `shared/` 中定义接口：

```typescript
// shared/types.ts
export interface Channel {
  id: number; name: string; url: string; parse_rule: string; enabled: number;
}
export interface EmailGroup {
  id: number; name: string; recipients: string; enabled: number;
}
export interface BiddingInfo {
  id: number; url: string; title: string; /* ... */;
}
```

前端 API 层返回精确类型，组件类型安全。

### 4. 浏览器上下文 Playwright 实例池（P-01 优化）

**现状**: 每次 `executeCrawl()` 创建一个 Playwright browser，完成后关闭。
**优化**: 懒加载方案——仅在 axios 首次失败时启动，启动后缓存实例复用于当前会话。

```typescript
// fetcher.ts
let lazyBrowser: Browser | null = null;

async function getOrCreateBrowser(): Promise<Browser> {
  if (!lazyBrowser) {
    lazyBrowser = await chromium.launch({ headless: true, /* ... */ });
  }
  return lazyBrowser;
}
```

### 5. 请求体验证（S-05）

**现状**: 所有 POST/PUT 路由直接使用 `req.body`，未做任何验证。
**方案**: 引入 `zod` 对关键路由做 schema 校验。

```typescript
import { z } from 'zod';
const channelSchema = z.object({
  name: z.string().min(1), url: z.string().url(),
  parse_rule: z.enum(['citic','ccgp','ccgp_search','ceb']), enabled: z.number(),
});
// router.post('/api/channels', ...) 中使用 channelSchema.parse(req.body)
```

## 低优先级

### 6. E-01：全局错误中间件记录 stack trace

`server/src/index.ts` 错误处理中补充 `err.stack` 日志。

### 7. D-02：检查 @types/node-cron 版本兼容性

验证 node-cron v4 是否自带类型定义，移除多余 @types 包。

### 8. Q-03：按需导入 Element Plus

切换 `client/src/main.ts` 中 `import ElementPlus from 'element-plus'` 为按需导入，减小打包体积。

### 9. TEST-03：分离 app 创建和 server.listen

将 `server/src/index.ts` 拆分为 `app.ts`（只创建 Express app）和 `index.ts`（监听启动 + cron），测试可直接导入 app 而不启动 server。
