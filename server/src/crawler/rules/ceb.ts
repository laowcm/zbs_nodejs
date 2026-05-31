import * as cheerio from 'cheerio';
import type { CrawlRule, ListItem, CrawlOptions, Fetcher } from './types.js';
import { registerRule } from './types.js';
import { logger } from '../../logger.js';

const CEB_SEARCH_URL =
  'https://www.cebpubservice.com/searchbusinesstypebeforedooraction/getStringMethod.do';

const rule: CrawlRule = {
  name: 'ceb',

  async *walk(
    _url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher,
  ): AsyncGenerator<ListItem> {
    const seen = new Set<string>();

    for (const keyword of keywords) {
      for (let pageNo = 0; pageNo < options.maxPages; pageNo++) {
        const d = 5000 * (0.5 + Math.random());
        await new Promise((r) => setTimeout(r, d));

        const payload = new URLSearchParams({
          searchName: keyword,
          pageNo: String(pageNo),
          row: '15',
          businessType: '招标公告',
        });

        const raw = await fetcher.fetch(CEB_SEARCH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: payload,
        });

        if (!raw) break;

        let data: {
          object?: {
            returnlist?: { projectname?: string; title?: string; url?: string; infodetailurl?: string; crawltime?: string; tenderdate?: string }[];
            page?: { totalCount?: number };
          };
        };
        try {
          data = JSON.parse(raw);
        } catch {
          logger.warn(`CEB JSON parse failed for keyword "${keyword}" page ${pageNo}`);
          break;
        }

        const returnlist = data?.object?.returnlist;
        if (!returnlist || returnlist.length === 0) break;

        for (const item of returnlist) {
          const title = item.projectname || item.title || '';
          const url = item.url || item.infodetailurl || '';
          const date = item.crawltime || item.tenderdate || '';

          if (!title || !url) continue;

          const dedupKey = title + date;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);

          yield { title, url, date };
        }

        const totalCount = data?.object?.page?.totalCount ?? 0;
        if ((pageNo + 1) * 15 >= totalCount) break;
      }
    }
  },

  extractContent(raw: string): string {
    const $ = cheerio.load(raw);

    // 先从 script 标签提取 JSON（在 remove 之前）
    const scripts = $('script').toArray();
    for (const script of scripts) {
      const text = $(script).html() || '';
      if (text.includes('projectname') || text.includes('projectName')) {
        try {
          const jsonMatch = text.match(/\{[^}]*"project[nN]ame"[^}]*\}/);
          if (jsonMatch) {
            const obj = JSON.parse(jsonMatch[0]);
            return obj.projectname || obj.projectName || $('body').text().trim();
          }
        } catch {
          // ignore parse error, continue to body text
        }
      }
    }

    $('script, style').remove();
    return $('body').text().replace(/\s+/g, ' ').trim();
  },
};

registerRule(rule);
export default rule;
