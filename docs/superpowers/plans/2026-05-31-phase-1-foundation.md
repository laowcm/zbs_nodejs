# 阶段 1：基础架构 实现计划

**Status:** Implemented

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭建 TypeScript monorepo 项目骨架，初始化 SQLite 数据库和所有表结构，启动可运行的 Express 服务 + Vue 3 前端壳。

**Architecture:** Monorepo 结构 —— `server/` 为 Express 后端（TypeScript + tsx 运行），`client/` 为 Vite + Vue 3 前端（TypeScript）。better-sqlite3 操作 SQLite（WAL 模式），winston 做日志，开发时用 `concurrently` 并行启动前后端。`shared/` 目录存放前后端共用的字段定义（`fields.ts`，借鉴 Python 版 `publication.py` 的单点真相源模式）。

**Tech Stack:** Node.js 22, TypeScript 5.7, Express 4, better-sqlite3 11, winston 3, winston-daily-rotate-file 5, tsx 4, concurrently 9, Vite 6, Vue 3.5, Element Plus 2.9, Pinia 2, Vue Router 4

**参考:** `~/git_proj/zbs/` 下的 Python 实现，借鉴了 `publication.py` 字段映射模式、数据库 schema 设计（batch_id、channels.enabled）、配置项默认值。

---

## 文件结构

```
zbs_nodejs/
├── package.json                       # 根 workspace（scripts 用 concurrently）
├── tsconfig.base.json                 # 共享 TS 编译选项
├── .gitignore                         # node_modules, *.db, logs/
├── shared/
│   └── fields.ts                      # 字段定义单点真相源（CN↔EN 映射，AI prompt）
├── server/
│   ├── package.json
│   ├── tsconfig.json                  # extends 根 tsconfig.base.json
│   ├── src/
│   │   ├── index.ts                   # Express 入口，挂载路由 + 日志中间件
│   │   ├── config.ts                  # 数据库路径、端口等配置
│   │   ├── db/
│   │   │   ├── connection.ts          # better-sqlite3 连接 + WAL 模式启用
│   │   │   └── schema.ts             # 建表 SQL + 默认配置初始化
│   │   ├── logger.ts                  # winston 配置（日轮转 + 控制台）
│   │   └── routes/
│   │       └── index.ts               # GET /api/health
│   └── test/
│       ├── tsconfig.json              # 测试专用 TS 配置
│       ├── db.test.ts
│       ├── config.test.ts
│       └── health.test.ts
├── client/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts                 # proxy /api 到后端
│   ├── index.html
│   └── src/
│       ├── main.ts                    # Vue app 入口
│       ├── App.vue                    # 根组件 + Element Plus 侧栏布局
│       ├── router/
│       │   └── index.ts               # 6 个路由（Home + 5 个占位页）
│       └── views/
│           ├── Home.vue
│           ├── ChannelManage.vue      # 占位
│           ├── GroupManage.vue        # 占位
│           ├── AiConfig.vue           # 占位
│           ├── EmailConfig.vue        # 占位
│           ├── SystemConfig.vue       # 占位
│           └── History.vue            # 占位
├── CONTEXT.md                         # 已存在
├── AGENTS.md                          # 已存在
└── docs/
    ├── adr/                           # 已存在
    └── agents/                        # 已存在
```

---

### Task 1: 初始化 TypeScript monorepo 项目结构

**Files:**
- Create: `.gitignore`
- Create: `tsconfig.base.json`
- Create: `package.json`
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `client/package.json`
- Create: `client/tsconfig.json`

- [ ] **Step 1: 创建 .gitignore**

```bash
mkdir -p server/src/db server/src/routes server/test client/src/router client/src/views shared
```

`.gitignore`:

```
node_modules/
*.db
logs/
data/
dist/
```

- [ ] **Step 2: 创建 tsconfig.base.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

- [ ] **Step 3: 创建根 package.json**

```json
{
  "name": "zbs_nodejs",
  "private": true,
  "scripts": {
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "npm --prefix server run dev",
    "dev:client": "npm --prefix client run dev",
    "test": "npm --prefix server test",
    "build": "npm --prefix client run build"
  },
  "devDependencies": {
    "concurrently": "^9.1.0",
    "typescript": "^5.7.0"
  }
}
```

- [ ] **Step 4: 创建 server/package.json**

