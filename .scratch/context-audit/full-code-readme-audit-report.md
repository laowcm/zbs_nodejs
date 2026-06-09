# 全面代码与 README 审计报告

**审计日期**：2026-05-31
**审计范围**：项目全部源代码（server/client/shared）、配置文件、测试文件、README.md
**项目阶段**：Phase 2 已实现（爬虫引擎 + AI + 邮件 + 前端 + 定时调度）

---

## 审计概要

| 风险等级 | 代码审计 | README 审计 | 合计 |
|----------|----------|-------------|------|
| 高 | 4 | 0 | 4 |
| 中 | 14 | 3 | 17 |
| 低 | 11 | 4 | 15 |
| **总计** | **29** | **7** | **36** |

---

## 第一部分：代码审计

---

### 1. 安全性

#### 【高】S-01：API 无任何认证/授权机制
- **位置**: `server/src/routes/index.ts`
- **问题**: 所有 REST API 端点完全开放，无任何身份验证。任何人只要能访问端口 3000 就可以触发爬取、修改配置（含 AI API Key、SMTP 密码）、删除数据。
- **建议**: 至少增加基本认证（Basic Auth）或 Token 认证中间件。生产环境务必限制网络访问。

#### 【高】S-02：CORS 配置过于宽松
- **位置**: `server/src/index.ts:15` — `app.use(cors())`
- **问题**: `cors()` 默认允许所有来源。生产环境下任何恶意网站都可以跨域调用后端 API。
- **建议**: 配置 `cors({ origin: ['http://localhost:5173', 'http://localhost:3000'] })`，生产环境限定具体域名。

#### 【高】S-03：敏感信息明文存储在数据库
- **位置**: `server/src/db/schema.ts:78,84` — AI_API_KEY、SMTP_PASS 以明文存入 config 表
- **问题**: API 密钥和 SMTP 密码以纯文本存储在 SQLite 数据库中。数据库文件可被任何有文件系统访问权限的人读取。
- **建议**: 加密存储敏感配置，或改为从环境变量读取敏感凭据。

#### 【高】S-04：AI API Key 通过 GET /api/config 接口泄露
- **位置**: `server/src/routes/index.ts:277-285`
- **问题**: `GET /api/config` 返回所有配置项，包括 `ai_api_key` 和 `smtp_pass` 的明文值。
- **建议**: 对敏感字段做脱敏处理（如只显示后4位），或拆分为非敏感/敏感配置接口。

#### 【中】S-05：请求体无输入验证
- **位置**: `server/src/routes/index.ts` 全文
- **问题**: 所有 POST/PUT 路由直接使用 `req.body` 中的值，未做类型、长度、格式验证。
- **建议**: 引入 `zod` 或 `joi` 做请求体校验，至少对必填字段做非空检查。

#### 【中】S-06：测试邮件可被滥用为邮件中继
- **位置**: `server/src/routes/index.ts:358-371`
- **问题**: `POST /api/email/test` 允许指定任意收件人地址，无速率限制。
- **建议**: 限制测试邮件只能发到配置的管理员邮箱，或增加速率限制。

#### 【低】S-07：sendTestEmail 中存在 XSS 风险
- **位置**: `server/src/mail/sender.ts:95` — `html: \`<p>${body}</p>\``
- **问题**: 测试邮件的 body 直接拼接进 HTML，未做转义。
- **建议**: 使用 builder.ts 中已有的 `escapeHtml` 函数处理。

---

### 2. 错误处理

#### 【中】E-01：全局错误中间件未记录 stack trace
- **位置**: `server/src/index.ts:19-22`
- **问题**: 错误中间件只记录 `err.message` 但未记录 `err.stack`，不利于排查。
- **建议**: `logger.error(\`Unhandled error: ${err.message}\n${err.stack}\`)`

