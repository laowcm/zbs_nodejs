# 阶段 2：爬虫引擎 实现计划

**Status:** Implemented

> **Note:** 本计划基于自建 Fetcher 架构实现（axios + Playwright 双通道）。Crawlee 迁移方案见 [ADR-0002](../../adr/0002-crawlee-migration.md)，迁移后 engine.ts、fetcher.ts、规则文件等将重写。
>
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现完整的爬虫引擎，支持 4 类网站的解析、反爬、去重存储，三种执行模式（全局/按组/按频道），结果通过 API 可查询。

**Architecture:** `BaseRule` 接口定义 `walk()` 异步生成器（把翻页/关键字搜索的迭代逻辑下放到规则层），`Fetcher` 封装 axios/Playwright 双通道，`Engine` 只做编排调度不做规则细节判断。每个频道按根域名串行、跨域名并行，通过 `p-limit` 控制并发。

**Tech Stack:** axios, cheerio, playwright, p-limit, uuid

**参考:** `~/git_proj/zbs/crawler/` 的 Python 实现，但修正了 engine 中硬编码规则类型的架构问题。

---

## 文件结构

```
server/src/
├── crawler/
│   ├── fetcher.ts              # HTTP 层：axios + UA 轮换 + 随机延迟 + Playwright 回退
│   ├── filter.ts               # 包含词/排除词匹配
│   ├── dedup.ts                # URL + title/date 两步去重
│   ├── engine.ts               # 编排器：三种模式 + 并发调度 + 存储
│   └── rules/
│       ├── types.ts             # CrawlRule 接口 + ListItem 类型 + RuleRegistry
│       ├── citic.ts             # CITIC 招标（HTML 列表 + 翻页）
│       ├── ccgp.ts              # CCGP 列表页（HTML + 翻页）
│       ├── ccgp_search.ts       # CCGP 搜索（GET API + 反爬检测）
│       └── ceb.ts               # CEB 平台（POST API + JSON）
├── routes/
│   └── index.ts                # 修改：添加 /api/crawl, /api/bidding-info, /api/channels 路由
└── test/
    └── crawler.test.ts          # 集成测试
```

---

### Task 1: 安装新依赖

**Files:**
- Modify: `server/package.json` (dependencies)

- [ ] **Step 1: 安装依赖**

```bash
npm install --prefix server axios cheerio playwright p-limit uuid
npm install --prefix server -D @types/uuid
```

- [ ] **Step 2: Commit**

```bash
git add server/package.json server/package-lock.json
git commit -m "chore: add axios, cheerio, playwright, p-limit, uuid"
```

---

### Task 2: 定义 CrawlRule 接口和共享类型

**Files:**
- Create: `server/src/crawler/rules/types.ts`

- [ ] **Step 1: 编写 types.ts**

```typescript
export interface ListItem {
  title: string;
  url: string;
  date: string;
}

export interface CrawlOptions {
  maxPages: number;
  searchIntervalSec: number;
}

/**
 * 爬取规则接口。
 * walk() 是核心入口，把翻页/搜索的迭代策略下放到各规则实现。
 * 引擎只调用 walk() 收集结果，不关心规则内部如何分页。
 */
export interface CrawlRule {
  /** 规则名称，如 'citic', 'ccgp', 'ccgp_search', 'ceb' */
  readonly name: string;

  /**
   * 异步生成器：逐条产出列表页条目。
   * 对列表型规则（citic/ccgp）：分页循环直到无下一页或超过 maxPages。
   * 对搜索型规则（ccgp_search/ceb）：逐关键字 + 逐分页循环。
   */
  walk(
    url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher
  ): AsyncGenerator<ListItem>;

  /** 从详情页 HTML 提取正文文本 */
  extractContent(raw: string): string;
}

/**
 * Fetcher 接口 —— walk() 通过此接口发请求，
 * 引擎负责创建和管理 Fetcher 实例（含 Playwright browser）。
 */
export interface Fetcher {
  /** GET 或 POST 获取原始响应，失败时自动回退 Playwright */
  fetch(
    url: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string | URLSearchParams;
      referer?: string;
    }
  ): Promise<string | null>;

  /** 释放资源（关闭 Playwright browser） */
  dispose(): Promise<void>;
}

/**
 * URL → 规则自动匹配注册表
 */
export const RULE_REGISTRY: Record<string, CrawlRule> = {};

export function registerRule(rule: CrawlRule): void {
  RULE_REGISTRY[rule.name] = rule;
}

export function detectRule(url: string): CrawlRule | null {
  if (/bidding\.citic/i.test(url)) return RULE_REGISTRY['citic'] ?? null;
  if (/search\.ccgp\.gov\.cn|bxsearch/i.test(url))
    return RULE_REGISTRY['ccgp_search'] ?? null;
  if (/ccgp\.gov\.cn/i.test(url)) return RULE_REGISTRY['ccgp'] ?? null;
  if (/cebpubservice\.com/i.test(url)) return RULE_REGISTRY['ceb'] ?? null;
  return null;
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/rules/types.ts
git commit -m "feat: add CrawlRule interface, Fetcher interface, and rule registry"
```

