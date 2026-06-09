# Crawlee 爬虫底座迁移

Status: needs-triage

## Problem Statement

现有爬虫 HTTP 层是自建的 `fetcher.ts`（axios + Playwright 双通道）配合 `rule.walk()` AsyncGenerator
翻页模式。当前实现存在以下问题：

1. **无 HTTP 重试** — axios 失败后仅降级到 Playwright，Playwright 再失败则丢失该页
2. **无请求队列持久化** — 进程崩溃后无法从断点恢复，需从头重新爬取
3. **完全串行** — 所有频道的列表页和详情页串行处理，详情页逐个 fetch，总耗时线性增长
4. **密码脱敏覆盖** — SMTP 密码在页面加载时被脱敏值覆盖，二次保存会导致真实密码丢失 **[已修复]** — `client/src/views/EmailConfig.vue` load() 跳过 smtp_pass；`server/src/routes/index.ts` PUT 跳过 `****` 前缀值
5. **Tab 切换丢数据** — EmailConfig 和 AiConfig 页面切换 Tab 时未保存的表单数据丢失 **[已修复]** — `client/src/App.vue` 已使用 `<keep-alive>` 包裹 `<router-view>`
6. **AI 测试说明不清** — 实时测试区域的标题/正文字段无说明文字 **[已修复]** — `client/src/views/AiConfig.vue` 已添加说明文字和 placeholder
7. **日志占用空间** — 实时日志固定在底部 150px footer，可视范围小 **[已修复]** — `client/src/views/LogView.vue` 已作为独立全屏页面实现

## Solution

