import { getDb } from './connection.js';

export function getConfigValue(key: string, defaultValue = ''): string {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM config WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? defaultValue;
}

export function getConfigInt(key: string, defaultValue = 0): number {
  return parseInt(getConfigValue(key, String(defaultValue)), 10);
}

export function getCrawlConfig() {
  return {
    maxPages: getConfigInt('max_pages', 10),
    searchIntervalSec: getConfigInt('search_interval_sec', 5),
  };
}