---

### Task 3: 实现 Fetcher（axios + UA 轮换 + 随机延迟 + Playwright 回退）

**Files:**
- Create: `server/src/crawler/fetcher.ts`
- Create: `server/test/fetcher.test.ts`

- [ ] **Step 1: 编写 fetcher.ts**

```typescript
import axios, { AxiosInstance } from 'axios';
import { randomBytes } from 'crypto';
import { logger } from '../logger.js';
import type { Fetcher } from './rules/types.js';

let PlaywrightModule: typeof import('playwright') | null = null;

async function getPlaywright() {
  if (!PlaywrightModule) {
    PlaywrightModule = await import('playwright');
  }
  return PlaywrightModule;
}

export async function createFetcher(): Promise<Fetcher> {
  const pw = await getPlaywright();
  const browser = await pw.chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-setuid-sandbox',
    ],
  });
  logger.info('Playwright Chromium launched');

  return new FetcherImpl(browser);
}

import type { Browser } from 'playwright';

const UA_LIST = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
];

function randomUA(): string {
  return UA_LIST[Math.floor(Math.random() * UA_LIST.length)];
}

function randomDelay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

class FetcherImpl implements Fetcher {
  private axios: AxiosInstance;
  private browser: Browser;

  constructor(browser: Browser) {
    this.browser = browser;
    this.axios = axios.create({
      timeout: 30000,
      headers: { 'User-Agent': randomUA() },
    });
  }

  async fetch(
    url: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string | URLSearchParams;
      referer?: string;
    }
  ): Promise<string | null> {
    const method = options?.method ?? 'GET';
    const headers: Record<string, string> = {
      'User-Agent': randomUA(),
      ...options?.headers,
    };
    if (options?.referer) {
      headers['Referer'] = options.referer;
    }

    try {
      const resp = await this.axios.request({
        method,
        url,
        headers,
        data: options?.body,
        responseType: 'arraybuffer',
      });

      const contentType = String(resp.headers['content-type'] || '');
      const charset = contentType.includes('charset=')
        ? contentType.split('charset=')[1].split(';')[0].trim()
        : 'utf-8';

      let text: string;
      if (/gb/i.test(charset)) {
        const iconv = await import('iconv-lite');
        text = iconv.default.decode(Buffer.from(resp.data), 'gb18030');
      } else {
        text = new TextDecoder('utf-8', { fatal: false }).decode(
          Buffer.from(resp.data)
        );
      }

      logger.info(`Fetched ${url} (${text.length} bytes) via axios`);
      return text;
    } catch (err) {
      logger.warn(`axios fetch failed for ${url}: ${err}, falling back to Playwright`);
      return this.fetchPlaywright(url, options?.referer);
    }
  }

  private async fetchPlaywright(url: string, referer?: string): Promise<string | null> {
    try {
      const context = await this.browser.newContext({
        userAgent: randomUA(),
      });
      const page = await context.newPage();
      if (referer) {
        await page.setExtraHTTPHeaders({ Referer: referer });
      }

      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      const html = await page.content();

      await context.close();
      logger.info(`Fetched ${url} (${html.length} bytes) via Playwright`);
      return html;
    } catch (err) {
      logger.error(`Playwright also failed for ${url}: ${err}`);
      return null;
    }
  }

  async dispose(): Promise<void> {
    await this.browser.close();
    logger.info('Playwright Chromium closed');
  }
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。（iconv-lite 类型可能需要安装 `@types/iconv-lite` 或在 fetcher.ts 中用 `// @ts-ignore` 处理）

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/fetcher.ts
git commit -m "feat: add Fetcher with axios + UA rotation + random delay + Playwright fallback"
```

---

### Task 4: 实现 filter.ts（包含词/排除词匹配）

**Files:**
- Create: `server/src/crawler/filter.ts`
- Create: `server/test/filter.test.ts`

- [ ] **Step 1: 编写 filter.ts**

```typescript
/**
 * 检查标题是否匹配包含词/排除词规则。
 * - 包含词为空：不匹配（该组-频道关联不生效）
 * - 多个包含词 OR 关系，匹配其一即通过
 * - 排除词优先：任一排除词命中则排除
 */