#### 【中】E-02：路由中大量 `as any` 类型断言
- **位置**: `server/src/routes/index.ts:28,32,50,54,71,75`
- **问题**: 多处使用 `as any` 绕过类型检查。
- **建议**: 统一使用精确类型断言或定义辅助函数 `getConfigValue(db, key)`。

#### 【中】E-03：cron 回调中配置查询重复代码严重
- **位置**: `server/src/index.ts:33-70` 和 `server/src/routes/index.ts:26-35,49-56,71-78`
- **问题**: 从 config 表读取 `max_pages` 和 `search_interval_sec` 的逻辑在 4 处完全重复。
- **建议**: 提取公共函数 `getCrawlConfig(db): CrawlOptions`。

#### 【低】E-04：Playwright context 未在 finally 中关闭
- **位置**: `server/src/crawler/fetcher.ts:81-89`
- **问题**: `fetchPlaywright` 中 `context.close()` 不在 `finally` 块中，异常时 context 会泄露。
- **建议**: 移至 `finally` 块。

#### 【低】E-05：ceb.ts extractContent 中 script 已被移除后又遍历
- **位置**: `server/src/crawler/rules/ceb.ts:78-80`
- **问题**: 第78行已 `$('script, style').remove()`，第80行 `$('script').toArray()` 永远返回空数组，后续逻辑为死代码。
- **建议**: 在 remove 之前执行提取逻辑。

---

### 3. 性能

#### 【中】P-01：每次爬取都启动/关闭 Playwright 浏览器
- **位置**: `server/src/crawler/fetcher.ts:103-111`
- **问题**: `createFetcher()` 每次调用都 `chromium.launch()`，启动开销显著（2-5 秒 + 200MB 内存）。
- **建议**: 改为懒加载模式，仅在 axios 首次失败时启动。

#### 【中】P-02：批量删除逐条发请求
- **位置**: `client/src/views/History.vue:70-72`
- **问题**: `deleteSelected` 用 `for...of` 循环逐条调用 API。
- **建议**: 增加批量删除 API `DELETE /api/bidding-info/batch`，接受 ID 数组。

#### 【低】P-03：insert 语句未使用事务批量提交
- **位置**: `server/src/crawler/engine.ts:129-178`
- **问题**: 每条 bidding_info 的插入和 AI 字段更新都是独立 SQL 语句，未包裹事务。
- **建议**: 使用 `db.transaction()` 包裹批量操作。

#### 【低】P-04：SSE 日志回调同步执行
- **位置**: `server/src/logger.ts:24`
- **问题**: 所有 SSE 客户端回调同步执行，网络慢的客户端可能阻塞其他客户端。
- **建议**: 当前规模问题不大，可在 `res.write` 时检查返回值做背压处理。

---

### 4. 类型安全

#### 【中】T-01：客户端 API 层大量使用 `unknown`
- **位置**: `client/src/api/index.ts` 全文
- **问题**: 几乎所有 API 方法的参数和返回值使用 `unknown` 类型，失去 TypeScript 类型保护的意义。
- **建议**: 在 `shared/` 中定义完整的数据类型接口（Channel, EmailGroup, BiddingInfo 等），前后端共用。

#### 【中】T-02：Vue 组件中使用 `Record<string, unknown>` 替代类型
- **位置**: 所有 Vue 视图文件
- **问题**: 所有组件用 `Record<string, unknown>[]` 代替明确数据类型，然后用 `as number`/`as string` 强制转换。
- **建议**: 定义明确的接口类型并共享。

#### 【低】T-03：CrawlOptions 在两个地方重复定义
- **位置**: `server/src/crawler/engine.ts:24-27` 和 `server/src/crawler/rules/types.ts:9-12`
- **问题**: 同一接口定义了两份。
- **建议**: 统一为一份，从 types.ts 导出。

---

### 5. 代码质量

#### 【中】Q-01：`delay` 函数在 citic.ts 和 ccgp.ts 中重复定义
- **位置**: `citic.ts:76-79` 和 `ccgp.ts:92-95`
- **建议**: 提取到公共模块。

