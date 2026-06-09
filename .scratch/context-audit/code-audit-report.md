# 代码审计报告：zbs_nodejs 项目

**审计日期**：2026-05-31
**审计范围**：项目全部源代码、配置文件、测试文件、文档
**项目阶段**：Phase 1（基础架构），大部分业务功能尚未实现
**运行环境**：Node.js v24.14.0, TypeScript 5.x, Express 4, Vue 3.5

---

## 一、审计概要

本项目是一个招投标信息爬虫 Web 应用，采用 TypeScript monorepo 结构（`server/` + `client/` + `shared/`）。当前处于 Phase 1 基础架构阶段，服务端仅有健康检查接口，前端 7 个页面中 6 个为占位符。项目整体代码规范良好，架构设计合理，但存在若干安全、错误处理和工程实践方面的问题需要在后续开发中解决。

**风险统计**：

| 风险等级 | 数量 |
|---------|------|
| 高 | 4 |
| 中 | 7 |
| 低 | 6 |

---

## 二、各维度详细发现

### 1. 项目结构与架构

**评价：良好**

| 发现 | 风险 | 说明 |
|------|------|------|
| monorepo 分层清晰 | -- | `server/`、`client/`、`shared/` 三层分离，各自有独立的 `package.json` 和 `tsconfig.json`，通过根 `tsconfig.base.json` 共享编译选项 |
| shared 单点真相源模式 | -- | `shared/fields.ts` 借鉴 Python 版 `publication.py`，前后端共用字段定义，设计优秀 |
| 路由采用 Hash 模式 | 低 | `client/src/router/index.ts` 第 42 行使用 `createWebHashHistory()`。桌面应用场景下合理，但若未来部署为 Web 服务，需考虑切换为 `createWebHistory()` |
| 未使用 npm workspaces | 低 | 根 `package.json` 未声明 `workspaces`，三个包各自独立安装依赖。当前可工作但无法提升依赖复用效率 |
| server/tsconfig.json rootDir 设为 `".."` | 低 | `server/tsconfig.json` 第 5 行 `rootDir: ".."`，原计划为 `"src"`，改为 `".."` 是为了包含 `shared/`，但这会导致编译输出目录结构含额外层级 |

### 2. 代码质量

**评价：良好（代码量少，规范一致）**

| 发现 | 风险 | 文件与位置 |
|------|------|------------|
| 命名规范一致 | -- | 全项目统一使用 camelCase（变量/函数）和 snake_case（数据库字段），中英文映射清晰 |
| TypeScript strict 模式已开启 | -- | `tsconfig.base.json` 第 6 行 `"strict": true`，类型安全有保障 |
| `__dirname` 重复计算 | 低 | `config.ts` 第 4 行和 `logger.ts` 第 6 行各自独立计算 `__dirname`，`config.ts` 已有 `logDir` 属性但 `logger.ts` 未复用 |
| 文件日志和控制台日志格式不一致 | 低 | `logger.ts` 第 17 行文件用 `level.toUpperCase()`，第 28 行控制台用小写 `level`，虽有意为之但建议统一 |
| `schema.ts` 跨目录引用 | 低 | `server/src/db/schema.ts` 第 3 行 `import { DEFAULT_AI_PROMPT } from '../../../shared/fields.js'`，相对路径较深（3 层），可考虑配置路径别名 |

### 3. 安全性

**评价：需要关注，存在多个高风险项**

