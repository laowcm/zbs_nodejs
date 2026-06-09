# 技术栈选择：Node.js + Web 替代 Python + PyQt6

**Status:** Accepted
**Date:** 2026-05-31

原始 spec.md 描述了一个 Python + PyQt6 桌面应用，但该项目（zbs_nodejs）实际采用
Node.js + Express + Vue 3 Web 应用架构。Web UI 相比桌面应用更易于部署和访问，
Node.js 生态在爬虫（cheerio + Playwright）和 Web 服务方面成熟度高，
且避免了 PyQt6 桌面 GUI 的跨平台打包复杂度。

## Decision

选定 Node.js + Express + Vue 3 作为项目技术栈，放弃 spec.md 中描述的 Python + PyQt6 桌面方案。

**Considered Options**:
- Python + aiohttp + PyQt6（原始 spec）
- Python + FastAPI + Vue 3（Python 后端 + Web 前端）
- Node.js + Express + Vue 3（选定方案）

**Consequences**:
- 无需处理 PyQt6 线程模型与 asyncio 事件循环的冲突
- 前端开发体验更好（Vite HMR、Vue DevTools）
- 无法复用 spec 中描述的 Python 爬虫代码，需从零构建