#### 【中】Q-02：`__dirname` 计算逻辑在 config.ts 和 logger.ts 中重复
- **位置**: `config.ts:4` 和 `logger.ts:7`
- **建议**: logger.ts 应直接引用 `config.logDir`。

#### 【低】Q-03：Pinia 引入但未使用
- **位置**: `client/src/main.ts:2,10`
- **建议**: 如暂不需要，移除以减少包体积。

#### 【低】Q-04：ccgp_search.ts 中 searchDelay 硬编码
- **位置**: `server/src/crawler/rules/ccgp_search.ts:106-108`
- **问题**: `getSearchDelay()` 中 `base = 5` 硬编码，未使用 `options.searchIntervalSec`。
- **建议**: 使用传入参数替代硬编码。

#### 【低】Q-05：detectRule 基于 URL 匹配，忽略了频道的 parse_rule 字段
- **位置**: `server/src/crawler/rules/types.ts:47-53`
- **问题**: engine.ts 调用 `detectRule(ch.url)` 而忽略了 `ch.parse_rule`。
- **建议**: 优先使用 `ch.parse_rule`，`detectRule` 仅作为 fallback。

---

### 6. 测试质量

#### 【中】TEST-01：测试覆盖范围有限
- **已覆盖**: config（3）、db schema（5）、dedup（3）、filter（7）、health API（1）
- **未覆盖**: routes（除 health 外）、crawler engine、fetcher、AI extractor、mail、所有爬虫规则
- **建议**: 至少为 routes 核心 CRUD 和 mail builder 增加测试。

#### 【中】TEST-02：测试共享同一数据库连接，互相干扰
- **位置**: `db.test.ts`、`dedup.test.ts`
- **问题**: 测试之间存在隐式依赖和执行顺序耦合。
- **建议**: 每个测试文件使用独立的内存数据库（`:memory:`）。

#### 【低】TEST-03：health.test.ts 导入 server 会启动完整应用
- **位置**: `server/test/health.test.ts:3`
- **问题**: `import { server }` 会执行 initSchema、启动 cron 和 HTTP 监听。
- **建议**: 分离 app 创建和 server.listen，测试中用 supertest。

#### 【低】TEST-04：`p-limit` 依赖声明但代码中未使用
- **位置**: `server/package.json:20`
- **建议**: `npm uninstall p-limit` 移除。

---

### 7. 依赖管理

#### 【中】D-01：根目录与子项目 TypeScript 版本不一致
- **位置**: 根 `^5.7.0`；client `~5.7.0`
- **建议**: 统一版本约束。

#### 【低】D-02：`@types/node-cron` 版本可能不匹配
- **问题**: node-cron v4 可能自带类型定义，与 v3 类型包不兼容。
- **建议**: 检查确认。

#### 【低】D-03：`winston-transport` 未单独声明为依赖
- **位置**: `server/src/logger.ts:2` — `import Transport from 'winston-transport'`
- **问题**: 作为传递依赖使用，不可靠。
- **建议**: 显式添加到 dependencies。

---

### 8. 配置管理

#### 【中】C-01：生产部署需手动修改源码
- **位置**: README.md 生产部署章节
- **问题**: 要求用户手动添加 `express.static` 代码到 index.ts。
- **建议**: 在代码中根据 `NODE_ENV` 条件添加静态文件托管。

#### 【低】C-02：.env.example 只有 PORT 一个变量
- **建议**: 加注释说明"其他配置通过 Web UI 管理"。

---

### 9. 与 spec.md 的一致性

#### 【中】SPEC-01：spec 要求"不同域名可并行"未实现
- **位置**: `server/src/crawler/engine.ts:111-191`
- **问题**: engine.ts 中所有 domain 用 `for...of` 串行处理。
- **建议**: 使用 `Promise.all` + `p-limit` 实现并行。

