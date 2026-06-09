# CrawlConfig.vue 爬虫配置页

Status: ready-for-agent
Priority: medium

## Parent

[PRD: Crawlee 爬虫底座迁移](../PRD.md)

## What to build

新增 `CrawlConfig.vue` 爬虫配置页面，允许用户调整 Crawlee 相关参数：详情页并发数、最大重试次数、handler 超时、Playwright 降级引擎选择、域名失败阈值、请求间最小延迟。配置通过 `GET/PUT /api/config/crawl` 读写，与现有 config API 复用同一 config 表。

**端到端路径：** 导航进入"爬虫配置"页 → 表单预填当前配置值 → 修改参数 → 保存 → 下次爬取使用新参数

## Acceptance criteria

- [ ] `client/src/views/CrawlConfig.vue` 页面新建完成，包含 6 个配置项的表单
- [ ] 配置项：`crawl_max_concurrency`（数字输入）、`crawl_max_retries`（数字输入）、`crawl_handler_timeout_sec`（数字输入）、`crawl_playwright_engine`（下拉选择 chromium/cloakbrowser）、`crawl_domain_fail_threshold`（数字输入）、`crawl_min_delay_ms`（数字输入）
- [ ] `GET /api/config/crawl` 返回 6 个配置项的当前值
- [ ] `PUT /api/config/crawl` 写入 6 个配置项
- [ ] 表单加载时自动从 API 读取当前配置值
- [ ] 保存后提示成功，值立即生效（下次爬取使用新参数）
- [ ] 左侧导航新增"爬虫配置"菜单项
- [ ] 路由 `router/index.ts` 新增 `/crawl-config` 路由
- [ ] 现有 server 端测试全部通过

## Blocked by

- #01 列表型规则 Crawlee 迁移 + 引擎重写

## Comments
