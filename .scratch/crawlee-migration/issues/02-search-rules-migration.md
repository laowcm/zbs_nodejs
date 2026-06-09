# 搜索型规则 Crawlee 迁移

Status: ready-for-agent
Priority: high

## Parent

[PRD: Crawlee 爬虫底座迁移](../PRD.md)

## What to build

将搜索型规则（ccgp_search、ceb）的 `walk()` 重写为 Crawlee router handler 模式，在 listCrawler 中按关键字独立发起搜索请求，保持反爬策略（冷却、长暂停、限频检测）不变。`extractContent()` 保留不变。

**端到端路径：** 搜索型频道关联的关键字 → listCrawler 按关键字 POST 搜索 → 解析结果列表 → RequestQueue 入队 → detailCrawler 抓取详情 → 去重 + AI + 入库 + 邮件

## Acceptance criteria

- [ ] `ccgp_search.ts` 的 `walk()` 重写为 Crawlee router handler，支持 POST `bxsearch` API、rate-limit 检测（"频繁访问" 300s 冷却）、搜索间隔延迟
- [ ] `ceb.ts` 的 `walk()` 重写为 Crawlee router handler，支持 POST CEB 搜索 API（form-encoded）、JSON 响应解析、搜索间隔延迟
- [ ] 搜索型规则的 `extractContent()` 保持不变（ccgp_search 委托 ccgp 规则）
- [ ] 关键字从所有关联邮件组的 `include_words` 去重收集，逐关键字独立发起请求
- [ ] 搜索间隔由 `crawl_min_delay_ms` 配置统一控制
- [ ] CCGP 搜索频道 end-to-end 测试通过：关键字搜索 → 反爬处理 → 抓取详情 → 去重 → AI → 邮件
- [ ] CEB 频道 end-to-end 测试通过
- [ ] 现有 server 端测试全部通过

## Blocked by

- #01 列表型规则 Crawlee 迁移 + 引擎重写

## Comments