export function matchesKeywords(
  title: string,
  includeWords: string[],
  excludeWords: string[]
): boolean {
  if (includeWords.length === 0) return false;

  for (const ew of excludeWords) {
    if (ew && title.includes(ew)) return false;
  }

  for (const iw of includeWords) {
    if (iw && title.includes(iw)) return true;
  }

  return false;
}

/**
 * 解析逗号分隔的关键字字符串（支持全角/半角逗号和分号）
 */
export function parseWords(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[,，;；]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
```

- [ ] **Step 2: 编写测试 filter.test.ts**

```typescript
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { matchesKeywords, parseWords } from '../src/crawler/filter.js';

describe('matchesKeywords', () => {
  it('should return false when includeWords is empty', () => {
    assert.strictEqual(matchesKeywords('消防工程招标', [], ['废标']), false);
  });

  it('should match when title contains any include word', () => {
    assert.strictEqual(
      matchesKeywords('消防工程招标公告', ['消防', '电梯'], []),
      true
    );
  });

  it('should not match when title contains no include words', () => {
    assert.strictEqual(
      matchesKeywords('空调维修招标公告', ['消防', '电梯'], []),
      false
    );
  });

  it('should exclude even if include matches (exclude priority)', () => {
    assert.strictEqual(
      matchesKeywords('消防工程废标公告', ['消防'], ['废标']),
      false
    );
  });

  it('should not exclude when exclude word is empty string', () => {
    assert.strictEqual(
      matchesKeywords('消防工程招标', ['消防'], ['']),
      true
    );
  });
});

describe('parseWords', () => {
  it('should split by comma', () => {
    assert.deepStrictEqual(parseWords('消防,电梯'), ['消防', '电梯']);
  });

  it('should split by Chinese comma', () => {
    assert.deepStrictEqual(parseWords('消防，电梯'), ['消防', '电梯']);
  });

  it('should split by semicolon', () => {
    assert.deepStrictEqual(parseWords('消防;电梯'), ['消防', '电梯']);
  });

  it('should return empty array for empty string', () => {
    assert.deepStrictEqual(parseWords(''), []);
  });

  it('should trim whitespace', () => {
    assert.deepStrictEqual(parseWords(' 消防 , 电梯 '), ['消防', '电梯']);
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
npx tsx --test server/test/filter.test.ts
```

Expected: 8 tests PASS.

- [ ] **Step 4: Commit**

```bash
git add server/src/crawler/filter.ts server/test/filter.test.ts
git commit -m "feat: add keyword filter with include/exclude matching"
```

---

### Task 5: 实现 dedup.ts（两步去重）

**Files:**
- Create: `server/src/crawler/dedup.ts`
- Create: `server/test/dedup.test.ts`

- [ ] **Step 1: 编写 dedup.ts**

```typescript
import type Database from 'better-sqlite3';

export interface DedupChecker {
  isDuplicate(url: string, title: string, publishDate: string): boolean;
}

export function createDedupChecker(db: Database.Database): DedupChecker {
  const urlStmt = db.prepare('SELECT id FROM bidding_info WHERE url = ?');
  const titleDateStmt = db.prepare(
    'SELECT id FROM bidding_info WHERE title = ? AND publish_date = ?'
  );

  return {
    isDuplicate(url: string, title: string, publishDate: string): boolean {
      if (urlStmt.get(url)) return true;
      if (titleDateStmt.get(title, publishDate)) return true;
      return false;
    },
  };
}
```

- [ ] **Step 2: 编写测试 dedup.test.ts**

```typescript
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { getDb, closeDb } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';
import { createDedupChecker } from '../src/crawler/dedup.js';
import { config } from '../src/config.js';

describe('dedup', () => {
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

  it('should detect URL duplicate', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    assert.strictEqual(checker.isDuplicate('http://a.com/1', 'title1', '2026-01-01'), false);

    db.prepare(
      'INSERT INTO channels (name, url, parse_rule) VALUES (?, ?, ?)'
    ).run('t', 'http://x.com', 'citic');
    db.prepare(
      'INSERT INTO bidding_info (url, title, channel_id, publish_date) VALUES (?, ?, ?, ?)'
    ).run('http://a.com/1', 'title1', 1, '2026-01-01');

    assert.strictEqual(checker.isDuplicate('http://a.com/1', 'other', '2026-06-01'), true);
  });

  it('should detect title+date duplicate (different URL)', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    assert.strictEqual(
      checker.isDuplicate('http://a.com/2', 'title1', '2026-01-01'),
      true
    );
  });

  it('should pass new item', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    assert.strictEqual(
      checker.isDuplicate('http://a.com/3', 'title3', '2026-03-01'),
      false
    );
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
npx tsx --test server/test/dedup.test.ts
```

Expected: 3 tests PASS.

- [ ] **Step 4: Commit**

```bash
git add server/src/crawler/dedup.ts server/test/dedup.test.ts
git commit -m "feat: add two-step dedup (URL + title/date)"
```

---

### Task 6: 实现 CITIC 规则（HTML 列表 + 翻页）

**Files:**
- Create: `server/src/crawler/rules/citic.ts`

- [ ] **Step 1: 编写 citic.ts**

```typescript
import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const rule: CrawlRule = {
  name: 'citic',

  async *walk(
    url: string,
    _keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher
  ): AsyncGenerator<ListItem> {
    const MAX_PAGES = options.maxPages;
    let pageNum = 1;
    let currentUrl: string | null = url;

    while (currentUrl && pageNum <= MAX_PAGES) {
      logger.info(`CITIC page ${pageNum}: ${currentUrl}`);
      await randomDelay(1, 3);

      const html = await fetcher.fetch(currentUrl, { referer: url });
      if (!html) break;

      const $ = cheerio.load(html);
      const links = $('a[href]');
      let itemCount = 0;

      links.each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (!/\/pattern\/\d+\.jhtml$/i.test(href)) return;
        if (text.length < 6) return;

        const parentText = $(el).parent().text();
        const dateMatch = parentText.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/);

        const fullUrl = new URL(href, currentUrl!).href;
        const title = text.replace(/发布日期.*$/, '').trim();

        itemCount++;
        yield { title, url: fullUrl, date: dateMatch ? dateMatch[0] : '' };
      });

      if (itemCount === 0) break;

      currentUrl = nextPageUrl(html, currentUrl, pageNum);
      pageNum++;
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);
    $('script, style, nav, footer, header').remove();
    const h = $('h1, h2, h3').first().text().trim();
    const body = $('body').text().replace(/\s+/g, ' ').trim();
    return [h, body].filter(Boolean).join('\n');
  },
};

function nextPageUrl(html: string, baseUrl: string, pageNum: number): string | null {
  const pageMatch = html.match(/index_(\d+)\.jhtml/);
  if (pageMatch) {
    const maxPage = parseInt(pageMatch[1]);
    if (pageNum >= maxPage) return null;
  }
  return baseUrl.replace(/index(?:_\d+)?\.jhtml/, `index_${pageNum + 1}.jhtml`);
}

async function randomDelay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

registerRule(rule);
export default rule;
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/rules/citic.ts
git commit -m "feat: add CITIC rule (HTML list + pagination)"
```

---

### Task 7: 实现 CCGP 列表规则（HTML + 翻页）

**Files:**
- Create: `server/src/crawler/rules/ccgp.ts`

- [ ] **Step 1: 编写 ccgp.ts**

```typescript
import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const rule: CrawlRule = {
  name: 'ccgp',

  async *walk(
    url: string,
    _keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher
  ): AsyncGenerator<ListItem> {
    let pageNum = 1;
    let currentUrl: string | null = url;

    while (currentUrl && pageNum <= options.maxPages) {
      logger.info(`CCGP page ${pageNum}: ${currentUrl}`);
      await randomDelay(1, 3);

      const html = await fetcher.fetch(currentUrl, { referer: url });
      if (!html) break;

      const $ = cheerio.load(html);
      const links = $('a[href]');
      let itemCount = 0;

      links.each((_, el) => {
        const href = $(el).attr('href') || '';
        if (!/\/\d{6}\/t\d{8}_\d+\.htm$/i.test(href)) return;
        const text = $(el).text().trim();

        const parentText = $(el).parent().text();
        const dateMatch =
          parentText.match(/\d{4}年\d{1,2}月\d{1,2}日/) ||
          parentText.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/);

        const fullUrl = new URL(href, currentUrl!).href;

        itemCount++;
        yield {
          title: text,
          url: fullUrl,
          date: dateMatch ? dateMatch[0] : '',
        };
      });

      if (itemCount === 0) break;

      currentUrl = nextPageUrl(html, pageNum);
      pageNum++;
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);
    $('script, style, nav, footer, header').remove();

    const h = $('h1, h2, h3, title').first().text().trim();

    const pairs: string[] = [];
    $('table tr').each((_, tr) => {
      const tds = $(tr).find('td');
      if (tds.length === 2) {
        const key = tds.eq(0).text().trim();
        const val = tds.eq(1).text().trim();
        if (key && val) pairs.push(`${key}: ${val}`);
      }
    });

    const body = $('body').text().replace(/\s+/g, ' ').trim();
    return [h, ...pairs, body].filter(Boolean).join('\n');
  },
};

function nextPageUrl(html: string, pageNum: number): string | null {
  const match = html.match(/共\s*(\d+)\s*条/);
  if (match) {
    const total = parseInt(match[1]);
    if (pageNum * 20 >= total) return null;
  }
  return `index_${pageNum + 1}.htm`;
}

async function randomDelay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

registerRule(rule);
export default rule;
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/rules/ccgp.ts
git commit -m "feat: add CCGP list rule (HTML + pagination)"
```

---

### Task 8: 实现 CCGP 搜索规则（GET API + 反爬检测 + 长暂停）

**Files:**
- Create: `server/src/crawler/rules/ccgp_search.ts`

- [ ] **Step 1: 编写 ccgp_search.ts**

```typescript
import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';
import { default as ccgpRule } from './ccgp.js';

const CCGP_SEARCH_URL = 'https://search.ccgp.gov.cn/bxsearch';
const LONG_PAUSE_INTERVAL = 5;

const rule: CrawlRule = {
  name: 'ccgp_search',

  async *walk(
    _url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher
  ): AsyncGenerator<ListItem> {
    const searchDelay = getSearchDelay();
    const seen = new Set<string>();

    for (let ki = 0; ki < keywords.length; ki++) {
      const keyword = keywords[ki];
      const pageSize = 20;
      let offset = 0;
      let pageWithinKw = 0;

      while (offset < pageSize * options.maxPages) {
        if (ki > 0 || pageWithinKw > 0) {
          // 搜索型间隔（默认 5s ±50%）
          const d = searchDelay() * 1000;
          logger.info(`CCGP search delay ${(d / 1000).toFixed(1)}s`);
          await new Promise((r) => setTimeout(r, d));
        }

        const params = new URLSearchParams({
          searchtype: '1',
          page_index: String(Math.floor(offset / pageSize)),
          kw: keyword,
          dbselect: 'bidx',
          bidSort: '1',
          timeType: '2',
        });

        const html = await fetcher.fetch(`${CCGP_SEARCH_URL}?${params}`);
        if (!html) break;

        if (/频繁访问|事件ID/.test(html)) {
          logger.warn('CCGP search rate limited, cooling down 300s');
          await new Promise((r) => setTimeout(r, 300_000));
          continue;
        }

        const $ = cheerio.load(html);
        const items = $('ul.vT-srch-result-list-bid > li, ul.c_list li');
        if (items.length === 0) break;

        items.each((_, el) => {
          const a = $(el).find('a[href]').first();
          const href = a.attr('href') || '';
          const title = a.text().trim();

          const dateMatch = $(el)
            .text()
            .match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/);

          if (!href || !title) return;

          let dedupKey: string;
          try {
            dedupKey = new URL(href).pathname;
          } catch {
            dedupKey = href;
          }

          if (seen.has(dedupKey)) return;
          seen.add(dedupKey);

          yield {
            title,
            url: href,
            date: dateMatch ? dateMatch[0] : '',
          };
        });

        offset += pageSize;
        pageWithinKw++;

        if (pageWithinKw % LONG_PAUSE_INTERVAL === 0) {
          const pause = 10_000 + Math.random() * 5_000;
          logger.info(`CCGP search long pause ${(pause / 1000).toFixed(1)}s`);
          await new Promise((r) => setTimeout(r, pause));
        }
      }
    }
  },

  extractContent(raw: string): string {
    return ccgpRule.extractContent(raw);
  },
};

function getSearchDelay(): () => number {
  const base = parseFloat(process.env.SEARCH_DELAY_SEC || '5');
  return () => base * (0.5 + Math.random());
}

registerRule(rule);
export default rule;
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/rules/ccgp_search.ts
git commit -m "feat: add CCGP search rule (GET API + rate limit detection + long pause)"
```

---

### Task 9: 实现 CEB 规则（POST API + JSON）

**Files:**
- Create: `server/src/crawler/rules/ceb.ts`

- [ ] **Step 1: 编写 ceb.ts**

```typescript
import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const CEB_SEARCH_URL =
  'https://www.cebpubservice.com/searchbusinesstypebeforedooraction/getStringMethod.do';

const rule: CrawlRule = {
  name: 'ceb',

  async *walk(
    _url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher
  ): AsyncGenerator<ListItem> {
    const seen = new Set<string>();

    for (const keyword of keywords) {
      for (let pageNo = 0; pageNo < options.maxPages; pageNo++) {
        const searchDelay = parseFloat(process.env.SEARCH_DELAY_SEC || '5');
        const d = searchDelay * (0.5 + Math.random()) * 1000;
        await new Promise((r) => setTimeout(r, d));

        const payload = new URLSearchParams({
          searchName: keyword,
          pageNo: String(pageNo),
          row: '15',
          businessType: '招标公告',
        });

        const raw = await fetcher.fetch(CEB_SEARCH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          },
          body: payload,
        });

        if (!raw) break;

        let data: any;
        try {
          data = JSON.parse(raw);
        } catch {
          logger.warn(`CEB JSON parse failed for keyword "${keyword}" page ${pageNo}`);
          break;
        }

        const returnlist = data?.object?.returnlist;
        if (!returnlist || returnlist.length === 0) break;

        for (const item of returnlist) {
          const title = item.projectname || item.title || '';
          const url = item.url || item.infodetailurl || '';
          const date = item.crawltime || item.tenderdate || '';

          if (!title || !url) continue;

          const dedupKey = title + date;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);

          yield { title, url, date };
        }

        const totalCount = data?.object?.page?.totalCount ?? 0;
        if ((pageNo + 1) * 15 >= totalCount) break;
      }
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);
    $('script, style').remove();

    // 尝试从 <script> 中提取嵌入 JSON
    const scripts = $('script').toArray();
    for (const script of scripts) {
      const text = $(script).html() || '';
      if (text.includes('projectname') || text.includes('projectName')) {
        try {
          const jsonMatch = text.match(/\{[^}]*"project[nN]ame"[^}]*\}/);
          if (jsonMatch) {
            const obj = JSON.parse(jsonMatch[0]);
            return obj.projectname || obj.projectName || $('body').text().trim();
          }
        } catch {
          // ignore
        }
      }
    }

    return $('body').text().replace(/\s+/g, ' ').trim();
  },
};

