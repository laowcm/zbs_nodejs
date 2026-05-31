import winston from 'winston';
import Transport from 'winston-transport';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logDir = path.join(__dirname, '..', 'logs');

const MAX_LOG_LINES = 500;
const logBuffer: string[] = [];
const sseClients = new Set<(line: string) => void>();

class SseTransport extends Transport {
  log(
    info: { timestamp?: string; level: string; message: string },
    callback: () => void,
  ) {
    const ts = info.timestamp?.slice(11, 19) || new Date().toTimeString().slice(0, 8);
    const line = `[${ts}] ${info.level.toUpperCase()}: ${info.message}`;

    logBuffer.push(line);
    if (logBuffer.length > MAX_LOG_LINES) logBuffer.shift();
    for (const cb of sseClients) cb(line);

    callback();
  }
}

export function addSseClient(cb: (line: string) => void): void {
  sseClients.add(cb);
  for (const line of logBuffer) cb(line);
}

export function removeSseClient(cb: (line: string) => void): void {
  sseClients.delete(cb);
}

const fileTransport = new DailyRotateFile({
  filename: path.join(logDir, 'app-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  maxFiles: '30d',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(
      ({ timestamp, level, message }) => `[${timestamp}] ${level.toUpperCase()}: ${message}`,
    ),
  ),
});

const consoleTransport = new winston.transports.Console({
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message }) => `[${timestamp}] ${level}: ${message}`),
  ),
});

const sseTransport = new SseTransport({
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  ),
});

export const logger = winston.createLogger({
  level: 'info',
  transports: [fileTransport, consoleTransport, sseTransport],
});