```json
{
  "name": "zbs-server",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "test": "tsx --test test/*.test.ts"
  },
  "dependencies": {
    "better-sqlite3": "^11.7.0",
    "cors": "^2.8.5",
    "express": "^4.21.0",
    "winston": "^3.17.0",
    "winston-daily-rotate-file": "^5.0.0"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.0",
    "@types/cors": "^2.8.0",
    "@types/express": "^5.0.0",
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0"
  }
}
```

- [ ] **Step 5: 创建 server/tsconfig.json**

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*.ts", "../shared/**/*.ts"]
}
```

- [ ] **Step 6: 创建 client/package.json**

```json
{
  "name": "zbs-client",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vue-tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@element-plus/icons-vue": "^2.3.0",
    "element-plus": "^2.9.0",
    "pinia": "^2.3.0",
    "vue": "^3.5.0",
    "vue-router": "^4.5.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.2.0",
    "typescript": "~5.7.0",
    "vite": "^6.0.0",
    "vue-tsc": "^2.2.0"
  }
}
```

- [ ] **Step 7: 创建 client/tsconfig.json**

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "jsx": "preserve",
    "jsxImportSource": "vue",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src/**/*.ts", "src/**/*.vue", "../shared/**/*.ts"]
}
```

- [ ] **Step 8: 创建 client/src/env.d.ts**

```typescript
/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
```

- [ ] **Step 9: 安装所有依赖**

```bash
npm install
```

Run: `npm install --prefix server`
Run: `npm install --prefix client`

- [ ] **Step 10: 验证目录结构**

```bash
ls server/src server/src/db server/src/routes server/test client/src shared
```

Expected: 所有目录存在，`node_modules/` 已创建。

- [ ] **Step 11: Commit**

```bash
git add package.json package-lock.json server/package.json server/package-lock.json server/tsconfig.json client/package.json client/package-lock.json client/tsconfig.json client/src/env.d.ts tsconfig.base.json .gitignore
git commit -m "chore: initialize TypeScript monorepo with Express + Vue 3"
```

---

### Task 2: 创建 shared/fields.ts（字段定义单点真相源）

**Files:**
- Create: `shared/fields.ts`

- [ ] **Step 1: 编写 shared/fields.ts**

```typescript
/**
 * 字段定义的单点真相源 —— 借鉴 Python 版 publication.py 模式。
 * AI 提取、邮件 HTML 生成、历史展示均引用此文件。
 */

export interface BiddingFields {
  project_name: string | null;
  buyer: string | null;
  budget: string | null;
  deadline: string | null;
  bid_opening_time: string | null;
  contact_info: string | null;
}

export const EMPTY_BIDDING_FIELDS: BiddingFields = {
  project_name: null,
  buyer: null,
  budget: null,
  deadline: null,
  bid_opening_time: null,
  contact_info: null,
};

/** AI 返回的中文键 → 数据库英文字段名 */
export const FIELD_CN_TO_EN: Record<string, keyof BiddingFields> = {
  '项目名称': 'project_name',
  '采购单位': 'buyer',
  '预算': 'budget',
  '截止时间': 'deadline',
  '开标时间': 'bid_opening_time',
  '联系人/联系方式': 'contact_info',
};

/** 数据库英文字段名 → 邮件/UI 展示用的中文标签 */
export const FIELD_EN_TO_CN: Record<keyof BiddingFields, string> = {
  project_name: '项目名称',
  buyer: '采购人/招标人',
  budget: '预算金额',
  deadline: '截止日期',
  bid_opening_time: '开标时间',
  contact_info: '联系方式',
};

/** 邮件表格列和 UI 展示的字段顺序 */
export const FIELD_DISPLAY_ORDER: (keyof BiddingFields)[] = [
  'project_name',
  'buyer',
  'budget',
  'deadline',
  'bid_opening_time',
  'contact_info',
];

export const DEFAULT_AI_PROMPT = [
  '你是一个招标公告信息提取助手。从给定文本中提取以下字段返回JSON：',
  '{ "项目名称": "...", "采购单位": "...", "预算": "...",',
  '  "截止时间": "...", "开标时间": "...", "联系人/联系方式": "..." }',
  '取不到填null。只返回JSON，不要其他内容。',
].join('\n');
```

