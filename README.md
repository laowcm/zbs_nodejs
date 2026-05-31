# 招投标信息爬虫

从多个政府/企业网站爬取招投标公告，通过 AI 提取结构化字段，按关键字筛选后通过 SMTP 邮件推送给对应人群。

## 技术栈

| 层 | 技术 |
|----|------|
| 后端 | Express + TypeScript + better-sqlite3 + axios + cheerio + Playwright |
| AI | OpenAI 兼容 API（DeepSeek / Ollama / GPT 等） |
| 邮件 | nodemailer（SMTP SSL / STARTTLS） |
| 定时 | node-cron |
| 日志 | winston + winston-daily-rotate-file（日轮转，30 天保留） |
| 前端 | Vue 3 + Element Plus + Pinia + Vue Router + Vite |
| 数据库 | SQLite（WAL 模式） |

## 前置要求

- Node.js ≥ 22
- npm ≥ 10
- Playwright Chromium（用于反爬回退）

## 快速开始

```bash
# 1. 克隆项目
git clone <repo-url>
cd zbs_nodejs

# 2. 安装依赖
npm install
npm install --prefix server
npm install --prefix client

# 3. 安装 Playwright Chromium（反爬回退用，首次约 300MB）
npx playwright install chromium

# 4. （可选）创建 .env 配置文件
cp .env.example .env
# 默认 PORT=3000，无需修改即可运行

# 5. 启动开发服务器
npm run dev
```

访问 `http://localhost:5173`，即可进入操作界面。

## 配置说明

所有业务配置通过 Web UI 完成，无需手动编辑文件：

| 页面 | 配置项 |
|------|--------|
| 频道配置 | 添加爬取源（名称、URL、解析规则），支持立即执行调试 |
| 邮件组管理 | 创建邮件组、关联频道、为每个关联配置包含词/排除词 |
| AI 配置 | API 地址、API 密钥、模型、系统提示词、实时测试 |
| 邮件配置 | SMTP 主机、端口、用户名、密码、SSL/STARTTLS、测试发送 |
| 系统配置 | 每日执行时间、跳过周末、最大翻页数、过期天数、爬取延迟、全局执行 |
| 历史数据 | 查看/搜索/删除爬取结果、复制 URL、清理过期记录 |

## 生产部署

### 方案 A：构建后启动

```bash
# 构建前端
npm run build

# 生产模式运行（Express 托管静态文件）
NODE_ENV=production npx tsx server/src/index.ts
```

需要在 `server/src/index.ts` 中添加静态文件托管：

```typescript
import path from 'path';
app.use(express.static(path.join(__dirname, '../../client/dist')));
```

### 方案 B：PM2 守护

```bash
npm run build
pm2 start server/src/index.ts --name zbs --interpreter npx -- tsx
pm2 save
pm2 startup
```

## 项目结构

```
zbs_nodejs/
├── shared/
│   └── fields.ts              # 前后端共享字段定义（单点真相源）
├── server/
│   ├── src/
│   │   ├── index.ts           # Express 入口 + cron 定时调度
│   │   ├── config.ts          # 路径/端口配置
│   │   ├── logger.ts          # Winston 日志（日轮转 + SSE Transport）
│   │   ├── ai/
│   │   │   └── extractor.ts   # AI 结构化提取（OpenAI 兼容 API）
│   │   ├── crawler/
│   │   │   ├── engine.ts      # 爬取编排器（三种模式 + 邮件分发）
│   │   │   ├── fetcher.ts     # HTTP 层（axios + Playwright 回退）
│   │   │   ├── filter.ts      # 包含词/排除词匹配
│   │   │   ├── dedup.ts       # URL + 标题/日期两步去重
│   │   │   └── rules/         # 网站解析规则（CITIC / CCGP / CEB）
│   │   ├── db/
│   │   │   ├── connection.ts  # better-sqlite3 连接（WAL 模式）
│   │   │   └── schema.ts      # 建表 + 默认配置
│   │   ├── mail/
│   │   │   ├── builder.ts     # HTML 邮件构建
│   │   │   └── sender.ts      # SMTP 发送（nodemailer）
│   │   └── routes/
│   │       └── index.ts       # REST API（channels / groups / config / AI / email / crawl / history / SSE）
│   └── test/                  # 测试文件
├── client/
│   ├── src/
│   │   ├── api/index.ts       # 后端 API 调用封装
│   │   ├── router/index.ts    # Vue Router 路由配置
│   │   ├── views/             # 6 个操作页面 + 首页
│   │   └── App.vue            # 根组件（侧栏布局 + 底部日志窗格）
│   └── dist/                  # 构建产物（`npm run build` 生成）
├── docs/                      # 实现计划 / ADR / 审计报告
├── .env.example               # 环境变量模板
└── spec.md                    # 原始需求规范
```

## 可用命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | 并行启动前后端开发服务器 |
| `npm run dev:server` | 仅启动后端（http://localhost:3000） |
| `npm run dev:client` | 仅启动前端（http://localhost:5173） |
| `npm test` | 运行后端测试 |
| `npm run build` | TypeScript 类型检查 + Vite 构建前端 |
| `npm run lint` | ESLint 代码检查 |
| `npm run format` | Prettier 代码格式化 |

## 常见问题

**Playwright 首次启动慢 / 报错？**

Playwright 需要下载 Chromium 浏览器（约 300MB）。运行 `npx playwright install chromium` 完成安装。在无 GUI 的 Linux 服务器上可能需要额外安装系统依赖：`npx playwright install-deps chromium`。

**爬取失败 / 无结果？**

目标网站可能已改版导致解析规则失效。检查 Web UI 底部的实时日志窗格查看具体错误信息。也可以先用"频道配置"页的"执行"按钮单独测试某个频道。

**端口被占用？**

修改 `.env` 文件中的 `PORT` 变量（默认 3000），或直接删除 `.env` 使用默认值。

**数据库文件在哪里？**

SQLite 数据库文件位于 `server/data/zbs.db`。可直接用 SQLite 客户端查看（如 `sqlite3 server/data/zbs.db`），注意 WAL 模式下有 `-wal` 和 `-shm` 伴生文件，属正常现象。

**AI 提取失败怎么办？**

AI 提取失败时会走降级发送：缺失的字段在邮件中留空显示，不会阻断整个流程。检查 AI 配置页保存的 API 地址和密钥是否正确，使用"测试提取"功能验证连通性。

**如何备份数据？**

关闭服务后，直接复制 `server/data/zbs.db*` 三件套（主文件 + WAL + SHM）即可。恢复时将备份文件放回原路径。

**爬虫占用内存过高？**

Playwright Chromium 是主要内存消耗（约 200MB）。只在 axios 请求失败时才会启动，大部分正常爬取不经过 Playwright。
