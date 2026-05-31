import { describe, it } from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { config } from '../src/config.js';

describe('config', () => {
  it('should have a numeric port', () => {
    assert.strictEqual(typeof config.port, 'number');
  });

  it('should set dbPath under data directory', () => {
    assert.ok(config.dbPath.endsWith(path.join('data', 'zbs.db')));
  });

  it('should set default port to 3000', () => {
    assert.strictEqual(config.port, 3000);
  });
});
