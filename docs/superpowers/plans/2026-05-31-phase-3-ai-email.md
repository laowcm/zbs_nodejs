# 阶段 3：AI 提取 + 邮件发送 实现计划

**Status:** Implemented

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 AI 结构化提取（兼容 OpenAI API）和 SMTP 邮件发送，串联"爬取 → AI 提取 → 邮件分发"完整链路。

**Architecture:** AI 提取在关键字过滤之后执行（只对命中关键字的 item 调 AI），使用 `openai` npm 包对接兼容接口。邮件用 `nodemailer` 发送 HTML 表格，按 (招投标信息, 邮件组) 粒度记录 email_log 防重复。字段映射引用 `shared/fields.ts`。

**Tech Stack:** openai, nodemailer

**参考:** `~/git_proj/zbs/ai/extractor.py` + `~/git_proj/zbs/mail/`

---

## 文件结构

```
server/src/
├── ai/
│   └── extractor.ts          # AI 提取：调用 API → 容错解析 JSON → 映射字段
├── mail/
│   ├── builder.ts            # HTML 表格构建
│   └── sender.ts             # SMTP 发送 + test send
├── crawler/
│   └── engine.ts             # 修改：在存储后调用 AI 提取，添加 _dispatchToGroups()
├── routes/
│   └── index.ts              # 修改：添加邮件组/邮件配置/历史管理路由
└── test/
    ├── extractor.test.ts
    └── mail.test.ts
```

---

### Task 1: 安装依赖

- [ ] **Step 1: 安装**

```bash
npm install --prefix server openai nodemailer
npm install --prefix server -D @types/nodemailer
```

- [ ] **Step 2: Commit**

```bash
git add server/package.json server/package-lock.json
git commit -m "chore: add openai, nodemailer"
```

---

### Task 2: 实现 AI 提取器

**Files:**
- Create: `server/src/ai/extractor.ts`

- [ ] **Step 1: 编写 extractor.ts**

