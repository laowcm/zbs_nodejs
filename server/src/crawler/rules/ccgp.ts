import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const rule: CrawlRule = {
  name: 'ccgp',

  async *walk(
    url: string,
    _keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher,
  ): AsyncGenerator<ListItem> {
    let pageNum = 1;
    let currentUrl: string | null = url;

    while (currentUrl && pageNum <= options.maxPages) {
      logger.info(`CCGP page ${pageNum}: ${currentUrl}`);
      await delay(1, 3);

      const html = await fetcher.fetch(currentUrl, { referer: url });
      if (!html) break;

      const $ = cheerio.load(html);
      const links = $('a[href]');
      let itemCount = 0;

      const collected: ListItem[] = [];

      links.each((_, el) => {
        const href = $(el).attr('href') || '';
        if (!/\/\d{6}\/t\d{8}_\d+\.htm$/i.test(href)) return;
        const text = $(el).text().trim();

        const parentText = $(el).parent().text();
        const dateMatch =
          parentText.match(/\d{4}年\d{1,2}月\d{1,2}日/) ||
          parentText.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/);

        const fullUrl = new URL(href, currentUrl!).href;

        collected.push({
          title: text,
          url: fullUrl,
          date: dateMatch ? dateMatch[0] : '',
        });
      });

      for (const item of collected) {
        itemCount++;
        yield item;
      }

      if (itemCount === 0) break;

      currentUrl = nextPageUrl(html, pageNum);
      pageNum++;
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);
    $('script, style, nav, footer, header').remove();

    const h = $('h1, h2, h3, title').first().text().trim();

    const pairs: string[] = [];
    $('table tr').each((_, tr) => {
      const tds = $(tr).find('td');
      if (tds.length === 2) {
        const key = tds.eq(0).text().trim();
        const val = tds.eq(1).text().trim();
        if (key && val) pairs.push(`${key}: ${val}`);
      }
    });

    const body = $('body').text().replace(/\s+/g, ' ').trim();
    return [h, ...pairs, body].filter(Boolean).join('\n');
  },
};

function nextPageUrl(html: string, pageNum: number): string | null {
  const match = html.match(/共\s*(\d+)\s*条/);
  if (match) {
    const total = parseInt(match[1]);
    if (pageNum * 20 >= total) return null;
  }
  return `index_${pageNum + 1}.htm`;
}

async function delay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

registerRule(rule);
export default rule;