registerRule(rule);
export default rule;
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/rules/ceb.ts
git commit -m "feat: add CEB rule (POST API + JSON)"
```

---

### Task 10: 实现 Engine 编排器 + API 路由

**Files:**
- Create: `server/src/crawler/engine.ts`
- Modify: `server/src/routes/index.ts` (添加 API 路由)

- [ ] **Step 1: 编写 engine.ts**

```typescript
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import { createFetcher } from './fetcher.js';
import { matchesKeywords, parseWords } from './filter.js';
import { createDedupChecker } from './dedup.js';
import {
  detectRule,
  RULE_REGISTRY,
  type ListItem,
  type Fetcher,
} from './rules/types.js';

// 确保所有规则被注册（副作用 import）
import './rules/citic.js';
import './rules/ccgp.js';
import './rules/ccgp_search.js';
import './rules/ceb.js';

export interface CrawlResult {
  channelId: number;
  channelName: string;
  items: number;
  batchId: string;
}

export interface CrawlOptions {
  maxPages: number;
  searchIntervalSec: number;
}

/**
 * 全局模式：爬取所有已启用的邮件组关联的频道（并集去重）
 */
export async function crawlGlobal(options: CrawlOptions): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(
      `SELECT DISTINCT c.id, c.name, c.url, c.parse_rule
       FROM channels c
       JOIN group_channels gc ON gc.channel_id = c.id
       JOIN email_groups eg ON eg.id = gc.group_id
       WHERE c.enabled = 1 AND eg.enabled = 1`
    )
    .all() as any[];

  return executeCrawl(channels, options);
}

