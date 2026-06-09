# PlaywrightCrawler 降级通道

Status: ready-for-agent
Priority: medium

## Parent

[PRD: Crawlee 爬虫底座迁移](../PRD.md)

## What to build

添加 PlaywrightCrawler 作为 CheerioCrawler 的自动降级通道。当 CheerioCrawler 请求失败时，按域名累计失败次数，超过阈值（`crawl_domain_fail_threshold`）则该域名后续请求自动切换至 PlaywrightCrawler。替代现有 `fetcher.ts` 中 axios 失败 → Playwright 的手动降级逻辑。

**端到端路径：** CheerioCrawler 请求失败 → `failedRequestHandler` 中域名计数 +1 → 超阈值后入队 PlaywrightCrawler → 浏览器渲染 → 提取内容 → 同去重/AI/邮件流程

## Acceptance criteria

- [ ] 新增独立 PlaywrightCrawler 实例，通过 `launchContext.useChrome` 配置
- [ ] CheerioCrawler 的 `failedRequestHandler` 实现域名失败计数逻辑
- [ ] 域名失败计数持久化到 Crawlee KeyValueStore（跨 handler 状态共享）
- [ ] 达到 `crawl_domain_fail_threshold` 阈值的域名后续请求自动路由至 PlaywrightCrawler
- [ ] PlaywrightCrawler 自动关闭空闲浏览器页面，资源释放合理
- [ ] 需 JS 渲染的页面通过 PlaywrightCrawler 成功获取内容并走完整 pipeline
- [ ] 现有 server 端测试全部通过

## Blocked by

- #01 列表型规则 Crawlee 迁移 + 引擎重写

## Comments
