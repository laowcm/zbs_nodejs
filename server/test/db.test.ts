import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { getDb, closeDb } from '../src/db/connection.js';
import { initSchema } from '../src/db/schema.js';
import { config } from '../src/config.js';

describe('database', () => {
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

  it('should create all 6 tables', () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map((t) => t.name);
    assert.ok(names.includes('channels'));
    assert.ok(names.includes('email_groups'));
    assert.ok(names.includes('group_channels'));
    assert.ok(names.includes('bidding_info'));
    assert.ok(names.includes('email_log'));
    assert.ok(names.includes('config'));
  });

  it('should insert default config values (at least 15)', () => {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as cnt FROM config').get() as { cnt: number };
    assert.ok(row.cnt >= 15);
  });

  it('should enforce UNIQUE on bidding_info.url', () => {
    const db = getDb();
    db.prepare('INSERT INTO channels (name, url, parse_rule) VALUES (?, ?, ?)').run(
      'test',
      'http://example.com',
      'citic'
    );
    db.prepare('INSERT INTO bidding_info (url, title, channel_id) VALUES (?, ?, ?)').run(
      'http://a.com/1',
      'title1',
      1
    );
    assert.throws(() => {
      db.prepare('INSERT INTO bidding_info (url, title, channel_id) VALUES (?, ?, ?)').run(
        'http://a.com/1',
        'title2',
        1
      );
    });
  });

  it('should enforce UNIQUE on email_log (bidding_info_id, group_id)', () => {
    const db = getDb();
    db.prepare('INSERT INTO email_groups (name, recipients) VALUES (?, ?)').run('g1', 'a@x.com');
    db.prepare('INSERT INTO email_log (bidding_info_id, group_id) VALUES (?, ?)').run(1, 1);
    assert.throws(() => {
      db.prepare('INSERT INTO email_log (bidding_info_id, group_id) VALUES (?, ?)').run(1, 1);
    });
  });

  it('should have channels.enabled default to 1', () => {
    const db = getDb();
    db.prepare(
      "INSERT INTO channels (name, url, parse_rule) VALUES ('t2', 'http://b.com', 'ceb')"
    ).run();
    const row = db.prepare('SELECT enabled FROM channels WHERE name = ?').get('t2') as {
      enabled: number;
    };
    assert.strictEqual(row.enabled, 1);
  });
});
