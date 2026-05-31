import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const rule: CrawlRule = {
  name: 'citic',

  async *walk(
    url: string,
    _keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher,
  ): AsyncGenerator<ListItem> {
    let pageNum = 1;
    let currentUrl: string | null = url;

    while (currentUrl && pageNum <= options.maxPages) {
      logger.info(`CITIC page ${pageNum}: ${currentUrl}`);
      await delay(1, 3);

      const html = await fetcher.fetch(currentUrl, { referer: url });
      if (!html) break;

      const $ = cheerio.load(html);
      const links = $('a[href]');
      let itemCount = 0;

      const collected: ListItem[] = [];

      links.each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (!/\/pattern\/\d+\.jhtml$/i.test(href)) return;
        if (text.length < 6) return;

        const parentText = $(el).parent().text();
        const dateMatch = parentText.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/);

        const fullUrl = new URL(href, currentUrl!).href;
        const title = text.replace(/发布日期.*$/, '').trim();

        collected.push({ title, url: fullUrl, date: dateMatch ? dateMatch[0] : '' });
      });

      for (const item of collected) {
        itemCount++;
        yield item;
      }

      if (itemCount === 0) break;

      currentUrl = nextPageUrl(html, currentUrl, pageNum);
      pageNum++;
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);
    $('script, style, nav, footer, header').remove();
    const h = $('h1, h2, h3').first().text().trim();
    const body = $('body').text().replace(/\s+/g, ' ').trim();
    return [h, body].filter(Boolean).join('\n');
  },
};

function nextPageUrl(html: string, baseUrl: string, pageNum: number): string | null {
  const pageMatch = html.match(/index_(\d+)\.jhtml/);
  if (pageMatch) {
    const maxPage = parseInt(pageMatch[1]);
    if (pageNum >= maxPage) return null;
  }
  return baseUrl.replace(/index(?:_\d+)?\.jhtml/, `index_${pageNum + 1}.jhtml`);
}

async function delay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

registerRule(rule);
export default rule;