| 发现 | 风险 | 文件与位置 | 说明 |
|------|------|------------|------|
| CORS 全开放 | **高** | `server/src/index.ts` 第 11 行 `app.use(cors())` | 未限制任何 origin，任何网站均可跨域调用 API。当前为本地开发可接受，但生产部署前必须配置白名单 |
| 无请求体大小限制 | 中 | `server/src/index.ts` 第 12 行 `app.use(express.json())` | 默认限制 100KB，但若未来接收大文本需要调整，同时需防范超大 payload 攻击 |
| SMTP 密码明文存储 | **高** | `server/src/db/schema.ts` 第 84 行 `['smtp_pass', '']` | SMTP 密码将以明文存入 SQLite `config` 表。建议加密存储或至少标记为敏感字段做脱敏处理 |
| AI API Key 明文存储 | **高** | `server/src/db/schema.ts` 第 78 行 `['ai_api_key', '']` | 同上，API 密钥明文存于数据库，存在泄露风险 |
| 健康检查暴露内部信息 | 中 | `server/src/routes/index.ts` 第 8-16 行 | `/api/health` 对外暴露数据库连接状态和表数量，攻击者可利用此信息进行侦察 |
| 无认证/授权机制 | **高** | 全局 | 所有 API 端点无任何身份验证，任何人都可访问和操作全部数据。作为本地桌面应用可接受，但若部署到网络环境则为严重漏洞 |
| 日志可能泄露数据库路径 | 低 | `server/src/db/connection.ts` 第 17 行 | `logger.info` 输出完整数据库文件路径到日志文件 |

### 4. 错误处理

**评价：不足，需要加强**

| 发现 | 风险 | 文件与位置 |
|------|------|------------|
| 无全局错误处理中间件 | **高** | `server/src/index.ts` -- Express 应用未注册任何错误处理中间件，未捕获的异常将导致默认 HTML 错误页或直接崩溃 |
| 数据库操作无 try-catch | 中 | `server/src/db/schema.ts` 第 5-73 行 -- `initSchema()` 中大量 `db.exec()` 和 `db.prepare().run()` 调用无错误处理，若建表失败将直接抛异常导致进程退出 |
| 健康检查路由无异常处理 | 中 | `server/src/routes/index.ts` 第 6-17 行 -- `getDb()` 调用若失败，未做 try-catch，将返回 500 错误且无有用信息 |
| 无进程级异常捕获 | 中 | `server/src/index.ts` -- 未监听 `process.on('uncaughtException')` 和 `process.on('unhandledRejection')`，异步异常可能导致进程静默退出 |
| 数据库连接无重连机制 | 低 | `server/src/db/connection.ts` -- 单例模式，连接关闭后需手动重新调用 `getDb()`，无自动恢复 |
| `closeDb()` 未在进程退出时自动调用 | 中 | 无 `process.on('SIGTERM')` / `process.on('SIGINT')` 钩子来优雅关闭数据库连接，可能导致 WAL 模式下数据丢失 |

### 5. 性能

**评价：当前代码量不足以全面评估，以下为潜在问题**

| 发现 | 风险 | 文件与位置 |
|------|------|------------|
| `db.exec()` 一次性执行所有建表 SQL | 低 | `server/src/db/schema.ts` 第 8 行 -- 单次 `exec` 包含 6 张表 + 1 个索引，首次启动有轻微开销，但可忽略 |
| `initDefaultConfig` 循环 prepare+run | 低 | `server/src/db/schema.ts` 第 95-100 行 -- 15 次独立 INSERT，可优化为事务批量执行，但数据量小，影响可忽略 |
| Element Plus 全量引入 | 中 | `client/src/main.ts` 第 3-4 行 -- `import ElementPlus from 'element-plus'` 全量导入整个 UI 库，会显著增大打包体积。建议使用按需导入 |
| Pinia 已初始化但未使用 | 低 | `client/src/main.ts` 第 2 行和第 10 行 -- 状态管理已引入但无任何 store 定义，属于预留代码 |

### 6. 依赖管理

**评价：良好**

| 发现 | 风险 | 说明 |
|------|------|------|
| npm audit 0 漏洞 | -- | server 和 client 均无已知安全漏洞 |
| 版本范围合理 | -- | 使用 `^` 语义化版本范围，锁定文件（package-lock.json）已存在 |
| TypeScript 版本不一致 | 低 | 根目录 `^5.7.0`、client `~5.7.0`，建议统一为一致的版本声明 |
| 缺少 ESLint/Prettier | 中 | 全项目无任何 lint 或格式化工具配置，随着代码量增长将难以维护代码风格一致性 |
| devDependencies 与 dependencies 分类正确 | -- | 类型定义和构建工具正确放在 devDependencies |