/**
 * 按邮件组模式：爬取指定邮件组关联的频道
 */
export async function crawlByGroup(
  groupId: number,
  options: CrawlOptions
): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(
      `SELECT DISTINCT c.id, c.name, c.url, c.parse_rule
       FROM channels c
       JOIN group_channels gc ON gc.channel_id = c.id
       WHERE gc.group_id = ? AND c.enabled = 1`
    )
    .all(groupId) as any[];

  return executeCrawl(channels, options);
}

/**
 * 按频道模式：爬取指定频道，不发送邮件
 */
export async function crawlByChannel(
  channelId: number,
  options: CrawlOptions
): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(
      `SELECT id, name, url, parse_rule FROM channels WHERE id = ?`
    )
    .all(channelId) as any[];

  return executeCrawl(channels, options);
}

async function executeCrawl(
  channels: any[],
  options: CrawlOptions
): Promise<CrawlResult[]> {
  const results: CrawlResult[] = [];
  const fetcher = await createFetcher();
  const db = getDb();
  const dedup = createDedupChecker(db);
  const batchId = uuidv4();

  try {
    // 按根域名分组：同域名串行，不同域名并行
    const domainGroups = new Map<string, any[]>();
    for (const ch of channels) {
      try {
        const domain = new URL(ch.url).hostname;
        if (!domainGroups.has(domain)) domainGroups.set(domain, []);
        domainGroups.get(domain)!.push(ch);
      } catch {
        logger.warn(`Invalid URL for channel ${ch.id}: ${ch.url}`);
      }
    }

    // 串行处理每个域名组，组内串行
    for (const [domain, groupChannels] of domainGroups) {
      logger.info(`Processing domain: ${domain} (${groupChannels.length} channels)`);

      for (const ch of groupChannels) {
        const rule = detectRule(ch.url);
        if (!rule) {
          logger.warn(`No rule for channel ${ch.id} (${ch.url})`);
          continue;
        }

        // 收集该频道关联的所有邮件组的 include_words 作为搜索关键字
        const keywords = getChannelKeywords(db, ch.id);

        const items: ListItem[] = [];
        for await (const item of rule.walk(ch.url, keywords, options, fetcher)) {
          items.push(item);
        }

        // 存储 + 去重
        let stored = 0;
        const insert = db.prepare(`
          INSERT OR IGNORE INTO bidding_info
            (url, title, publish_date, channel_id, batch_id, created_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
        `);

        for (const item of items) {
          if (dedup.isDuplicate(item.url, item.title, item.date)) continue;

          // 只检查同根域名
          try {
            if (new URL(item.url).hostname !== new URL(ch.url).hostname) continue;
          } catch {
            continue;
          }

          insert.run(item.url, item.title, item.date || null, ch.id, batchId);
          stored++;
        }

        logger.info(`Channel ${ch.id} (${ch.name}): ${items.length} fetched, ${stored} new`);
        results.push({
          channelId: ch.id,
          channelName: ch.name,
          items: stored,
          batchId,
        });
      }
    }
  } finally {
    await fetcher.dispose();
  }

  return results;
}

