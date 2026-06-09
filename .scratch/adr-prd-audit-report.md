# ADR 与 PRD/计划文档 审计报告

**审计日期：** 2026-06-09
**审计范围：** `docs/adr/`（2 份 ADR）、`docs/superpowers/plans/`（6 份计划文档）、`CONTEXT.md`、`spec.md`
**对照基准：** 项目当前代码实现状态（`server/src/`、`client/src/`、`server/package.json`）

---

## 一、文档概览

| 编号 | 文件 | 类型 | 摘要 |
|------|------|------|------|
| ADR-0001 | `0001-nodejs-web-instead-of-python-pyqt6.md` | 架构决策 | 放弃原始 spec.md 中的 Python + PyQt6 桌面方案，选定 Node.js + Express + Vue 3 Web 架构 |
| ADR-0002 | `0002-crawlee-migration.md` | 架构决策 | 将自建 HTTP 爬虫层（fetcher.ts + engine.ts）迁移至 Crawlee 框架，引入双 Crawlee 实例架构 |
| Phase 1 | `phase-1-foundation.md` | 实现计划 | TypeScript monorepo 骨架、SQLite 数据库、Express + Vue 3 壳（1113 行） |
| Phase 2 | `phase-2-crawler-engine.md` | 实现计划 | 爬虫引擎：Fetcher/Fetcher 双通道、4 个网站规则、去重、三种执行模式（1419 行） |
| Phase 3 | `phase-3-ai-email.md` | 实现计划 | AI 结构化提取（OpenAI API）+ SMTP 邮件发送 + 引擎串联（838 行） |
| Phase 4 | `phase-4-frontend.md` | 实现计划 | Vue 3 + Element Plus 全功能前端 6 个页面（791 行） |
| Phase 5 | `phase-5-scheduler-logs-polish.md` | 实现计划 | node-cron 定时调度 + SSE 实时日志 + 收尾（365 行） |
| Patch | `plan-patch.md` | 计划补丁 | 9 项待优化/后续迭代功能（跨域名并行、测试隔离、类型安全等） |
| CONTEXT.md | - | 项目上下文 | 领域模型、核心实体定义、术语规范、歧义决议记录 |
| spec.md | - | 原始需求规范 | 功能需求描述（12 个功能模块）、约束条件 |

---

## 二、质量评估

### 2.1 ADR 结构完整性

| 评估维度 | ADR-0001 | ADR-0002 |
|----------|----------|----------|
| 标题 | 有，清晰 | 有，清晰 |
| 状态（Status） | **缺失** | **缺失** |
| 上下文（Context） | 有，但较简略（1 段） | 有，较详细（含技术痛点分析） |
| 备选方案（Considered Options） | 有（3 个） | 有（3 个） |
| 决策（Decision） | 隐含在选项标注中，**未显式声明** | 隐含在选项标注中，**未显式声明** |
| 后果（Consequences） | 有（3 条） | 有（8 条，详细） |

**评分：** ADR-0001 结构完整度 60%；ADR-0002 结构完整度 75%。

两份 ADR 均缺少标准 ADR 格式中的 **Status** 字段（如 Proposed / Accepted / Superseded / Deprecated），这对追踪决策生命周期非常重要。此外，两者都没有用明确的 "Decision:" 段落声明最终决策，而是通过在备选方案后标注"（选定方案）"来隐含表达。

### 2.2 内容清晰度

| 文档 | 清晰度 | 备注 |
|------|--------|------|
| ADR-0001 | 中等 | 上下文较简略，未解释为何排除"Python + FastAPI + Vue 3"方案的详细理由 |
| ADR-0002 | 高 | 技术痛点描述具体（无重试、无持久化队列、无并发控制），后果列举详尽 |
| Phase 1-5 | 高 | 每个 Task 有明确的文件列表、代码模板、验证步骤和预期结果 |
| plan-patch | 高 | 按优先级分层（高/中/低），每项有现状-目标-方案结构 |
| CONTEXT.md | 高 | 领域模型描述精确，含术语规范和歧义决议，示例对话有助理解 |
| spec.md | 中等 | 作为原始需求文档，部分描述存在歧义（已在 CONTEXT.md 中修正） |

### 2.3 技术合理性

**合理的决策：**
- Node.js + Express + Vue 3 选型对于 Web 爬虫管理系统是成熟且合理的技术栈
- better-sqlite3（WAL 模式）适合单机部署的中小型应用
- Crawlee 替代自建 HTTP 层的决策有充分的技术理由
- 双 Crawlee 实例（listCrawler + detailCrawler）架构设计合理

**值得关注的技术点：**
- Phase 2 计划中的 Fetcher 设计为每次 `executeCrawl()` 创建 Playwright browser 实例，plan-patch 已标记为待优化项（P-01），但当前代码仍保持此模式
- Phase 5 的 cron 调度采用每分钟检查字符串匹配方式，虽然简单但精度有限（秒级漂移可能导致跳过）

---

## 三、一致性检查

### 3.1 ADR 之间的一致性