### 7. 测试覆盖

**评价：基础覆盖，需大幅扩展**

| 维度 | 状态 | 说明 |
|------|------|------|
| 测试文件数 | 3 个 | `config.test.ts`（3 个用例）、`db.test.ts`（5 个用例）、`health.test.ts`（1 个用例） |
| 总测试用例 | 9 个 | 覆盖配置模块、数据库 schema 和 CRUD 约束、健康检查 API |
| 测试框架 | Node.js 内置 `node:test` + `node:assert` | 轻量级，无额外依赖 |
| 前端测试 | **无** | 无任何前端组件测试 |
| 路由测试 | 仅 health | 未来添加 CRUD 路由后需补充测试 |
| 集成测试 | 无 | health.test.ts 启动真实服务器进行测试，属于基础集成测试 |
| 测试隔离 | 中 | `db.test.ts` 在 `before`/`after` 中删除和重建数据库文件，与生产数据库共享路径（`config.dbPath`），若测试运行环境配置不当可能影响生产数据 |

**具体测试质量问题**：

- `server/test/db.test.ts` 第 76-77 行：`INSERT INTO channels` 使用了字符串拼接而非参数化查询，虽然此处无安全风险（硬编码值），但与同文件其他测试使用参数化查询的风格不一致。
- `server/test/health.test.ts` 第 10-12 行：`after` 钩子中同时调用 `server.close()` 和 `closeDb()`，但若与 db.test.ts 并行运行可能产生冲突。

### 8. 配置管理

**评价：良好**

| 发现 | 风险 | 文件与位置 |
|------|------|------------|
| 端口支持环境变量覆盖 | -- | `server/src/config.ts` 第 7 行 `process.env.PORT \|\| '3000'` |
| 数据库路径基于相对位置计算 | -- | `config.ts` 第 8 行，使用 `__dirname` 相对定位，可移植性好 |
| 业务配置存于数据库 config 表 | -- | `schema.ts` 中的 15+ 默认配置项，运行时可通过 UI 修改，设计合理 |
| 无 `.env` 文件支持 | 中 | 未使用 `dotenv` 或类似库加载环境变量。当前仅 `PORT` 支持环境变量 |
| Vite 代理硬编码后端地址 | 低 | `client/vite.config.ts` 第 15 行 `'/api': 'http://localhost:3000'`，后端端口硬编码 |
| `config.ts` 中 `logDir` 属性未被使用 | 低 | `server/src/config.ts` 第 10 行定义了 `logDir`，但 `logger.ts` 自行计算日志目录，未引用此配置 |

---

## 三、风险等级汇总

### 高风险项（4 个）

| 编号 | 问题 | 维度 | 建议 |
|------|------|------|------|
| H1 | 无全局 Express 错误处理中间件 | 错误处理 | 添加 `app.use((err, req, res, next) => {...})` 错误处理中间件，统一返回 JSON 错误响应 |
| H2 | CORS 全开放 | 安全性 | 开发阶段可保留，但需添加注释标记为 TODO，并在生产构建时配置 origin 白名单 |
| H3 | 敏感信息（SMTP 密码、AI API Key）明文存储 | 安全性 | 实现加密存储机制（如 AES 加密），或在读取时解密 |
| H4 | 无认证/授权机制 | 安全性 | 作为本地桌面应用暂可接受，但需在文档中明确标注此限制，并在网络部署前添加认证层 |

### 中风险项（7 个）

| 编号 | 问题 | 维度 | 建议 |
|------|------|------|------|
| M1 | 数据库初始化无 try-catch | 错误处理 | 包裹 `initSchema()` 调用，捕获并记录建表失败异常 |
| M2 | 无进程级异常捕获 | 错误处理 | 添加 `uncaughtException` / `unhandledRejection` 监听器 |
| M3 | 无优雅关闭（SIGTERM/SIGINT） | 错误处理 | 注册信号处理器，在退出前调用 `closeDb()` |
| M4 | 健康检查暴露内部信息 | 安全性 | 在生产环境隐藏或简化 health 端点返回内容 |
| M5 | 缺少 ESLint/Prettier | 依赖管理 | 在根目录添加 ESLint 和 Prettier 配置，统一代码风格 |
| M6 | Element Plus 全量引入 | 性能 | 改用按需导入，可减少约 70% 的前端打包体积 |
| M7 | 无 `.env` 文件支持 | 配置管理 | 引入 `dotenv` 包，支持通过 `.env` 文件管理环境变量 |

