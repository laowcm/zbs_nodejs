# CloakBrowser 反爬引擎集成

Status: ready-for-human
Priority: medium

## Parent

[PRD: Crawlee 爬虫底座迁移](../PRD.md)

## What to build

集成 CloakBrowser 作为 Playwright 降级通道的可选浏览器引擎（`crawl_playwright_engine` = `cloakbrowser`）。通过 `npm install cloakbrowser` 引入，首次运行时 `ensureBinary()` 自动下载约 200MB 的 Chromium 二进制。PlaywrightCrawler 通过 `launchContext.launchOptions.executablePath` 指向 CloakBrowser 二进制路径。

**端到端路径：** 配置页选择 CloakBrowser → 首次启动自动下载二进制 → 域名 Cheerio 失败超阈值 → PlaywrightCrawler 用 CloakBrowser 渲染 → 内容提取 → 后续流程不变

## Acceptance criteria

- [ ] `npm install cloakbrowser` 成功，`server/package.json` 包含 cloakbrowser 依赖
- [ ] 配置项 `crawl_playwright_engine` 支持 `chromium`（默认）和 `cloakbrowser` 两个值
- [ ] 当 `crawl_playwright_engine` = `cloakbrowser` 时，PlaywrightCrawler `executablePath` 指向 CloakBrowser 二进制
- [ ] 首次使用时自动调用 `ensureBinary()` 下载二进制（约 200MB），下载进度日志可查
- [ ] CloakBrowser 二进制下载到本地缓存目录，后续启动不重复下载
- [ ] CloakBrowser 渲染的页面成功提取内容并走完整 pipeline
- [ ] 不修改 Crawlee 或 CloakBrowser 源码
- [ ] 现有 server 端测试全部通过

## Blocked by

- #03 PlaywrightCrawler 降级通道

## Comments
