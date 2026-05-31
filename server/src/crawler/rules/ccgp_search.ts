import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';
import ccgpRule from './ccgp.js';

const CCGP_SEARCH_URL = 'https://search.ccgp.gov.cn/bxsearch';
const LONG_PAUSE_INTERVAL = 5;

const rule: CrawlRule = {
  name: 'ccgp_search',

  async *walk(
    _url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher,
  ): AsyncGenerator<ListItem> {
    const searchDelay = getSearchDelay();
    const seen = new Set<string>();
    const pageSize = 20;

    for (let ki = 0; ki < keywords.length; ki++) {
      const keyword = keywords[ki];
      let pageWithinKw = 0;

      for (let pageNo = 0; pageNo < options.maxPages; pageNo++) {
        if (ki > 0 || pageWithinKw > 0) {
          const d = searchDelay() * 1000;
          logger.info(`CCGP search delay ${(d / 1000).toFixed(1)}s`);
          await new Promise((r) => setTimeout(r, d));
        }

        const params = new URLSearchParams({
          searchtype: '1',
          page_index: String(pageNo),
          kw: keyword,
          dbselect: 'bidx',
          bidSort: '1',
          timeType: '2',
        });

        const html = await fetcher.fetch(`${CCGP_SEARCH_URL}?${params}`);
        if (!html) break;

        if (/频繁访问|事件ID/.test(html)) {
          logger.warn('CCGP search rate limited, cooling down 300s');
          await new Promise((r) => setTimeout(r, 300_000));
          continue;
        }

        const $ = cheerio.load(html);
        const items = $('ul.vT-srch-result-list-bid > li, ul.c_list li');
        if (items.length === 0) break;

        const collected: ListItem[] = [];

        items.each((_, el) => {
          const a = $(el).find('a[href]').first();
          const href = a.attr('href') || '';
          const title = a.text().trim();

          const dateMatch = $(el)
            .text()
            .match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/);

          if (!href || !title) return;

          let dedupKey: string;
          try {
            dedupKey = new URL(href).pathname;
          } catch {
            dedupKey = href;
          }

          if (seen.has(dedupKey)) return;
          seen.add(dedupKey);

          collected.push({
            title,
            url: href,
            date: dateMatch ? dateMatch[0] : '',
          });
        });

        for (const item of collected) {
          yield item;
        }

        pageWithinKw++;

        if (pageWithinKw % LONG_PAUSE_INTERVAL === 0) {
          const pause = 10_000 + Math.random() * 5_000;
          logger.info(`CCGP search long pause ${(pause / 1000).toFixed(1)}s`);
          await new Promise((r) => setTimeout(r, pause));
        }
      }
    }
  },

  extractContent(raw: string): string {
    return ccgpRule.extractContent(raw);
  },
};

function getSearchDelay(): () => number {
  const base = 5;
  return () => base * (0.5 + Math.random());
}

registerRule(rule);
export default rule;