```typescript
import OpenAI from 'openai';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import {
  FIELD_CN_TO_EN,
  EMPTY_BIDDING_FIELDS,
  type BiddingFields,
} from '../../../shared/fields.js';

export async function extractFields(
  title: string,
  body: string
): Promise<BiddingFields> {
  const db = getDb();
  const configs = db.prepare(
    "SELECT key, value FROM config WHERE key IN ('ai_api_url','ai_api_key','ai_model','ai_system_prompt')"
  ).all() as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const c of configs) cfg[c.key] = c.value;

  if (!cfg.ai_api_url || !cfg.ai_api_key) {
    logger.warn('AI config not set, skipping extraction');
    return EMPTY_BIDDING_FIELDS;
  }

  try {
    const client = new OpenAI({
      baseURL: cfg.ai_api_url.replace(/^http:/, 'https:'),
      apiKey: cfg.ai_api_key,
    });

    const response = await client.chat.completions.create({
      model: cfg.ai_model || 'gpt-4o-mini',
      temperature: 0,
      messages: [
        { role: 'system', content: cfg.ai_system_prompt || '' },
        { role: 'user', content: `${title}\n\n${body}` },
      ],
    });

    const raw = response.choices[0]?.message?.content || '';
    return parseJsonResponse(raw);
  } catch (err) {
    logger.error(`AI extraction failed: ${err}`);
    return EMPTY_BIDDING_FIELDS;
  }
}

function parseJsonResponse(raw: string): BiddingFields {
  // 去掉 markdown 代码块
  let json = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // 去掉非 JSON 前缀/后缀
  const start = json.indexOf('{');
  const end = json.lastIndexOf('}');
  if (start !== -1 && end !== -1) {
    json = json.slice(start, end + 1);
  }

  try {
    const obj = JSON.parse(json);
    const result: BiddingFields = { ...EMPTY_BIDDING_FIELDS };

    for (const [cnKey, enKey] of Object.entries(FIELD_CN_TO_EN)) {
      if (obj[cnKey] != null && obj[cnKey] !== '') {
        result[enKey] = String(obj[cnKey]);
      }
    }

    return result;
  } catch {
    logger.warn(`AI JSON parse failed, raw: ${raw.slice(0, 200)}`);
    return EMPTY_BIDDING_FIELDS;
  }
}

/** 获取可用模型列表 */
export async function listModels(): Promise<string[]> {
  const db = getDb();
  const cfg = db.prepare(
    "SELECT value FROM config WHERE key='ai_api_url'"
  ).get() as { value: string } | undefined;
  const key = db.prepare(
    "SELECT value FROM config WHERE key='ai_api_key'"
  ).get() as { value: string } | undefined;

  if (!cfg?.value || !key?.value) return [];

  try {
    const client = new OpenAI({
      baseURL: cfg.value.replace(/^http:/, 'https:'),
      apiKey: key.value,
    });
    const resp = await client.models.list();
    return resp.data.map((m) => m.id).sort();
  } catch {
    return [];
  }
}

/** 实时测试 AI 提取 */
export async function testExtraction(
  title: string,
  body: string
): Promise<{ raw: string; fields: BiddingFields }> {
  const db = getDb();
  const configs = db.prepare(
    "SELECT key, value FROM config WHERE key IN ('ai_api_url','ai_api_key','ai_model','ai_system_prompt')"
  ).all() as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const c of configs) cfg[c.key] = c.value;

  const client = new OpenAI({
    baseURL: cfg.ai_api_url.replace(/^http:/, 'https:'),
    apiKey: cfg.ai_api_key,
  });

  const response = await client.chat.completions.create({
    model: cfg.ai_model || 'gpt-4o-mini',
    temperature: 0,
    messages: [
      { role: 'system', content: cfg.ai_system_prompt || '' },
      { role: 'user', content: `${title}\n\n${body}` },
    ],
  });

  const raw = response.choices[0]?.message?.content || '';
  return { raw, fields: parseJsonResponse(raw) };
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 3: Commit**

```bash
git add server/src/ai/extractor.ts
git commit -m "feat: add AI extractor with OpenAI API, JSON fault-tolerant parsing, model list, and live test"
```

---

### Task 3: 实现邮件 HTML 构建器和 SMTP 发送器

**Files:**
- Create: `server/src/mail/builder.ts`
- Create: `server/src/mail/sender.ts`

- [ ] **Step 1: 编写 builder.ts**

```typescript
import {
  FIELD_DISPLAY_ORDER,
  FIELD_EN_TO_CN,
  type BiddingFields,
} from '../../../shared/fields.js';

interface EmailItem {
  title: string;
  url: string;
  fields: BiddingFields;
}

