import type Database from 'better-sqlite3';

export interface DedupChecker {
  isDuplicate(url: string, title: string, publishDate: string): boolean;
}

export function createDedupChecker(db: Database.Database): DedupChecker {
  const urlStmt = db.prepare('SELECT id FROM bidding_info WHERE url = ?');
  const titleDateStmt = db.prepare('SELECT id FROM bidding_info WHERE title = ? AND publish_date = ?');

  return {
    isDuplicate(url: string, title: string, publishDate: string): boolean {
      if (urlStmt.get(url)) return true;
      if (titleDateStmt.get(title, publishDate)) return true;
      return false;
    },
  };
}