- [ ] **Step 2: 验证 TypeScript 编译通过**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add shared/fields.ts
git commit -m "feat: add shared field definitions (CN-EN mapping, single source of truth)"
```

---

### Task 3: 实现 logger.ts

**Files:**
- Create: `server/src/logger.ts`

- [ ] **Step 1: 编写 logger.ts**

```typescript
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logDir = path.join(__dirname, '..', 'logs');

const fileTransport = new DailyRotateFile({
  filename: path.join(logDir, 'app-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  maxFiles: '30d',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(
      ({ timestamp, level, message }) =>
        `[${timestamp}] ${level.toUpperCase()}: ${message}`
    )
  ),
});

const consoleTransport = new winston.transports.Console({
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.colorize(),
    winston.format.printf(
      ({ timestamp, level, message }) =>
        `[${timestamp}] ${level}: ${message}`
    )
  ),
});

export const logger = winston.createLogger({
  level: 'info',
  transports: [fileTransport, consoleTransport],
});
```

- [ ] **Step 2: 验证日志模块可导入**

```bash
npx tsx -e "import { logger } from './server/src/logger.js'; logger.info('test'); console.log('OK');"
```

Expected: 终端输出 `OK`，`server/logs/` 下生成日志文件。

- [ ] **Step 3: Commit**

```bash
git add server/src/logger.ts
git commit -m "feat: add winston logger with daily rotation (30-day retention)"
```

---

### Task 4: 实现 config.ts

**Files:**
- Create: `server/src/config.ts`
- Create: `server/test/config.test.ts`
- Create: `server/test/tsconfig.json`

- [ ] **Step 1: 编写 config.ts**

```typescript
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  dbPath: path.join(__dirname, '..', 'data', 'zbs.db'),
  dataDir: path.join(__dirname, '..', 'data'),
  logDir: path.join(__dirname, '..', 'logs'),
} as const;
```

- [ ] **Step 2: 创建 server/test/tsconfig.json**

```json
{
  "extends": "../tsconfig.json",
  "compilerOptions": {
    "rootDir": ".."
  },
  "include": ["**/*.ts", "../src/**/*.ts", "../../shared/**/*.ts"]
}
```

- [ ] **Step 3: 编写测试 server/test/config.test.ts**

```typescript
import { describe, it } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { config } from '../src/config.js';

