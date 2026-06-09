# 爬虫底座迁移：Crawlee 替代自建 HTTP 层

**Status:** Accepted (pending implementation)
**Date:** 2026-06-09

原爬虫 HTTP 层由自建的 `fetcher.ts`（axios + Playwright 双通道）和 `rule.walk()` AsyncGenerator
翻页模式组成，串行编排逻辑集中在 `engine.ts` 的 `executeCrawl()` 中。迁移目标是将全部 HTTP/并发/重试/节流
交由 [Crawlee](https://github.com/apify/crawlee) 管理，业务逻辑（内容解析、去重、AI 提取、邮件分发）保持不变。

## Decision

用 Crawlee 彻底替代自建 HTTP 层（仅 HTTP 层，数据存储保留 SQLite），引入双 Crawlee 实例架构（listCrawler + detailCrawler），业务逻辑（内容解析、去重、AI 提取、邮件分发）保持不变。

## 选择 Crawlee 的原因

- 自建 fetcher.ts 没有重试机制，axios 失败仅降级 Playwright，Playwright 失败即丢失该页
- 自建 walk() AsyncGenerator 没有持久化请求队列，进程崩溃无法恢复
- 并发控制完全缺失，所有频道串行，详情页逐个 fetch
- Crawlee 自带请求队列持久化、自动重试、AutoscaledPool、session 管理、反爬节流
- Crawlee 提供 `CheerioCrawler`（纯 HTTP，对标现有 axios 主通道）和 `PlaywrightCrawler`（浏览器渲染，对标现有 Playwright 降级）

## Considered Options

- 继续增强自建 `fetcher.ts`（加上重试、并发、队列持久化）—— 等于是从零造 Crawlee 的轮子
- 用 Crawlee 彻底替代（仅 HTTP 层，数据存储保留 SQLite）（选定方案）
- 用 Crawlee 全面替代（包括用 Dataset 替代 SQLite 存储）—— 放弃了 SQLite 的去重查询和邮件分发能力

## Consequences

- `crawler/fetcher.ts` 和 `crawler/utils.ts` 丢弃
- `crawler/engine.ts` 重写为双 Crawlee 实例架构（listCrawler + detailCrawler）
- `crawler/rules/types.ts` 和 4 个规则文件重写为 Crawlee router handler 模式
- `crawler/filter.ts`、`crawler/dedup.ts`、各规则的 `extractContent()`、`ai/extractor.ts`、
  `mail/sender.ts`、`mail/builder.ts`、`dispatchToGroups()` 全部保留不变
- 新增 `server/src/db/schema.ts` 6 个配置默认值（`crawl_max_concurrency` 等）
- `max_pages` 保留，`search_interval_sec` 废弃（由 `crawl_min_delay_ms` 替代）
- 新增 `client/src/views/CrawlConfig.vue` 爬虫配置页面
- Playwright 降级层引入 `CloakBrowser` 作为可选浏览器引擎，按域名累计失败阈值自动切换