### 低风险项（6 个）

| 编号 | 问题 | 维度 | 建议 |
|------|------|------|------|
| L1 | `__dirname` 重复计算 | 代码质量 | `logger.ts` 应复用 `config.ts` 的 `logDir` |
| L2 | `config.ts` 的 `logDir` 未被引用 | 配置管理 | 统一日志目录配置源 |
| L3 | schema.ts 深层相对路径引用 shared | 代码质量 | 可配置 TypeScript path alias |
| L4 | TypeScript 版本声明不一致 | 依赖管理 | 统一根目录和 client 的 TypeScript 版本范围 |
| L5 | 未使用 npm workspaces | 项目结构 | 考虑添加 workspaces 配置 |
| L6 | 测试与生产共享数据库路径 | 测试覆盖 | 使用独立的测试数据库路径或环境变量区分 |

---

## 四、改进建议（按优先级排序）

### 立即处理（Phase 1 收尾）

1. **添加 Express 全局错误处理中间件**：在 `server/src/index.ts` 的路由挂载之后添加错误处理中间件，确保所有未捕获异常返回结构化 JSON 错误而非堆栈信息。
2. **添加进程信号处理**：在 `server/src/index.ts` 中监听 `SIGTERM`/`SIGINT`，优雅关闭数据库连接和 HTTP 服务器。
3. **添加 `unhandledRejection` 监听器**：防止异步异常导致进程静默退出。

### 短期处理（Phase 2 开发期间）

4. **配置 ESLint + Prettier**：在根目录创建统一的 lint 配置，覆盖 server/client/shared。
5. **敏感字段加密**：为 `config` 表中的 `smtp_pass` 和 `ai_api_key` 实现加密存取。
6. **Element Plus 按需导入**：在 `client/src/main.ts` 中改用 `unplugin-vue-components` 自动按需导入。
7. **`logger.ts` 复用 `config.logDir`**：消除日志目录的重复定义。

### 中长期处理（Phase 3-5）

8. **添加认证机制**：至少在 API 层添加简单的 token 验证。
9. **CORS 配置收紧**：根据部署环境配置 origin 白名单。
10. **扩展测试覆盖**：为每个新增路由添加测试，考虑引入前端组件测试。
11. **添加 `.env` 支持**：引入 `dotenv`，提供 `.env.example` 模板。

---

## 五、总体评价

**评分：7.0 / 10**（Phase 1 基础架构阶段）

**优点**：
- Monorepo 结构设计合理，模块边界清晰
- TypeScript strict 模式开启，类型安全有保障
- 数据库 schema 设计规范，外键约束、唯一约束、索引均已就位
- 共享字段定义（`shared/fields.ts`）的单点真相源模式优秀
- 依赖选择合理，无已知安全漏洞
- 日志系统设计完善（日轮转、30天保留）
- 文档体系良好（CONTEXT.md、spec.md、ADR、实现计划）

**主要不足**：
- 错误处理严重缺失（无全局异常处理、无优雅关闭）
- 安全机制为零（无认证、CORS 全开、敏感信息明文）
- 无代码质量工具链（ESLint/Prettier）
- 前端大部分为占位代码（符合当前阶段预期）
- 测试仅覆盖基础模块，缺少边界和异常场景测试

**总结**：作为一个 Phase 1 基础架构阶段的项目，代码质量和架构设计整体良好，技术选型合理。当前最紧迫的改进是在继续开发业务功能之前补齐错误处理和安全基础设施，以避免技术债务在后续阶段积累放大。
