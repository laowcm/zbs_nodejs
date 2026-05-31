import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { logger, addSseClient, removeSseClient } from '../logger.js';
import { crawlGlobal, crawlByGroup, crawlByChannel } from '../crawler/engine.js';

const router = Router();

router.get('/api/health', (_req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    )
    .get() as { cnt: number };
  res.json({
    status: 'ok',
    db: 'connected',
    tables: row.cnt,
    timestamp: new Date().toISOString(),
  });
});

/** 触发全局爬取 */
router.post('/api/crawl/global', async (_req, res, next) => {
  try {
    const db = getDb();
    const maxPages = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value ||
        '10',
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)
        ?.value || '5',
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
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value ||
        '10',
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)
        ?.value || '5',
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
      (db.prepare("SELECT value FROM config WHERE key='max_pages'").get() as any)?.value ||
        '10',
    );
    const searchDelay = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='search_interval_sec'").get() as any)
        ?.value || '5',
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
    const p = parseInt(page as string);
    const ps = parseInt(pageSize as string);
    const offset = (p - 1) * ps;

    let where = '1=1';
    const params: (string | number)[] = [];
    if (dateFrom) {
      where += ' AND created_at >= ?';
      params.push(String(dateFrom));
    }
    if (dateTo) {
      where += ' AND created_at <= ?';
      params.push(String(dateTo));
    }
    if (channelId) {
      where += ' AND channel_id = ?';
      params.push(parseInt(channelId as string));
    }

    const total = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM bidding_info WHERE ${where}`)
        .get(...params) as { cnt: number }
    ).cnt;
    const rows = db
      .prepare(
        `SELECT * FROM bidding_info WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, ps, offset);

    res.json({ total, page: p, pageSize: ps, rows });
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

/** 新增频道 */
router.post('/api/channels', (req, res, next) => {
  try {
    const db = getDb();
    const { name, url, parse_rule, enabled } = req.body;
    const result = db
      .prepare('INSERT INTO channels (name, url, parse_rule, enabled) VALUES (?, ?, ?, ?)')
      .run(name, url, parse_rule, enabled ?? 1);
    res.json({ id: result.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

/** 更新频道 */
router.put('/api/channels/:id', (req, res, next) => {
  try {
    const db = getDb();
    const { name, url, parse_rule, enabled } = req.body;
    db.prepare(
      `UPDATE channels SET name=?, url=?, parse_rule=?, enabled=?, updated_at=datetime('now') WHERE id=?`,
    ).run(name, url, parse_rule, enabled ?? 1, parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

/** 删除频道 */
router.delete('/api/channels/:id', (req, res, next) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM channels WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ===== 邮件组路由 =====

router.get('/api/email-groups', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM email_groups ORDER BY id').all();
    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

router.post('/api/email-groups', (req, res, next) => {
  try {
    const db = getDb();
    const { name, recipients, enabled } = req.body;
    const r = db
      .prepare('INSERT INTO email_groups (name, recipients, enabled) VALUES (?, ?, ?)')
      .run(name, recipients, enabled ?? 1);
    res.json({ id: r.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

router.put('/api/email-groups/:id', (req, res, next) => {
  try {
    const db = getDb();
    const { name, recipients, enabled } = req.body;
    db.prepare(
      `UPDATE email_groups SET name=?, recipients=?, enabled=?, updated_at=datetime('now') WHERE id=?`,
    ).run(name, recipients, enabled ?? 1, parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/api/email-groups/:id', (req, res, next) => {
  try {
    getDb()
      .prepare('DELETE FROM email_groups WHERE id = ?')
      .run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ===== 邮件组-频道关联路由 =====

router.get('/api/email-groups/:id/channels', (req, res, next) => {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT gc.*, c.name as channel_name, c.url as channel_url, c.parse_rule
         FROM group_channels gc
         JOIN channels c ON c.id = gc.channel_id
         WHERE gc.group_id = ?
         ORDER BY c.id`,
      )
      .all(parseInt(req.params.id));
    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

router.post('/api/email-groups/:id/channels', (req, res, next) => {
  try {
    const db = getDb();
    const { channel_id, include_words, exclude_words } = req.body;
    const r = db
      .prepare(
        `INSERT OR REPLACE INTO group_channels (group_id, channel_id, include_words, exclude_words)
         VALUES (?, ?, ?, ?)`,
      )
      .run(parseInt(req.params.id), channel_id, include_words || '', exclude_words || '');
    res.json({ id: r.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

router.delete('/api/email-groups/:gid/channels/:cid', (req, res, next) => {
  try {
    getDb()
      .prepare('DELETE FROM group_channels WHERE group_id = ? AND channel_id = ?')
      .run(parseInt(req.params.gid), parseInt(req.params.cid));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ===== 系统配置路由 =====

router.get('/api/config', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT key, value FROM config ORDER BY key').all();
    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

router.put('/api/config/:key', (req, res, next) => {
  try {
    const db = getDb();
    db.prepare(
      'INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run(req.params.key, String(req.body.value));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ===== AI 配置路由 =====

router.put('/api/config/ai', (req, res, next) => {
  try {
    const db = getDb();
    const stmt = db.prepare(
      'INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    const fields = ['ai_api_url', 'ai_api_key', 'ai_model', 'ai_system_prompt'];
    for (const f of fields) {
      if (req.body[f] !== undefined) stmt.run(f, String(req.body[f]));
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/api/ai/models', async (_req, res, next) => {
  try {
    const { listModels } = await import('../ai/extractor.js');
    const models = await listModels();
    res.json({ models });
  } catch (err) {
    next(err);
  }
});

router.post('/api/ai/test', async (req, res, next) => {
  try {
    const { testExtraction } = await import('../ai/extractor.js');
    const result = await testExtraction(
      req.body.title || '测试',
      req.body.body || '测试正文',
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ===== 邮件配置路由 =====

router.put('/api/config/smtp', (req, res, next) => {
  try {
    const db = getDb();
    const stmt = db.prepare(
      'INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    const fields = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_ssl'];
    for (const f of fields) {
      if (req.body[f] !== undefined) stmt.run(f, String(req.body[f]));
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/api/email/test', async (req, res, next) => {
  try {
    const { sendTestEmail } = await import('../mail/sender.js');
    const { to, subject, body } = req.body;
    const result = await sendTestEmail(
      to ? to.split(/[;；]/).filter(Boolean) : [],
      subject || '测试邮件',
      body || '这是一封测试邮件',
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ===== 历史管理路由 =====

router.delete('/api/bidding-info/:id', (req, res, next) => {
  try {
    getDb()
      .prepare('DELETE FROM bidding_info WHERE id = ?')
      .run(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post('/api/bidding-info/cleanup', (_req, res, next) => {
  try {
    const db = getDb();
    const expireDays = parseInt(
      (db.prepare("SELECT value FROM config WHERE key='expire_days'").get() as { value: string })
        ?.value || '60',
    );
    const cutoff = new Date(Date.now() - expireDays * 86400000)
      .toISOString()
      .slice(0, 10);
    const r = db
      .prepare('DELETE FROM bidding_info WHERE deadline IS NOT NULL AND deadline < ?')
      .run(cutoff);
    res.json({ deleted: r.changes });
  } catch (err) {
    next(err);
  }
});

// ===== SSE 日志流 =====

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

export default router;
