import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { getConfigValue, getCrawlConfig } from './db/config-helper.js';
import { logger } from './logger.js';
import { initSchema } from './db/schema.js';
import { closeDb } from './db/connection.js';
import { crawlGlobal } from './crawler/engine.js';
import routes from './routes/index.js';

initSchema();

export const app = express();
app.use(cors());
app.use(express.json());
app.use(routes);

if (process.env.NODE_ENV === 'production') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distPath = path.join(__dirname, '../../client/dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error(`Unhandled error: ${err.message}`);
  res.status(500).json({ error: 'Internal server error' });
});

export const server = app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port}`);
});

// ===== Cron 定时调度 =====

let globalCrawlRunning = false;

cron.schedule('* * * * *', async () => {
  const scheduleTime = getConfigValue('schedule_time', '08:00');
  const skipWeekend = getConfigValue('skip_weekend', '0') === '1';

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  if (hhmm !== scheduleTime) return;

  if (skipWeekend) {
    const day = now.getDay();
    if (day === 0 || day === 6) {
      logger.info('Skipping scheduled crawl (weekend)');
      return;
    }
  }

  if (globalCrawlRunning) {
    logger.info('Scheduled crawl skipped — previous crawl still running');
    return;
  }

  globalCrawlRunning = true;
  logger.info('Scheduled global crawl triggered');

  try {
    const results = await crawlGlobal(getCrawlConfig());
    logger.info(`Scheduled crawl completed: ${results.length} channels`);
  } catch (err) {
    logger.error(`Scheduled crawl failed: ${err}`);
  } finally {
    globalCrawlRunning = false;
  }
});

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.message}\n${err.stack}`);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason}`);
  process.exit(1);
});

function shutdown() {
  logger.info('Shutting down gracefully...');
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 5000);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
