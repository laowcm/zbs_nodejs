import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { logger } from './logger.js';
import { initSchema } from './db/schema.js';
import routes from './routes/index.js';

initSchema();

export const app = express();
app.use(cors());
app.use(express.json());
app.use(routes);

export const server = app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port}`);
});