function getChannelKeywords(db: ReturnType<typeof getDb>, channelId: number): string[] {
  const rows = db
    .prepare(
      `SELECT include_words FROM group_channels
       WHERE channel_id = ? AND include_words != ''`
    )
    .all(channelId) as { include_words: string }[];

  const keywordSet = new Set<string>();
  for (const row of rows) {
    for (const w of parseWords(row.include_words)) {
      keywordSet.add(w);
    }
  }
  return [...keywordSet];
}
```

- [ ] **Step 2: 添加 API 路由（修改 server/src/routes/index.ts）**

在现有路由文件末尾添加：

```typescript
import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import { crawlGlobal, crawlByGroup, crawlByChannel } from '../crawler/engine.js';

const router = Router();

router.get('/api/health', (_req, res) => { /* 现有代码不变 */ });

// --- 新增路由 ---

/** 触发全局爬取 */
router.post('/api/crawl/global', async (_req, res, next) => {
  try {
    const db = getDb();
    const maxPages = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value || '10'
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)?.value || '5'
    );

    logger.info('Global crawl triggered via API');
    const results = await crawlGlobal({ maxPages, searchIntervalSec: searchDelay });
    res.json({ success: true, results });
  } catch (err) {
    next(err);
  }
});

/** 按邮件组爬取 */
router.post('/api/crawl/group/:id', async (req, res, next) => {
  try {
    const groupId = parseInt(req.params.id);
    const db = getDb();
    const maxPages = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value || '10'
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)?.value || '5'
    );

    logger.info(`Group crawl triggered for group ${groupId}`);
    const results = await crawlByGroup(groupId, { maxPages, searchIntervalSec: searchDelay });
    res.json({ success: true, results });
  } catch (err) {
    next(err);
  }
});

