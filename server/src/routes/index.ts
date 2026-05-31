import { Router } from 'express';
import { getDb } from '../db/connection.js';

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

export default router;
