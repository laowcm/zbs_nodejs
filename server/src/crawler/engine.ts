import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import { createFetcher } from './fetcher.js';
import { parseWords, matchesKeywords } from './filter.js';
import { createDedupChecker } from './dedup.js';
import { detectRule, RULE_REGISTRY, type ListItem } from './rules/types.js';
import { extractFields } from '../ai/extractor.js';
import { buildHtmlEmail, buildSubject } from '../mail/builder.js';
import { sendEmail } from '../mail/sender.js';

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

export async function crawlGlobal(options: CrawlOptions): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(
      `SELECT DISTINCT c.id, c.name, c.url, c.parse_rule
       FROM channels c
       JOIN group_channels gc ON gc.channel_id = c.id
       JOIN email_groups eg ON eg.id = gc.group_id
       WHERE c.enabled = 1 AND eg.enabled = 1`,
    )
    .all() as {
    id: number;
    name: string;
    url: string;
    parse_rule: string;
  }[];

  return executeCrawl(channels, options);
}

export async function crawlByGroup(
  groupId: number,
  options: CrawlOptions,
): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(
      `SELECT DISTINCT c.id, c.name, c.url, c.parse_rule
       FROM channels c
       JOIN group_channels gc ON gc.channel_id = c.id
       WHERE gc.group_id = ? AND c.enabled = 1`,
    )
    .all(groupId) as {
    id: number;
    name: string;
    url: string;
    parse_rule: string;
  }[];

  return executeCrawl(channels, options);
}

export async function crawlByChannel(
  channelId: number,
  options: CrawlOptions,
): Promise<CrawlResult[]> {
  const db = getDb();
  const channels = db
    .prepare(`SELECT id, name, url, parse_rule FROM channels WHERE id = ?`)
    .all(channelId) as {
    id: number;
    name: string;
    url: string;
    parse_rule: string;
  }[];

  return executeCrawl(channels, options, true);
}

async function executeCrawl(
  channels: { id: number; name: string; url: string; parse_rule: string }[],
  options: CrawlOptions,
  skipDispatch = false,
): Promise<CrawlResult[]> {
  const results: CrawlResult[] = [];
  const fetcher = await createFetcher();
  const db = getDb();
  const dedup = createDedupChecker(db);
  const batchId = uuidv4();

  try {
    const domainGroups = new Map<string, typeof channels>();
    for (const ch of channels) {
      try {
        const domain = new URL(ch.url).hostname;
        if (!domainGroups.has(domain)) domainGroups.set(domain, []);
        domainGroups.get(domain)!.push(ch);
      } catch {
        logger.warn(`Invalid URL for channel ${ch.id}: ${ch.url}`);
      }
    }

    for (const [domain, groupChannels] of domainGroups) {
      logger.info(`Processing domain: ${domain} (${groupChannels.length} channels)`);

      for (const ch of groupChannels) {
        const rule =
          RULE_REGISTRY[ch.parse_rule as keyof typeof RULE_REGISTRY] ?? detectRule(ch.url);
        if (!rule) {
          logger.warn(
            `No rule for channel ${ch.id} (${ch.name}, parse_rule=${ch.parse_rule}, url=${ch.url})`,
          );
          continue;
        }

        const keywords = getChannelKeywords(db, ch.id);

        const items: ListItem[] = [];
        for await (const item of rule.walk(ch.url, keywords, options, fetcher)) {
          items.push(item);
        }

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

          const rowId = (
            db.prepare('SELECT last_insert_rowid()').get() as { 'last_insert_rowid()': number }
          )['last_insert_rowid()'];

          if (body) {
            const fields = await extractFields(item.title, body);
            db.prepare(`
              UPDATE bidding_info SET
                project_name = ?, buyer = ?, budget = ?, deadline = ?,
                bid_opening_time = ?, contact_info = ?, ai_extracted = 1
              WHERE id = ?
            `).run(
              fields.project_name,
              fields.buyer,
              fields.budget,
              fields.deadline,
              fields.bid_opening_time,
              fields.contact_info,
              rowId,
            );
          }

          stored++;
        }

        logger.info(
          `Channel ${ch.id} (${ch.name}): ${items.length} fetched, ${stored} new`,
        );
        results.push({
          channelId: ch.id,
          channelName: ch.name,
          items: stored,
          batchId,
        });
      }
    }

    if (!skipDispatch) {
      await dispatchToGroups(db, batchId);
    }
  } finally {
    await fetcher.dispose();
  }

  return results;
}

function getChannelKeywords(
  db: ReturnType<typeof getDb>,
  channelId: number,
): string[] {
  const rows = db
    .prepare(
      `SELECT include_words FROM group_channels
       WHERE channel_id = ? AND include_words != ''`,
    )
    .all(channelId) as { include_words: string }[];

  const keywordSet = new Set<string>();
  for (const row of rows) {
    for (const w of parseWords(row.include_words)) {
      if (w) keywordSet.add(w);
    }
  }
  return [...keywordSet];
}

async function dispatchToGroups(db: ReturnType<typeof getDb>, batchId: string): Promise<void> {
  const items = db
    .prepare('SELECT * FROM bidding_info WHERE batch_id = ?')
    .all(batchId) as Record<string, unknown>[];

  if (items.length === 0) return;

  const groups = db
    .prepare("SELECT * FROM email_groups WHERE enabled = 1")
    .all() as Record<string, unknown>[];

  const today = new Date().toISOString().slice(0, 10);

  for (const group of groups) {
    const groupChannels = db
      .prepare('SELECT * FROM group_channels WHERE group_id = ?')
      .all(group.id) as Record<string, unknown>[];

    const matched: Record<string, unknown>[] = [];
    for (const gc of groupChannels) {
      const includeWords = parseWords(String(gc.include_words || ''));
      const excludeWords = parseWords(String(gc.exclude_words || ''));

      if (includeWords.length === 0) continue;

      for (const item of items) {
        if (item.channel_id !== gc.channel_id) continue;
        if (
          !matchesKeywords(String(item.title || ''), includeWords, excludeWords)
        )
          continue;

        const sent = db
          .prepare('SELECT id FROM email_log WHERE bidding_info_id = ? AND group_id = ?')
          .get(item.id, group.id);
        if (sent) continue;

        if (item.deadline) {
          const deadlineDate = new Date(String(item.deadline));
          if (!isNaN(deadlineDate.getTime()) && deadlineDate < new Date()) {
            continue;
          }
        }

        matched.push(item);
      }
    }

    if (matched.length === 0) continue;

    const recipients = String(group.recipients || '')
      .split(/[;；]/)
      .filter(Boolean);
    if (recipients.length === 0) continue;

    const emailItems = matched.map((item) => ({
      title: String(item.title || ''),
      url: String(item.url || ''),
      fields: {
        project_name: (item.project_name as string) || null,
        buyer: (item.buyer as string) || null,
        budget: (item.budget as string) || null,
        deadline: (item.deadline as string) || null,
        bid_opening_time: (item.bid_opening_time as string) || null,
        contact_info: (item.contact_info as string) || null,
      },
    }));

    const html = buildHtmlEmail(String(group.name || ''), emailItems, today);
    const subject = buildSubject(String(group.name || ''), today);
    const sent = await sendEmail(recipients, subject, html);

    if (sent) {
      const insertLog = db.prepare(
        'INSERT OR IGNORE INTO email_log (bidding_info_id, group_id) VALUES (?, ?)',
      );
      for (const item of matched) {
        insertLog.run(item.id, group.id);
      }
      logger.info(`Dispatched ${matched.length} items to group ${group.name}`);
    }
  }
}