describe('config', () => {
  it('should have a numeric port', () => {
    assert.strictEqual(typeof config.port, 'number');
  });

  it('should set dbPath under data directory', () => {
    assert.ok(config.dbPath.endsWith(path.join('data', 'zbs.db')));
  });

  it('should set default port to 3000', () => {
    assert.strictEqual(config.port, 3000);
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npx tsx --test server/test/config.test.ts
```

Expected: 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/config.ts server/test/config.test.ts server/test/tsconfig.json
git commit -m "feat: add config module with test"
```

---

### Task 5: 实现数据库连接和 Schema

**Files:**
- Create: `server/src/db/connection.ts`
- Create: `server/src/db/schema.ts`
- Create: `server/test/db.test.ts`

- [ ] **Step 1: 编写 connection.ts**

```typescript
import Database from 'better-sqlite3';
import fs from 'fs';
import { config } from '../config.js';
import { logger } from '../logger.js';

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  fs.mkdirSync(config.dataDir, { recursive: true });

  db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  logger.info(`Database connected: ${config.dbPath} (WAL mode)`);
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
    logger.info('Database closed');
  }
}
```

- [ ] **Step 2: 编写 schema.ts**

```typescript
import { getDb } from './connection.js';
import { logger } from '../logger.js';
import { DEFAULT_AI_PROMPT } from '../../../shared/fields.js';

export function initSchema(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      parse_rule TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      recipients TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS group_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES email_groups(id) ON DELETE CASCADE,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      include_words TEXT DEFAULT '',
      exclude_words TEXT DEFAULT '',
      UNIQUE(group_id, channel_id)
    );

    CREATE TABLE IF NOT EXISTS bidding_info (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      publish_date TEXT,
      body TEXT,
      channel_id INTEGER REFERENCES channels(id),
      batch_id TEXT,
      project_name TEXT,
      buyer TEXT,
      budget TEXT,
      deadline TEXT,
      bid_opening_time TEXT,
      contact_info TEXT,
      ai_extracted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_bidding_info_title_date
      ON bidding_info(title, publish_date);

    CREATE TABLE IF NOT EXISTS email_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bidding_info_id INTEGER NOT NULL REFERENCES bidding_info(id),
      group_id INTEGER NOT NULL REFERENCES email_groups(id),
      sent_at TEXT DEFAULT (datetime('now')),
      UNIQUE(bidding_info_id, group_id)
    );

    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  initDefaultConfig(db);
  logger.info('Database schema initialized');
}

function initDefaultConfig(db: ReturnType<typeof getDb>): void {
  const defaults: [string, string][] = [
    ['ai_api_url', 'https://api.deepseek.com/v1'],
    ['ai_api_key', ''],
    ['ai_model', 'gpt-4o-mini'],
    ['ai_system_prompt', DEFAULT_AI_PROMPT],
    ['smtp_host', ''],
    ['smtp_port', '465'],
    ['smtp_user', ''],
    ['smtp_pass', ''],
    ['smtp_ssl', '1'],
    ['crawl_interval_min', '1'],
    ['crawl_interval_max', '3'],
    ['search_interval_sec', '5'],
    ['max_pages', '10'],
    ['expire_days', '60'],
    ['schedule_time', '08:00'],
    ['skip_weekend', '0'],
  ];

  const insert = db.prepare(
    'INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)'
  );
  for (const [key, value] of defaults) {
    insert.run(key, value);
  }
}
```

- [ ] **Step 3: 编写测试 server/test/db.test.ts**

```typescript
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { getDb, closeDb } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';
import { config } from '../src/config.js';

describe('database', () => {
  before(() => {
    if (fs.existsSync(config.dbPath)) fs.unlinkSync(config.dbPath);
    if (fs.existsSync(config.dbPath + '-wal')) fs.unlinkSync(config.dbPath + '-wal');
    if (fs.existsSync(config.dbPath + '-shm')) fs.unlinkSync(config.dbPath + '-shm');
    initSchema();
  });

  after(() => {
    closeDb();
    if (fs.existsSync(config.dbPath)) fs.unlinkSync(config.dbPath);
    if (fs.existsSync(config.dbPath + '-wal')) fs.unlinkSync(config.dbPath + '-wal');
    if (fs.existsSync(config.dbPath + '-shm')) fs.unlinkSync(config.dbPath + '-shm');
  });

  it('should create all 6 tables', () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map((t) => t.name);
    assert.ok(names.includes('channels'));
    assert.ok(names.includes('email_groups'));
    assert.ok(names.includes('group_channels'));
    assert.ok(names.includes('bidding_info'));
    assert.ok(names.includes('email_log'));
    assert.ok(names.includes('config'));
  });

  it('should insert default config values (at least 15)', () => {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as cnt FROM config').get() as { cnt: number };
    assert.ok(row.cnt >= 15);
  });

  it('should enforce UNIQUE on bidding_info.url', () => {
    const db = getDb();
    db.prepare(
      'INSERT INTO channels (name, url, parse_rule) VALUES (?, ?, ?)'
    ).run('test', 'http://example.com', 'citic');
    db.prepare(
      'INSERT INTO bidding_info (url, title, channel_id) VALUES (?, ?, ?)'
    ).run('http://a.com/1', 'title1', 1);
    assert.throws(() => {
      db.prepare(
        'INSERT INTO bidding_info (url, title, channel_id) VALUES (?, ?, ?)'
      ).run('http://a.com/1', 'title2', 1);
    });
  });

  it('should enforce UNIQUE on email_log (bidding_info_id, group_id)', () => {
    const db = getDb();
    db.prepare(
      'INSERT INTO email_groups (name, recipients) VALUES (?, ?)'
    ).run('g1', 'a@x.com');
    db.prepare(
      'INSERT INTO email_log (bidding_info_id, group_id) VALUES (?, ?)'
    ).run(1, 1);
    assert.throws(() => {
      db.prepare(
        'INSERT INTO email_log (bidding_info_id, group_id) VALUES (?, ?)'
      ).run(1, 1);
    });
  });

  it('should have channels.enabled default to 1', () => {
    const db = getDb();
    db.prepare(
      "INSERT INTO channels (name, url, parse_rule) VALUES ('t2', 'http://b.com', 'ceb')"
    ).run();
    const row = db.prepare('SELECT enabled FROM channels WHERE name = ?').get('t2') as { enabled: number };
    assert.strictEqual(row.enabled, 1);
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npx tsx --test server/test/db.test.ts
```

Expected: 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/db/connection.ts server/src/db/schema.ts server/test/db.test.ts
git commit -m "feat: add SQLite database connection and schema with WAL mode (6 tables, 15+ config defaults)"
```

---

### Task 6: 实现 Express 服务入口和健康检查路由

**Files:**
- Create: `server/src/routes/index.ts`
- Create: `server/src/index.ts`
- Create: `server/test/health.test.ts`

- [ ] **Step 1: 编写路由 server/src/routes/index.ts**

```typescript
import { Router } from 'express';
import { getDb } from '../db/connection.js';

const router = Router();

router.get('/api/health', (_req, res) => {
  const db = getDb();
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM sqlite_master WHERE type='table'")
    .get() as { cnt: number };
  res.json({
    status: 'ok',
    db: 'connected',
    tables: row.cnt,
    timestamp: new Date().toISOString(),
  });
});

export default router;
```

- [ ] **Step 2: 编写入口 server/src/index.ts**

```typescript
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { logger } from './logger.js';
import { initSchema } from './db/schema.js';
import routes from './routes/index.js';

initSchema();

export const app = express();
app.use(cors());
app.use(express.json());
app.use(routes);

export const server = app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port}`);
});
```

- [ ] **Step 3: 编写测试 server/test/health.test.ts**

```typescript
import { describe, it, after } from 'node:test';
import assert from 'node:assert';
import { server } from '../src/index.js';
import { config } from '../src/config.js';

describe('GET /api/health', () => {
  const baseUrl = `http://localhost:${config.port}`;

  after(() => {
    server.close();
  });

  it('should return status ok with db connected', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = (await res.json()) as { status: string; db: string; tables: number; timestamp: string };
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.db, 'connected');
    assert.strictEqual(body.tables, 6);
    assert.ok(body.timestamp);
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npx tsx --test server/test/health.test.ts
```

Expected: 1 test PASS.

- [ ] **Step 5: 启动服务手动验证**

```bash
npx tsx server/src/index.ts
```

另开终端：

```bash
curl http://localhost:3000/api/health
```

Expected:

```json
{"status":"ok","db":"connected","tables":6,"timestamp":"2026-05-31T..."}
```

- [ ] **Step 6: Commit**

```bash
git add server/src/routes/index.ts server/src/index.ts server/test/health.test.ts
git commit -m "feat: add Express server entry point with health check endpoint"
```

---

### Task 7: 搭建 Vue 3 前端骨架

**Files:**
- Create: `client/vite.config.ts`
- Create: `client/index.html`
- Create: `client/src/main.ts`
- Create: `client/src/App.vue`
- Create: `client/src/router/index.ts`
- Create: `client/src/views/Home.vue`
- Create: `client/src/views/ChannelManage.vue`
- Create: `client/src/views/GroupManage.vue`
- Create: `client/src/views/AiConfig.vue`
- Create: `client/src/views/EmailConfig.vue`
- Create: `client/src/views/SystemConfig.vue`
- Create: `client/src/views/History.vue`

- [ ] **Step 1: 编写 client/vite.config.ts**

```typescript
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
```

- [ ] **Step 2: 编写 client/index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>招投标信息爬虫</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>
```

- [ ] **Step 3: 编写 client/src/main.ts**

```typescript
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import App from './App.vue';
import router from './router';

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(ElementPlus, { locale: zhCn });
app.mount('#app');
```

- [ ] **Step 4: 编写 client/src/router/index.ts**

```typescript
import { createRouter, createWebHashHistory } from 'vue-router';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/Home.vue'),
  },
  {
    path: '/channels',
    name: 'Channels',
    component: () => import('../views/ChannelManage.vue'),
  },
  {
    path: '/groups',
    name: 'Groups',
    component: () => import('../views/GroupManage.vue'),
  },
  {
    path: '/ai-config',
    name: 'AiConfig',
    component: () => import('../views/AiConfig.vue'),
  },
  {
    path: '/email-config',
    name: 'EmailConfig',
    component: () => import('../views/EmailConfig.vue'),
  },
  {
    path: '/system',
    name: 'System',
    component: () => import('../views/SystemConfig.vue'),
  },
  {
    path: '/history',
    name: 'History',
    component: () => import('../views/History.vue'),
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

export default router;
```

- [ ] **Step 5: 编写 client/src/App.vue**

```vue
<template>
  <el-container style="height: 100vh">
    <el-aside width="200px">
      <el-menu :default-active="activeMenu" router>
        <el-menu-item index="/">
          <el-icon><HomeFilled /></el-icon>
          <span>首页</span>
        </el-menu-item>
        <el-menu-item index="/channels">
          <el-icon><Link /></el-icon>
          <span>频道配置</span>
        </el-menu-item>
        <el-menu-item index="/groups">
          <el-icon><UserFilled /></el-icon>
          <span>邮件组管理</span>
        </el-menu-item>
        <el-menu-item index="/ai-config">
          <el-icon><Cpu /></el-icon>
          <span>AI 配置</span>
        </el-menu-item>
        <el-menu-item index="/email-config">
          <el-icon><Message /></el-icon>
          <span>邮件配置</span>
        </el-menu-item>
        <el-menu-item index="/system">
          <el-icon><Setting /></el-icon>
          <span>系统配置</span>
        </el-menu-item>
        <el-menu-item index="/history">
          <el-icon><Clock /></el-icon>
          <span>历史数据</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-main>
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import {
  HomeFilled,
  Link,
  UserFilled,
  Cpu,
  Message,
  Setting,
  Clock,
} from '@element-plus/icons-vue';

const route = useRoute();
const activeMenu = computed(() => route.path);
</script>
```

- [ ] **Step 6: 编写 Home.vue**

```vue
<template>
  <div>
    <h1>招投标信息爬虫</h1>
    <p>从政府/企业网站爬取招投标公告，AI 提取结构化字段，邮件推送</p>
  </div>
</template>
```

- [ ] **Step 7: 创建 5 个占位视图**

`client/src/views/ChannelManage.vue`:

```vue
<template>
  <div><h2>频道配置</h2><p>待实现</p></div>
</template>
```

同样创建 `GroupManage.vue`、`AiConfig.vue`、`EmailConfig.vue`、`SystemConfig.vue`、`History.vue`，`<h2>` 标题依次为：邮件组管理、AI 配置、邮件配置、系统配置、历史数据。

- [ ] **Step 8: 启动前端验证**

```bash
npm run dev:client
```

访问 `http://localhost:5173`，确认：
- 左侧菜单栏 7 项可点击
- 点击切换右侧内容
- 首页显示"招投标信息爬虫"

- [ ] **Step 9: 全栈联调验证**

```bash
npm run dev
```

访问 `http://localhost:5173/api/health` 确认 vite proxy 工作（应返回 JSON）。

- [ ] **Step 10: 运行 vue-tsc 类型检查**

```bash
npm --prefix client run build
```

Expected: 构建成功，无类型错误。

- [ ] **Step 11: Commit**

```bash
git add client/
git commit -m "feat: add Vue 3 frontend scaffold with Element Plus layout, routing, and placeholder pages"
```

---

## 阶段 1 验收标准

- [ ] `npm run dev` 一行命令同时启动前后端
- [ ] `GET /api/health` 返回 `{ status: "ok", db: "connected", tables: 6 }`
- [ ] `npm test` 全部测试通过（config、db、health，共 9 个测试）
- [ ] `npm run build` 前端构建成功
- [ ] SQLite 数据库 `server/data/zbs.db` 自动创建，WAL 模式
- [ ] 6 张表完整创建，15+ 条默认配置已写入
- [ ] 前端 Vue 3 页面可访问，7 个路由正常工作
- [ ] `shared/fields.ts` 字段定义可被 server 和 client 同时引用

---

## 后续阶段预览

| 阶段 | 内容 | 依赖阶段 |
|------|------|---------|
| 2 爬虫引擎 | fetch/parse/dedup/filter + 4 个网站规则 + 反爬 | 1 |
| 3 AI + 邮件 | AI 提取 + SMTP 发送 + HTML 邮件构建 | 1, 2 |
| 4 前端全功能 | 6 个配置页面完整实现 | 1, 2, 3 |
| 5 定时 + 收尾 | node-cron 调度 + 实时日志 SSE + 过期清理 | 1, 2, 3, 4 |