/** 按频道爬取（不发送邮件） */
router.post('/api/crawl/channel/:id', async (req, res, next) => {
  try {
    const channelId = parseInt(req.params.id);
    const db = getDb();
    const maxPages = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value || '10'
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)?.value || '5'
    );

    logger.info(`Channel crawl triggered for channel ${channelId}`);
    const results = await crawlByChannel(channelId, { maxPages, searchIntervalSec: searchDelay });
    res.json({ success: true, results });
  } catch (err) {
    next(err);
  }
});

/** 查询招投标信息 */
router.get('/api/bidding-info', (req, res, next) => {
  try {
    const db = getDb();
    const { page = '1', pageSize = '50', dateFrom, dateTo, channelId } = req.query;
    const offset = (parseInt(page as string) - 1) * parseInt(pageSize as string);
    const limit = parseInt(pageSize as string);

    let where = '1=1';
    const params: any[] = [];
    if (dateFrom) { where += ' AND created_at >= ?'; params.push(dateFrom); }
    if (dateTo) { where += ' AND created_at <= ?'; params.push(dateTo); }
    if (channelId) { where += ' AND channel_id = ?'; params.push(parseInt(channelId as string)); }

    const total = (db.prepare(`SELECT COUNT(*) as cnt FROM bidding_info WHERE ${where}`).get(...params) as any).cnt;
    const rows = db.prepare(
      `SELECT * FROM bidding_info WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, offset);

    res.json({ total, page: parseInt(page as string), pageSize: limit, rows });
  } catch (err) {
    next(err);
  }
});

/** 查询频道列表 */
router.get('/api/channels', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM channels ORDER BY id').all();
    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

/** CRUD 频道 */
router.post('/api/channels', (req, res, next) => {
  try {
    const db = getDb();
    const { name, url, parse_rule, enabled } = req.body;
    const result = db.prepare(
      'INSERT INTO channels (name, url, parse_rule, enabled) VALUES (?, ?, ?, ?)'
    ).run(name, url, parse_rule, enabled ?? 1);
    res.json({ id: result.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

router.put('/api/channels/:id', (req, res, next) => {
  try {
    const db = getDb();
    const { name, url, parse_rule, enabled } = req.body;
    db.prepare(
      `UPDATE channels SET name=?, url=?, parse_rule=?, enabled=?, updated_at=datetime('now') WHERE id=?`
    ).run(name, url, parse_rule, enabled ?? 1, parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/api/channels/:id', (req, res, next) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM channels WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
```

**注意:** 需要把现有的 `routes/index.ts` 中的 health 路由和上面新路由合并。实际修改时，保留现有 health handler，然后追加新路由。

- [ ] **Step 3: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

Expected: 无错误。

- [ ] **Step 4: Commit**

```bash
git add server/src/crawler/engine.ts server/src/routes/index.ts
git commit -m "feat: add crawl engine with 3 modes + REST API routes for crawl and channels"
```

---

## 阶段 2 验收标准

- [ ] `POST /api/crawl/channel/:id` 触发单频道爬取，结果入库
- [ ] `GET /api/bidding-info` 返回爬取结果（分页、日期筛选）
- [ ] `GET /api/channels` 返回频道列表，CRUD 正常
- [ ] 两步去重生效：同 URL 或同 title+date 不重复入库
- [ ] Playwright 服务安装就绪（`npx playwright install chromium`）
- [ ] `npm test` 全部测试通过（含新增的 filter、dedup 测试）
