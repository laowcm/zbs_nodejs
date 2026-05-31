import type { ParseRule } from '../../../../shared/fields.js';

export interface ListItem {
  title: string;
  url: string;
  date: string;
}

export interface CrawlOptions {
  maxPages: number;
  searchIntervalSec: number;
}

export interface CrawlRule {
  readonly name: ParseRule;

  walk(
    url: string,
    keywords: string[],
    options: CrawlOptions,
    fetcher: Fetcher,
  ): AsyncGenerator<ListItem>;

  extractContent(raw: string): string;
}

export interface Fetcher {
  fetch(
    url: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string | URLSearchParams;
      referer?: string;
    },
  ): Promise<string | null>;

  dispose(): Promise<void>;
}

export const RULE_REGISTRY: Partial<Record<ParseRule, CrawlRule>> = {};

export function registerRule(rule: CrawlRule): void {
  RULE_REGISTRY[rule.name] = rule;
}

export function detectRule(url: string): CrawlRule | null {
  if (/search\.ccgp\.gov\.cn|bxsearch/i.test(url)) return RULE_REGISTRY['ccgp_search'] ?? null;
  if (/bidding\.citic/i.test(url)) return RULE_REGISTRY['citic'] ?? null;
  if (/ccgp\.gov\.cn/i.test(url)) return RULE_REGISTRY['ccgp'] ?? null;
  if (/cebpubservice\.com/i.test(url)) return RULE_REGISTRY['ceb'] ?? null;
  return null;
}
