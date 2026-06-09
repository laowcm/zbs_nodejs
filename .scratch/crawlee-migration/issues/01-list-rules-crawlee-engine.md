# 列表型规则 Crawlee 迁移 + 引擎重写

Status: ready-for-agent
Priority: high

## Parent

[PRD: Crawlee 爬虫底座迁移](../PRD.md)

## What to build

引入 Crawlee 替代自建 `fetcher.ts` + `utils.ts`，重写爬虫引擎为双 Crawlee 实例架构（listCrawler + detailCrawler），迁移列表型规则（citic、ccgp）为 Crawlee router handler 模式。保持 API 签名不变，业务逻辑（去重、过滤、AI 提取、邮件分发）全部保留。

**端到端路径：** 频道配置 → 触发爬取 → listCrawler 翻页解析列表页 → RequestQueue 入队 → detailCrawler 抓取详情页 → 去重 + AI 提取 + 入库 → dispatchToGroups 邮件分发

## Acceptance criteria

### 阶段 1：基础设施变更

- [ ] `npm install crawlee` 成功，`server/package.json` 包含 crawlee 依赖
- [ ] `schema.ts` 新增 6 个配置默认值（`crawl_max_concurrency`=1, `crawl_max_retries`=2, `crawl_handler_timeout_sec`=120, `crawl_playwright_engine`=chromium, `crawl_domain_fail_threshold`=3, `crawl_min_delay_ms`=500），废弃 `search_interval_sec`
- [ ] `fetcher.ts` 和 `utils.ts` 已删除

### 阶段 2：规则迁移

- [ ] `rules/types.ts` 重写为 Crawlee router handler 导出接口
- [ ] `citic.ts` 和 `ccgp.ts` 的 `walk()` 重写为 Crawlee router handler，`extractContent()` 保留不变
- [ ] `ccgp_search.ts` 和 `ceb.ts` 仍存在但 `walk()` 暂被注释（下一 issue 迁移），`extractContent()` 可用

### 阶段 3：引擎重写与集成

- [ ] `engine.ts` 重写为双 Crawlee 实例架构：`listCrawler`（CheerioCrawler, maxConcurrency=1）处理列表页翻页，`detailCrawler`（CheerioCrawler, maxConcurrency 可配置）处理详情页
- [ ] `executeCrawl()` 内部用 Crawlee 编排，域名分组逻辑保留，同域名频道串行（listCrawler 本身 maxConcurrency=1）
- [ ] `dedup.ts`、`filter.ts`、`ai/extractor.ts`、`mail/sender.ts`、`mail/builder.ts`、`dispatchToGroups()` 全部保留且正常工作
- [ ] `crawlGlobal()`、`crawlByGroup()`、`crawlByChannel()` 公开函数签名不变
- [ ] `routes/index.ts` 三个爬取 API 端点（`POST /api/crawl/global`、`/api/crawl/group/:id`、`/api/crawl/channel/:id`）正常工作
- [ ] `node-cron` 定时器触发全局爬取正常

### 端到端验证

- [ ] CITIC 频道 end-to-end 测试通过：爬取 → 解析详情列表 → 抓取详情 → 去重 → AI 提取 → 入库 → 邮件分发
- [ ] CCGP 列表频道 end-to-end 测试通过
- [ ] 现有 server 端测试（`tsx --test server/test/`）全部通过

## Blocked by

None — can start immediately.

## Comments