| 检查项 | 结果 | 说明 |
|--------|------|------|
| 技术栈一致性 | 一致 | ADR-0001 选定 Node.js 栈，ADR-0002 在此基础上进化爬虫层 |
| 架构演进一致性 | **存在张力** | ADR-0002 规划了 Crawlee 迁移，但 Phase 1-5 计划全部基于自建 Fetcher 架构编写，两者存在时间线冲突 |

### 3.2 PRD/计划 与 ADR 的对齐

| 检查项 | 结果 | 详细说明 |
|--------|------|----------|
| ADR-0001 与 Phase 1-5 | **对齐** | 所有计划均基于 Node.js + Express + Vue 3 |
| ADR-0002 与 Phase 1-5 | **严重不对齐** | ADR-0002 描述了 Crawlee 迁移方案，但 Phase 2 计划完全基于自建 Fetcher 编写。当前代码也未引入 Crawlee（`server/package.json` 中无 crawlee 依赖）。ADR-0002 处于"已记录但未执行"状态 |
| ADR-0002 提到的 CrawlConfig.vue | **未实现** | ADR-0002 后果中提到新增 `client/src/views/CrawlConfig.vue` 爬虫配置页面，但 Phase 4 的前端页面列表和当前代码中均无此文件 |
| ADR-0002 提到的 CloakBrowser | **未实现** | ADR-0002 描述了 CloakBrowser 降级层，当前代码中不存在 |
| ADR-0002 提到的 schema 新增配置 | **未实现** | ADR-0002 说新增 6 个配置默认值（`crawl_max_concurrency` 等），当前 `schema.ts` 仍使用 Phase 1 的 16 个默认值，无 Crawlee 相关配置 |

### 3.3 计划与项目现状的匹配

| 检查项 | 结果 | 详细说明 |
|--------|------|----------|
| Phase 1 实现 | **已实现，有优化** | 当前代码超出 Phase 1 计划：引入 `dotenv`、`CONFIG_KEYS` 常量、`config-helper.ts` 辅助模块，`schema.ts` 使用 `CONFIG_KEYS` 枚举而非硬编码字符串，AI 默认 URL 改为 deepseek |
| Phase 2 实现 | **已实现** | `engine.ts`、`fetcher.ts`、`filter.ts`、`dedup.ts` 和 4 个规则文件均已存在，架构与计划基本一致 |
| Phase 3 实现 | **已实现** | `ai/extractor.ts`、`mail/builder.ts`、`mail/sender.ts` 均已存在，engine.ts 中的 AI 提取和 `dispatchToGroups` 已接入 |
| Phase 4 实现 | **已实现** | `api/index.ts` 和 6 个 Vue 页面均已存在 |
| Phase 5 实现 | **已实现，有增强** | `index.ts` 包含 cron 调度、生产模式静态文件服务、graceful shutdown、uncaughtException 处理，超出计划预期 |
| spec.md 功能覆盖 | **大部分覆盖** | 12 个功能模块中，1-10、12 均有对应实现 |
| spec.md PyQt6 引用 | **已过时** | spec.md 第 6 行仍写着"提供 PyQt6 桌面 GUI"，与 ADR-0001 决策矛盾 |

### 3.4 CONTEXT.md 与代码的一致性

| 检查项 | 结果 | 说明 |
|--------|------|------|
| Crawlee 架构描述 | **与代码不符** | CONTEXT.md 描述了 listCrawler/detailCrawler/CloakBrowser 三层架构，但当前代码仍使用自建 Fetcher 单实例模式 |
| 领域模型 | **一致** | 频道、邮件组、解析规则、包含词/排除词等核心实体定义与代码 schema 完全匹配 |
| 术语规范 | **一致** | 代码中统一使用"招投标信息"而非"公告" |

---

## 四、风险与问题

### 4.1 严重问题

| 编号 | 问题 | 风险等级 | 说明 |
|------|------|----------|------|
| R-01 | ADR-0002（Crawlee 迁移）处于"幽灵状态" | **高** | ADR 已记录但既未实施也未标记为"已废弃"或"待实施"，CONTEXT.md 基于 Crawlee 架构描述但代码未实现。新开发者会被误导 |
| R-02 | spec.md 与 ADR-0001 矛盾未修正 | **中** | spec.md 仍提及 PyQt6 桌面 GUI，虽然 CONTEXT.md 有歧义标记，但 spec.md 本身未更新 |

### 4.2 中等问题

| 编号 | 问题 | 风险等级 | 说明 |
|------|------|----------|------|
| R-03 | ADR 缺少 Status 字段 | **中** | 两份 ADR 都没有状态标记，无法区分"提案中"/"已采纳"/"已废弃" |
| R-04 | Phase 2 计划与实际实现的 Fetcher 架构偏差 | **中** | 计划中的代码模板与实际实现有细节差异，但不影响功能 |
| R-05 | plan-patch 中的高优先级项未跟进 | **中** | "跨域名并行爬取"和"测试隔离"标记为高优先级但当前代码仍未实现 |
| R-06 | 计划文档过于冗长且包含完整代码 | **中** | Phase 1-4 超过 700-1400 行，随着代码演进，文档中的代码与实际代码会持续偏离 |
| R-07 | Phase 5 的 SSE 日志实现状态不明确 | **中** | Phase 5 计划描述了 `SseTransport` 和 `/api/logs/stream` 端点，需确认是否已实现 |