将爬虫 HTTP 层完全迁移至 [Crawlee](https://github.com/apify/crawlee)，数据存储、AI 提取、去重、
邮件分发等业务逻辑保持不变。同时修复配置页面的数据丢失和密码问题，将实时日志迁移为独立导航页。

## User Stories

1. 作为运维人员，我希望爬虫在请求失败时自动重试，不用我手动重新触发爬取
2. 作为运维人员，我希望进程崩溃重启后可以从上次中断的请求队列继续，不重复爬取已完成的页面
3. 作为运维人员，我希望详情页可以配置并发数，缩短全量爬取的时间
4. 作为用户，我希望在爬虫配置页（新增）中调整并发数、重试次数、请求间延迟等参数
5. 作为用户，当我选中 CloakBrowser 作为降级浏览器引擎时，希望应用自动下载并使用它
6. 作为用户，当某个频道的 HTTP 请求频繁失败时，希望自动切换到浏览器渲染模式继续爬取
7. 作为运维人员，我希望 EmailConfig 页面切换 Tab 后已填写的 SMTP 配置仍然保留
8. 作为用户，我保存 SMTP 配置后，希望密码不被脱敏值覆盖，二次保存时不会丢失真实密码
9. 作为用户，当 SMTP 配置保存失败时，希望看到明确的错误提示
10. 作为用户，AI 配置页面切换 Tab 后已填写的配置仍然保留
11. 作为用户，AI 配置保存失败时希望看到明确的错误提示
12. 作为用户，AI 实时测试区域应说明"标题"和"正文"的含义和使用方式
13. 作为用户，我希望能从左侧导航进入全屏实时日志页面，而不是只能看底部 150px 的小窗口
14. 作为用户，列表页的翻页上限 `max_pages` 仍然有效，不因迁移 Crawlee 而丢失
15. 作为用户，当前的三个爬取入口按频道/按组/全局保持不变，触发方式（API + cron）不变
16. 作为用户，邮件分发时机和逻辑不变——等所有频道爬取完成后再统发，不会提前或延后

## Implementation Decisions

### 架构

采用双 Crawlee 实例架构：`listCrawler` 处理列表页翻页（固定单线程串行），`detailCrawler`
处理详情页抓取（并发数可配置）。两路通过 Crawlee 的 `RequestQueue` 连接——`listCrawler`
每解析出一个详情页 URL 即入队到 `detailCrawler`。

PlaywrightCrawler 作为降级通道独立实例，在 CheerioCrawler 的 `failedRequestHandler` 中
按域名累计失败次数，超过阈值后该域名后续请求直接转 PlaywrightCrawler。

### 模块划分

| 模块 | 变更类型 | 说明 |
|------|----------|------|
| 爬虫 HTTP 层 | 替换 | 丢弃 `fetcher.ts` 和 `utils.ts`，由 Crawlee 接管 |
| 爬虫编排 | 重写 | `engine.ts` 改为双 Crawlee 实例编排 |
| 爬虫规则接口 | 重写 | `rules/types.ts` 改为 listHandler/detailHandler 导出 |
| 4 个爬虫规则 | 重写 | `walk()` 改为 Crawlee router handler，`extractContent()` 保留 |
| 爬虫配置页 | 新建 | `CrawlConfig.vue`，6 个配置项 |
| 数据库配置 | 新增 | `crawl_max_concurrency` 等 6 个新 key，废弃 `search_interval_sec` |
| 配置 API | 新增 | `GET/PUT /api/config/crawl` 路由 |
| 页面状态保持 | 修改 | `App.vue` 用 `<keep-alive>` 包裹 `<router-view>` |
| SMTP 密码防护 | 修改 | 前端 `load()` 跳过 `smtp_pass`，后端 `PUT /api/config/smtp` 跳过以 `****` 开头的值 |
| 保存错误提示 | 修改 | `EmailConfig.vue` 和 `AiConfig.vue` 的 `save()` 增加 `catch` 块 |
| AI 测试说明 | 修改 | `AiConfig.vue` 标题/正文上方增加帮助文字 |
| 实时日志迁移 | 修改 + 新建 | 移除 `App.vue` 底部 footer，新建 `LogView.vue` 全屏日志页 |
| 导航菜单 | 修改 | 左侧新增"爬虫配置"和"实时日志"两项 |

### 配置项

新增 6 个配置 key（存入 config 表）：

- `crawl_max_concurrency` / 默认 `1` — 详情页并发数，列表页固定为 1
- `crawl_max_retries` / 默认 `2` — 请求最大重试次数
- `crawl_handler_timeout_sec` / 默认 `120` — 单个 handler 超时秒数
- `crawl_playwright_engine` / 默认 `chromium` — Playwright 降级浏览器引擎（chromium / cloakbrowser）
- `crawl_domain_fail_threshold` / 默认 `3` — 域名累计 Cheerio 失败次数阈值
- `crawl_min_delay_ms` / 默认 `500` — 请求间最小延迟毫秒

废弃 `search_interval_sec`，保留 `max_pages`。

### 反爬策略实现

- 列表页通过 `listCrawler`（maxConcurrency=1）实现串行，handler 内可直接 `sleep` 实现
  ccgp_search 的 300s 冷却和每 5 页 10-15s 长暂停，与现有行为一致
- 域名降级通过 KeyValueStore 追踪各域名的 Cheerio 失败计数，实现跨 handler 的状态共享

### 组件生命周期

使用 `<keep-alive>` 包裹 `<router-view>` 后，所有页面组件在 Tab 切换时保持挂载状态，
表单数据不丢失。`onMounted` 只在首次进入时触发，组件激活时数据已是最新。

### CloakBrowser 集成

通过 `npm install cloakbrowser` 引入，首次运行时 `ensureBinary()` 自动下载约 200MB 的
Chromium 二进制。PlaywrightCrawler 通过 `launchContext.launchOptions.executablePath`
指向 CloakBrowser 的二进制路径。不修改 Crawlee 或 CloakBrowser 源码。

### 接口兼容

`crawlGlobal()`、`crawlByGroup()`、`crawlByChannel()` 三个公开函数签名不变，
路由层（`routes/index.ts`）和 cron（`index.ts`）的调用方代码无需修改。

## Testing Decisions

### 测试策略

- 只测试外部行为（给定输入 → 期望输出），不测试 Crawlee 内部实现
- 优先覆盖业务逻辑不变的模块：去重、过滤、AI 提取、邮件分发
- 对新增的配置读写 API 做集成测试
- 对重写的规则 handler 做 mock Crawlee context 的单元测试

### 测试目标模块

- `crawler/filter.ts` — matchesKeywords 各种组合
- `crawler/dedup.ts` — URL 去重、标题+日期去重
- `crawler/rules/*.ts` — extractContent() 给定 HTML 片段返回正确文本
- `ai/extractor.ts` — parseJsonResponse 对合法/非法/边界输入的响应
- `mail/builder.ts` — buildHtmlEmail / buildSubject 输出正确 HTML/标题
- 配置读写 API 的 CRUD 流程

### 测试参考

现有 Server 端使用 `tsx --test`（Node.js 原生 test runner），测试文件位于
`server/test/*.test.ts`，同步风格（describe/it），无需额外测试框架。

## Out of Scope

- 不修改 CloakBrowser、Crawlee 或 Playwright 源码
- 不将数据存储从 SQLite 迁移到 Crawlee 的 Dataset
- 不改动 AI 提取模型调用逻辑
- 不改动邮件模板和发送逻辑
- 不改动历史数据管理功能
- 不添加新的爬虫规则（如中国政府采购网以外的网站）
- 不添加代理/HTTP 代理配置（CloakBrowser 自带的 proxy 参数由环境变量控制）
- 不添加爬取进度条或实时进度展示

## Further Notes

- Crawlee 的 `minDelayBetweenRequests` 替代了现有的硬编码 `delay()` 和各规则内部的固定等待，
  提供了一个统一的节流入口
- `maxPages` 仍然由各规则 handler 自行消费，Crawlee 的 `maxRequestsPerCrawl` 不设置（不做全局请求限制）
- KeyValueStore 的冷却状态保存在 `CRAWLEE_STORAGE_DIR` 下（已配置为 `server/data/storage/`），
  爬取结束后不会被自动清理，供下次爬取参考
- `<keep-alive>` 缓存所有页面组件，包括频道配置、邮件组管理、历史数据等，这些页面在缓存后
  `onMounted` 不再触发。对于需要刷新数据的历史页面，可后续通过 `onActivated` 补充刷新逻辑
