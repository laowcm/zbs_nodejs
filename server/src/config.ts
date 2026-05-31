import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  dbPath: path.join(__dirname, '..', 'data', 'zbs.db'),
  dataDir: path.join(__dirname, '..', 'data'),
  logDir: path.join(__dirname, '..', 'logs'),
} as const;