### 4.3 低风险/建议性问题

| 编号 | 问题 | 风险等级 | 说明 |
|------|------|----------|------|
| R-08 | Phase 1 计划中 AI 默认 URL 为 OpenAI，实际改为 DeepSeek | **低** | 合理的实现调整，但计划文档未同步更新 |
| R-09 | ADR-0001 缺少排除"Python + FastAPI"方案的详细理由 | **低** | 仅列出了选项但未解释为何不选 Python 后端 |
| R-10 | config-helper.ts 为计划外新增模块 | **低** | 属于良性增强，各计划文档未提及 |

---

## 五、改进建议

### 5.1 立即处理（高优先级）

1. **明确 ADR-0002 的状态**
   - 如果 Crawlee 迁移仍计划执行：添加 `Status: Accepted (pending implementation)`，并在 CONTEXT.md 中标注"以下架构描述为规划目标，当前代码尚未迁移"
   - 如果已放弃 Crawlee 迁移：将 Status 改为 `Superseded` 或 `Rejected`，更新 CONTEXT.md 中的 Crawlee 相关描述
   - **建议：** 鉴于项目已有完整可用的自建 Fetcher 实现，且 Crawlee 引入会增加较大依赖复杂度，建议短期内标记为 "Deferred"（延后），待自建方案遇到实际瓶颈时再重新评估

2. **更新 CONTEXT.md 的架构描述**
   - 当前 CONTEXT.md 描述的是 Crawlee 三层架构（listCrawler/detailCrawler/CloakBrowser），但实际代码使用自建 Fetcher。应更新为反映当前实际架构

3. **为两份 ADR 添加标准字段**
   - 添加 `Status:` 字段（Proposed / Accepted / Superseded / Deferred）
   - 添加 `Date:` 字段记录决策日期
   - 添加显式的 `## Decision` 段落

### 5.2 短期处理（中优先级）

4. **更新 spec.md 的过时引用**
   - 将 "提供 PyQt6 桌面 GUI" 修改为 "提供 Web UI（Express + Vue 3）"
   - 或者在 spec.md 顶部添加废弃声明，指向 ADR-0001

5. **为 Phase 2 计划添加 Crawlee 迁移备注**
   - 在 Phase 2 文档开头添加说明：本计划基于自建 Fetcher 架构实现，Crawlee 迁移方案见 ADR-0002

6. **处理 plan-patch 高优先级项**
   - "跨域名并行爬取"（SPEC-01）：spec.md 明确要求"不同域名可并行"，当前串行实现不符合需求规范，建议优先实现
   - "测试隔离"（TEST-02）：使用内存数据库隔离测试，减少测试间的副作用

7. **精简计划文档或标记为"已实现"**
   - Phase 1-5 已全部实现，建议在每份计划文档顶部添加 `Status: Implemented` 标记
   - 考虑将计划文档中的完整代码替换为代码引用（文件路径），避免文档与代码持续偏离

### 5.3 长期处理（低优先级）

8. **建立 ADR 模板规范**
   - 推荐采用 Michael Nygard 格式或 ADR GitHub 模板，包含：Title、Status、Context、Decision、Consequences 五个标准段落

9. **spec.md 的包含词歧义彻底解决**
   - spec.md "包含词为空时过滤所有公告" 与 CONTEXT.md 的决议"空包含词 = 该邮件组-频道关联不生效"矛盾。CONTEXT.md 已做决议但 spec.md 未更新

10. **考虑为 ADR-0001 补充排除理由**
    - 补充为何不选 "Python + FastAPI + Vue 3" 方案的具体理由（如团队 Node.js 技术栈熟练度、前后端统一 TypeScript 的类型安全优势等）

---

## 六、总结

### 整体评价

项目的文档体系在同类项目中属于**中上水平**。拥有 ADR、CONTEXT.md（领域模型）、spec.md（需求规范）和详细的分阶段实现计划，体现了良好的工程实践意识。Phase 1-5 计划的可执行性很强（逐步验证、测试驱动），且当前代码实现质量高于计划文档中的代码模板。

### 核心问题

最突出的问题是 **ADR-0002（Crawlee 迁移）与项目实际状态的严重脱节**：ADR 已记录、CONTEXT.md 据此描述架构、但代码未实现且无明确的状态标记。这形成了一个"幽灵架构"——文档描述的系统与实际运行的系统不一致，对新成员和后续维护者构成误导风险。

### 建议优先行动

1. 明确 ADR-0002 状态并同步更新 CONTEXT.md（30 分钟内可完成）
2. 为两份 ADR 补充 Status 字段（15 分钟内可完成）
3. 更新 spec.md 过时引用（10 分钟内可完成）