#### 【低】SPEC-02：spec.md 第11节缺失
- **问题**: 章节编号从 10 跳到 12。
- **建议**: 修正编号或补充。

---

## 第二部分：README.md 审计

### 评估总览

| 维度 | 评分 | 说明 |
|------|------|------|
| 完整性 | 良好 | 涵盖技术栈、前置要求、快速开始、配置、部署、项目结构、命令、FAQ |
| 准确性 | 良好 | 描述与实际功能基本一致 |
| 可读性 | 优秀 | 结构清晰，表格和代码块格式规范 |
| 实用性 | 良好 | 新用户可按步骤快速启动 |
| 与 spec.md 一致性 | 中等 | 存在个别不一致 |

### 具体发现

#### 【中】R-01：Node.js 版本要求可能过于严格
- **位置**: README.md 第19行 — "Node.js >= 22"
- **问题**: 实际依赖未强制要求 22，可能 >= 18 即可运行。
- **建议**: 实测确认最低版本要求。

#### 【中】R-02：生产部署需改源码
- **位置**: README.md 第73-78行
- **建议**: 在代码中内置生产模式静态文件托管，简化部署步骤。

#### 【中】R-03：缺少数据库备份/迁移说明
- **建议**: 增加"数据管理"章节，说明备份 `server/data/zbs.db` 即可。

#### 【低】R-04：缺少贡献指南和许可证信息
- **建议**: 如开源项目需补充；内部项目可忽略。

#### 【低】R-05：shared/ 模块引用方式未说明
- **建议**: 补充 shared 被前后端引用的路径说明。

#### 【低】R-06：未提及 AGENTS.md 和 CONTEXT.md
- **建议**: 在文档章节补充提及。

#### 【低】R-07：FAQ 可扩展
- **建议**: 增加常见问题如"数据库锁"、"AI 提取失败怎么办"等。

---

## 优先修复建议（Top 10）

| 优先级 | 编号 | 问题 | 建议 |
|--------|------|------|------|
| 1 | S-01/S-02 | API 无认证 + CORS 全开放 | 增加 Token 认证中间件和 CORS 白名单 |
| 2 | S-04 | 配置接口泄露敏感信息 | 对 api_key/smtp_pass 做脱敏返回 |
| 3 | S-05 | 请求体无输入验证 | 引入 zod 做 schema 验证 |
| 4 | E-03 | 配置查询重复代码 | 提取 `getCrawlConfig()` 公共函数 |
| 5 | T-01/T-02 | 前后端类型定义缺失 | 在 shared/ 中定义完整接口 |
| 6 | SPEC-01 | 不同域名未并行爬取 | p-limit + Promise.all 实现 |
| 7 | P-01 | Playwright 每次启动开销大 | 改为懒加载/实例池 |
| 8 | TEST-02 | 测试隔离不足 | 使用独立内存数据库 |
| 9 | Q-05 | detectRule 忽略 parse_rule 字段 | 优先使用频道自身配置 |
| 10 | R-02 | 生产部署需改源码 | 内置 NODE_ENV 条件静态托管 |

---

## 总体评价

**代码评分：7.5 / 10**

**优点**：
- 项目已从 Phase 1 骨架发展到功能基本完整的应用
- 全局错误处理中间件已添加（Phase 1 审计的 H1 问题已修复）
- 爬虫引擎、AI 提取、邮件发送、定时调度均已实现
- 代码结构清晰，模块划分合理
- 数据库约束和去重机制完善

**主要不足**：
- 安全机制仍然薄弱（无认证、敏感信息暴露）
- 类型安全在前端层面缺失严重
- 代码重复较多（配置查询、delay 函数、__dirname 计算）
- 测试覆盖不足，且测试间存在耦合
- p-limit 已安装但并行爬取未实现

**README 评分：8 / 10** — 结构完善、可读性高，少数部署说明和版本要求需完善。
