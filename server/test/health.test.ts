import { describe, it, after } from 'node:test';
import assert from 'node:assert';
import { server } from '../src/index.js';
import { closeDb } from '../src/db/connection.js';
import { config } from '../src/config.js';

describe('GET /api/health', () => {
  const baseUrl = `http://localhost:${config.port}`;

  after(() => {
    server.close();
    closeDb();
  });

  it('should return status ok with db connected', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = (await res.json()) as {
      status: string;
      db: string;
      tables: number;
      timestamp: string;
    };
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.db, 'connected');
    assert.strictEqual(body.tables, 6);
    assert.ok(body.timestamp);
  });
});
