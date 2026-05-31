import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import { createFetcher } from './fetcher.js';
import { parseWords } from './filter.js';
import { createDedupChecker } from './dedup.js';
import { detectRule, type ListItem, type CrawlRule, type Fetcher } from './rules/types.js';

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
        const rule = detectRule(ch.url);
        if (!rule) {
          logger.warn(`No rule for channel ${ch.id} (${ch.url})`);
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
            (url, title, publish_date, channel_id, batch_id, created_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
        `);

        for (const item of items) {
          if (dedup.isDuplicate(item.url, item.title, item.date)) continue;

          try {
            if (new URL(item.url).hostname !== new URL(ch.url).hostname) continue;
          } catch {
            continue;
          }

          insert.run(item.url, item.title, item.date || null, ch.id, batchId);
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