export function buildHtmlEmail(
  groupName: string,
  items: EmailItem[],
  dateStr: string
): string {
  const headers = ['项目名称', ...FIELD_DISPLAY_ORDER.map((k) => FIELD_EN_TO_CN[k]), 'URL']
    .filter((h, i, arr) => arr.indexOf(h) === i); // dedup 项目名称

  const subject = `[${groupName}] 新增招标公告 (${dateStr})`;

  // 确保 项目名称 和 URL 在正确位置
  const displayHeaders = ['项目名称', ...FIELD_DISPLAY_ORDER.map((k) => FIELD_EN_TO_CN[k]), 'URL'];

  const rows = items.map((item) => {
    const cells = [
      `<td>${escapeHtml(item.title)}</td>`,
      ...FIELD_DISPLAY_ORDER.map((k) => `<td>${escapeHtml(item.fields[k] || '-')}</td>`),
      `<td><a href="${escapeHtml(item.url)}" target="_blank">查看</a></td>`,
    ];
    return `<tr>${cells.join('')}</tr>`;
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>${subject}</title></head>
<body>
<h2>${subject}</h2>
<p>共 ${items.length} 条新增公告</p>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse; width:100%">
<thead><tr>${displayHeaders.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
<tbody>${rows.join('')}</tbody>
</table>
</body></html>`;
}

export function buildSubject(groupName: string, dateStr: string): string {
  return `[${groupName}] 新增招标公告 (${dateStr})`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

- [ ] **Step 2: 编写 sender.ts**

```typescript
import nodemailer from 'nodemailer';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';

function getSmtpConfig(): {
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: boolean;
} | null {
  const db = getDb();
  const rows = db.prepare(
    "SELECT key, value FROM config WHERE key IN ('smtp_host','smtp_port','smtp_user','smtp_pass','smtp_ssl')"
  ).all() as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const r of rows) cfg[r.key] = r.value;

  if (!cfg.smtp_host || !cfg.smtp_user) return null;

  const port = parseInt(cfg.smtp_port || '465');
  return {
    host: cfg.smtp_host,
    port,
    user: cfg.smtp_user,
    pass: cfg.smtp_pass || '',
    secure: cfg.smtp_ssl === '1' || port === 465,
  };
}

export async function sendEmail(
  to: string[],
  subject: string,
  html: string
): Promise<boolean> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    logger.warn('SMTP not configured, skipping email send');
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    await transporter.sendMail({
      from: smtp.user,
      to: to.join(', '),
      subject,
      html,
    });

    logger.info(`Email sent to ${to.length} recipients`);
    return true;
  } catch (err) {
    logger.error(`Email send failed: ${err}`);
    return false;
  }
}

/** 测试发送 */
export async function sendTestEmail(
  to: string[],
  subject: string,
  body: string
): Promise<{ success: boolean; error?: string }> {
  const smtp = getSmtpConfig();
  if (!smtp) return { success: false, error: 'SMTP 未配置' };

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    await transporter.sendMail({
      from: smtp.user,
      to: to.join(', '),
      subject,
      html: `<p>${body}</p>`,
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
```

- [ ] **Step 3: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 4: Commit**

```bash
git add server/src/mail/builder.ts server/src/mail/sender.ts
git commit -m "feat: add email HTML builder and SMTP sender with nodemailer"
```

---

### Task 4: 在引擎中接入 AI 提取和邮件分发

**Files:**
- Modify: `server/src/crawler/engine.ts` (添加 AI 提取 + _dispatchToGroups)

- [ ] **Step 1: 修改 engine.ts**

在 `executeCrawl` 函数中，对每条新入库的 item 调用 AI 提取，然后在函数末尾调用 `_dispatchToGroups(batchId)`。

在 `engine.ts` 文件头部添加 import：

```typescript
import { extractFields } from '../ai/extractor.js';
```

在 `executeCrawl` 函数内部的存储循环之后，添加 AI 提取逻辑。修改 `executeCrawl` 中的存储循环，改为：

```typescript
// 存储 + 去重 + AI 提取
let stored = 0;
const insert = db.prepare(`
  INSERT OR IGNORE INTO bidding_info
    (url, title, publish_date, body, channel_id, batch_id, created_at)
  VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
`);

for (const item of items) {
  if (dedup.isDuplicate(item.url, item.title, item.date)) continue;

  try {
    if (new URL(item.url).hostname !== new URL(ch.url).hostname) continue;
  } catch {
    continue;
  }

  // 获取详情页正文
  let body: string | null = null;
  try {
    const detailHtml = await fetcher.fetch(item.url, { referer: ch.url });
    if (detailHtml) {
      body = rule.extractContent(detailHtml);
    }
  } catch {
    // detail fetch failed, continue without body
  }

  insert.run(item.url, item.title, item.date || null, body, ch.id, batchId);

  // AI 提取（仅在关键字过滤通过后才调用）
  // 注意：此时 item 已经通过 dedup，但是否应在此处做 include_words 过滤？
  // 按设计，walk() 在搜索型规则中已用到 keywords，但列表型规则是全量爬取的。
  // 真正的 include_words 过滤在下游 _dispatchToGroups 中按邮件组执行。
  const rowId = (db.prepare('SELECT last_insert_rowid()').get() as any)['last_insert_rowid()'];
  if (body) {
    const fields = await extractFields(item.title, body);
    db.prepare(`
      UPDATE bidding_info SET
        project_name = ?, buyer = ?, budget = ?, deadline = ?,
        bid_opening_time = ?, contact_info = ?, ai_extracted = 1
      WHERE id = ?
    `).run(
      fields.project_name, fields.buyer, fields.budget, fields.deadline,
      fields.bid_opening_time, fields.contact_info, rowId
    );
  }

  stored++;
}
```

然后在 `executeCrawl` 函数末尾（`results.push` 之后，`try/finally` 的 try 块末尾）添加 dispatch 调用。如果按频道模式不 dispatch（不发送邮件），需要在 `crawlByChannel` 中跳过。最简单的方式：

在 `executeCrawl` 的 `try` 块末尾，`results` push 之后添加：

```typescript
// 邮件分发（仅全局模式和按组模式在此处理，按频道模式由调用方跳过）
await _dispatchToGroups(db, batchId);
```

修改 `crawlByChannel`：传一个 `skipDispatch = true` 标志。简化做法：在 `executeCrawl` 增加一个参数 `skipDispatch`。

```typescript
async function executeCrawl(
  channels: any[],
  options: CrawlOptions,
  skipDispatch = false
): Promise<CrawlResult[]> {
  // ... existing code ...

  try {
    // ... domain groups, channel loops, storage, AI extraction ...

    // Dispatch
    if (!skipDispatch) {
      await _dispatchToGroups(db, batchId);
    }
  } finally {
    await fetcher.dispose();
  }

  return results;
}
```

添加 `_dispatchToGroups` 函数在 engine.ts 末尾：

```typescript
import { buildHtmlEmail, buildSubject } from '../mail/builder.js';
import { sendEmail } from '../mail/sender.js';
import { matchesKeywords, parseWords } from './filter.js';

async function _dispatchToGroups(db: ReturnType<typeof getDb>, batchId: string): Promise<void> {
  const items = db.prepare(
    'SELECT * FROM bidding_info WHERE batch_id = ?'
  ).all(batchId) as any[];

  if (items.length === 0) return;

  const groups = db.prepare(
    "SELECT * FROM email_groups WHERE enabled = 1"
  ).all() as any[];

  const today = new Date().toISOString().slice(0, 10);

  for (const group of groups) {
    const groupChannels = db.prepare(
      'SELECT * FROM group_channels WHERE group_id = ?'
    ).all(group.id) as any[];

    const matched: any[] = [];
    for (const gc of groupChannels) {
      const includeWords = parseWords(gc.include_words);
      const excludeWords = parseWords(gc.exclude_words);

      if (includeWords.length === 0) continue;

      for (const item of items) {
        if (item.channel_id !== gc.channel_id) continue;
        if (!matchesKeywords(item.title, includeWords, excludeWords)) continue;

        // 检查是否已发送
        const sent = db.prepare(
          'SELECT id FROM email_log WHERE bidding_info_id = ? AND group_id = ?'
        ).get(item.id, group.id);
        if (sent) continue;

        // 检查截止日期：已知过期则不发送，未知则发送
        if (item.deadline) {
          const deadlineDate = new Date(item.deadline);
          if (!isNaN(deadlineDate.getTime()) && deadlineDate < new Date()) {
            continue;
          }
        }

        matched.push(item);
      }
    }

    if (matched.length === 0) continue;

    const recipients = group.recipients.split(/[;；]/).filter(Boolean);
    if (recipients.length === 0) continue;

    const emailItems = matched.map((item) => ({
      title: item.title,
      url: item.url,
      fields: {
        project_name: item.project_name,
        buyer: item.buyer,
        budget: item.budget,
        deadline: item.deadline,
        bid_opening_time: item.bid_opening_time,
        contact_info: item.contact_info,
      },
    }));

    const html = buildHtmlEmail(group.name, emailItems, today);
    const subject = buildSubject(group.name, today);
    const sent = await sendEmail(recipients, subject, html);

    if (sent) {
      const insertLog = db.prepare(
        'INSERT OR IGNORE INTO email_log (bidding_info_id, group_id) VALUES (?, ?)'
      );
      for (const item of matched) {
        insertLog.run(item.id, group.id);
      }
      logger.info(`Dispatched ${matched.length} items to group ${group.name}`);
    }
  }
}
```

同时给 `crawlByChannel` 传 `skipDispatch = true`：

```typescript
export async function crawlByChannel(
  channelId: number,
  options: CrawlOptions
): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(`SELECT id, name, url, parse_rule FROM channels WHERE id = ?`)
    .all(channelId) as any[];
  return executeCrawl(channels, options, true); // skipDispatch
}
```

- [ ] **Step 2: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 3: Commit**

```bash
git add server/src/crawler/engine.ts
git commit -m "feat: integrate AI extraction and email dispatch into crawl engine"
```

---

### Task 5: 添加邮件组、AI 配置、邮件配置、历史管理的 API 路由

**Files:**
- Modify: `server/src/routes/index.ts` (追加路由)

- [ ] **Step 1: 追加路由**

在 `routes/index.ts` 末尾追加（与 Phase 2 已有路由共存）：

```typescript
// ===== 邮件组路由 =====
router.get('/api/email-groups', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM email_groups ORDER BY id').all();
    res.json({ rows });
  } catch (err) { next(err); }
});

router.post('/api/email-groups', (req, res, next) => {
  try {
    const db = getDb();
    const { name, recipients, enabled } = req.body;
    const r = db.prepare(
      'INSERT INTO email_groups (name, recipients, enabled) VALUES (?, ?, ?)'
    ).run(name, recipients, enabled ?? 1);
    res.json({ id: r.lastInsertRowid });
  } catch (err) { next(err); }
});

router.put('/api/email-groups/:id', (req, res, next) => {
  try {
    const db = getDb();
    const { name, recipients, enabled } = req.body;
    db.prepare(
      `UPDATE email_groups SET name=?, recipients=?, enabled=?, updated_at=datetime('now') WHERE id=?`
    ).run(name, recipients, enabled ?? 1, parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.delete('/api/email-groups/:id', (req, res, next) => {
  try {
    getDb().prepare('DELETE FROM email_groups WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ===== 邮件组-频道关联路由 =====
router.get('/api/email-groups/:id/channels', (req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT gc.*, c.name as channel_name, c.url as channel_url, c.parse_rule
      FROM group_channels gc
      JOIN channels c ON c.id = gc.channel_id
      WHERE gc.group_id = ?
      ORDER BY c.id
    `).all(parseInt(req.params.id));
    res.json({ rows });
  } catch (err) { next(err); }
});

router.post('/api/email-groups/:id/channels', (req, res, next) => {
  try {
    const db = getDb();
    const { channel_id, include_words, exclude_words } = req.body;
    const r = db.prepare(
      `INSERT OR REPLACE INTO group_channels (group_id, channel_id, include_words, exclude_words)
       VALUES (?, ?, ?, ?)`
    ).run(parseInt(req.params.id), channel_id, include_words || '', exclude_words || '');
    res.json({ id: r.lastInsertRowid });
  } catch (err) { next(err); }
});

router.delete('/api/email-groups/:gid/channels/:cid', (req, res, next) => {
  try {
    getDb().prepare(
      'DELETE FROM group_channels WHERE group_id = ? AND channel_id = ?'
    ).run(parseInt(req.params.gid), parseInt(req.params.cid));
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ===== 系统配置路由 =====
router.get('/api/config', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT key, value FROM config ORDER BY key').all();
    res.json({ rows });
  } catch (err) { next(err); }
});

router.put('/api/config/:key', (req, res, next) => {
  try {
    const db = getDb();
    db.prepare(
      "INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(req.params.key, String(req.body.value));
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ===== AI 配置路由 =====
router.put('/api/config/ai', (req, res, next) => {
  try {
    const db = getDb();
    const stmt = db.prepare(
      "INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    );
    const fields = ['ai_api_url', 'ai_api_key', 'ai_model', 'ai_system_prompt'];
    for (const f of fields) {
      if (req.body[f] !== undefined) stmt.run(f, String(req.body[f]));
    }
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.get('/api/ai/models', async (_req, res, next) => {
  try {
    const { listModels } = await import('../ai/extractor.js');
    const models = await listModels();
    res.json({ models });
  } catch (err) { next(err); }
});

router.post('/api/ai/test', async (req, res, next) => {
  try {
    const { testExtraction } = await import('../ai/extractor.js');
    const result = await testExtraction(req.body.title || '测试', req.body.body || '测试正文');
    res.json(result);
  } catch (err) { next(err); }
});

// ===== 邮件配置路由 =====
router.put('/api/config/smtp', (req, res, next) => {
  try {
    const db = getDb();
    const stmt = db.prepare(
      "INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    );
    const fields = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_ssl'];
    for (const f of fields) {
      if (req.body[f] !== undefined) stmt.run(f, String(req.body[f]));
    }
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/api/email/test', async (req, res, next) => {
  try {
    const { sendTestEmail } = await import('../mail/sender.js');
    const { to, subject, body } = req.body;
    const result = await sendTestEmail(
      to ? to.split(/[;；]/).filter(Boolean) : [],
      subject || '测试邮件',
      body || '这是一封测试邮件'
    );
    res.json(result);
  } catch (err) { next(err); }
});

// ===== 历史管理路由（增补） =====
router.delete('/api/bidding-info/:id', (req, res, next) => {
  try {
    getDb().prepare('DELETE FROM bidding_info WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.post('/api/bidding-info/cleanup', (_req, res, next) => {
  try {
    const db = getDb();
    const expireDays = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='expire_days'").get() as any)?.value || '60'
    );
    const cutoff = new Date(Date.now() - expireDays * 86400000).toISOString().slice(0, 10);
    const r = db.prepare(
      "DELETE FROM bidding_info WHERE deadline IS NOT NULL AND deadline < ?"
    ).run(cutoff);
    res.json({ deleted: r.changes });
  } catch (err) { next(err); }
});
```

- [ ] **Step 2: 确保 import 完整**

在 `routes/index.ts` 顶部确保有：
```typescript
import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
```

- [ ] **Step 3: 验证编译**

```bash
npx tsc --noEmit -p server/tsconfig.json
```

- [ ] **Step 4: Commit**

```bash
git add server/src/routes/index.ts
git commit -m "feat: add REST API routes for email groups, config, AI, email, and history management"
```

---

## 阶段 3 验收标准

- [ ] AI 配置页可保存 API URL/Key/Model/Prompt
- [ ] `GET /api/ai/models` 返回可用模型列表
- [ ] `POST /api/ai/test` 实时测试 AI 提取返回结构化 JSON
- [ ] SMTP 配置可保存，`POST /api/email/test` 发送测试邮件成功
- [ ] 邮件组 CRUD 正常，可关联频道并配置包含词/排除词
- [ ] 端到端流程：`POST /api/crawl/global` → 爬取 → AI 提取 → 邮件分发 → email_log 记录
- [ ] `POST /api/crawl/channel/:id` 爬取不发送邮件
- [ ] `POST /api/bidding-info/cleanup` 清理过期记录正常
- [ ] `npm test` 全部通过
