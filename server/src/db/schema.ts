import { getDb } from './connection.js';
import { logger } from '../logger.js';
import { DEFAULT_AI_PROMPT, CONFIG_KEYS } from '../../../shared/fields.js';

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
    [CONFIG_KEYS.AI_API_URL, 'https://api.openai.com/v1'],
    [CONFIG_KEYS.AI_API_KEY, ''],
    [CONFIG_KEYS.AI_MODEL, 'gpt-4o-mini'],
    [CONFIG_KEYS.AI_SYSTEM_PROMPT, DEFAULT_AI_PROMPT],
    [CONFIG_KEYS.SMTP_HOST, ''],
    [CONFIG_KEYS.SMTP_PORT, '465'],
    [CONFIG_KEYS.SMTP_USER, ''],
    [CONFIG_KEYS.SMTP_PASS, ''],
    [CONFIG_KEYS.SMTP_SSL, '1'],
    [CONFIG_KEYS.CRAWL_INTERVAL_MIN, '1'],
    [CONFIG_KEYS.CRAWL_INTERVAL_MAX, '3'],
    [CONFIG_KEYS.SEARCH_INTERVAL_SEC, '5'],
    [CONFIG_KEYS.MAX_PAGES, '10'],
    [CONFIG_KEYS.EXPIRE_DAYS, '60'],
    [CONFIG_KEYS.SCHEDULE_TIME, '08:00'],
    [CONFIG_KEYS.SKIP_WEEKEND, '0'],
  ];

  const insert = db.prepare(
    'INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)'
  );
  for (const [key, value] of defaults) {
    insert.run(key, value);
  }
}
