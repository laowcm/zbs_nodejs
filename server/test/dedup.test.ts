import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { getDb, closeDb } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';
import { createDedupChecker } from '../src/crawler/dedup.js';

describe('dedup', () => {
  before(() => {
    closeDb();
    initSchema();
  });

  after(() => {
    closeDb();
  });

  it('should detect URL duplicate', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    const uniqueUrl = 'http://dedup-test-1.com/' + Date.now();
    assert.strictEqual(checker.isDuplicate(uniqueUrl, 'title-dedup-1', '2026-01-01'), false);

    db.prepare('INSERT INTO channels (name, url, parse_rule) VALUES (?, ?, ?)').run(
      'dedup-test',
      'http://x.com',
      'citic',
    );
    const result = db.prepare(
      'INSERT INTO bidding_info (url, title, channel_id, publish_date) VALUES (?, ?, ?, ?)',
    ).run(uniqueUrl, 'title-dedup-1', 1, '2026-01-01');

    const insertedId = result.lastInsertRowid;
    assert.strictEqual(checker.isDuplicate(uniqueUrl, 'other', '2026-06-01'), true);

    // cleanup
    db.prepare('DELETE FROM bidding_info WHERE id = ?').run(insertedId);
  });

  it('should detect title+date duplicate (different URL)', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    const uniqueDate = '2026-05-' + String(Math.floor(Math.random() * 28) + 1).padStart(2, '0');
    const url1 = 'http://dedup-test-2a.com/' + Date.now();
    const url2 = 'http://dedup-test-2b.com/' + Date.now();

    assert.strictEqual(checker.isDuplicate(url2, 'title-dedup-2', uniqueDate), false);

    db.prepare(
      'INSERT INTO bidding_info (url, title, channel_id, publish_date) VALUES (?, ?, ?, ?)',
    ).run(url1, 'title-dedup-2', 1, uniqueDate);

    assert.strictEqual(checker.isDuplicate(url2, 'title-dedup-2', uniqueDate), true);
  });

  it('should pass new item', () => {
    const db = getDb();
    const checker = createDedupChecker(db);

    assert.strictEqual(
      checker.isDuplicate('http://fresh-' + Date.now() + '.com', 'fresh-title', '2026-06-01'),
      false,
    );
  });
});
