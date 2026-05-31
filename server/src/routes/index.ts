import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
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

export default router;
