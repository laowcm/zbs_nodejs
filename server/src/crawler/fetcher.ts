import axios from 'axios';
import iconv from 'iconv-lite';
import type { Browser } from 'playwright';
import { logger } from '../logger.js';
import type { Fetcher } from './rules/types.js';

const UA_LIST = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
];

function randomUA(): string {
  return UA_LIST[Math.floor(Math.random() * UA_LIST.length)];
}

class FetcherImpl implements Fetcher {
  private browser: Browser;

  constructor(browser: Browser) {
    this.browser = browser;
  }

  async fetch(
    url: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string | URLSearchParams;
      referer?: string;
    },
  ): Promise<string | null> {
    const method = options?.method ?? 'GET';
    const headers: Record<string, string> = {
      'User-Agent': randomUA(),
      ...options?.headers,
    };
    if (options?.referer) {
      headers.Referer = options.referer;
    }

    try {
      if (method === 'GET') {
        const resp = await axios.get(url, { headers, responseType: 'arraybuffer', timeout: 30000 });
        const text = this.decodeResponse(resp.data as ArrayBuffer, resp.headers as unknown as Record<string, unknown>);
        logger.info(`Fetched ${url} (${text.length} bytes) via axios`);
        return text;
      } else {
        const contentType = headers['Content-Type'] || 'application/x-www-form-urlencoded';
        const data = options?.body instanceof URLSearchParams ? options.body.toString() : options?.body;
        const resp = await axios.post(url, data, {
          headers: { ...headers, 'Content-Type': contentType },
          responseType: 'arraybuffer',
          timeout: 30000,
        });
        const text = this.decodeResponse(resp.data as ArrayBuffer, resp.headers as unknown as Record<string, unknown>);
        logger.info(`Fetched ${url} (${text.length} bytes) via axios POST`);
        return text;
      }
    } catch (err) {
      logger.warn(`axios fetch failed for ${url}, falling back to Playwright`);
      return this.fetchPlaywright(url, options?.referer);
    }
  }

  private decodeResponse(data: ArrayBuffer, headers: Record<string, unknown>): string {
    const contentType = String(headers['content-type'] || '');
    const charsetMatch = contentType.match(/charset=([^;]+)/i);
    const charset = charsetMatch ? charsetMatch[1].trim().toLowerCase() : 'utf-8';

    const buf = Buffer.from(data);
    if (/^gb/i.test(charset)) {
      return iconv.decode(buf, 'gb18030');
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(data));
  }

  private async fetchPlaywright(url: string, referer?: string): Promise<string | null> {
    try {
      const context = await this.browser.newContext({ userAgent: randomUA() });
      const page = await context.newPage();
      if (referer) {
        await page.setExtraHTTPHeaders({ Referer: referer });
      }
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      const html = await page.content();
      await context.close();
      logger.info(`Fetched ${url} (${html.length} bytes) via Playwright`);
      return html;
    } catch (err) {
      logger.error(`Playwright also failed for ${url}: ${err}`);
      return null;
    }
  }

  async dispose(): Promise<void> {
    await this.browser.close();
    logger.info('Playwright Chromium closed');
  }
}

export async function createFetcher(): Promise<Fetcher> {
  const pw = await import('playwright');
  const browser = await pw.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-setuid-sandbox'],
  });
  logger.info('Playwright Chromium launched');
  return new FetcherImpl(browser);
}
