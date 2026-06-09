# ADR 与 PRD/计划文档 审计报告（第二轮）

**审计日期：** 2026-06-09
**审计范围：** `docs/adr/`（2 份 ADR）、`docs/superpowers/plans/`（6 份计划文档）、`CONTEXT.md`、`spec.md`
**对照基准：** 项目当前代码实现状态（`server/src/`、`client/src/`、`server/package.json`）
**上次审计：** `.scratch/adr-prd-audit-report.md`（同日第一轮）

---

## 一、文档概览

| 编号 | 文件 | 类型 | 摘要 | 本轮变化 |
|------|------|------|------|----------|
| ADR-0001 | `0001-nodejs-web-instead-of-python-pyqt6.md` | 架构决策 | 放弃 Python + PyQt6 桌面方案，选定 Node.js + Express + Vue 3 | **新增 Status: Accepted、Date: 2026-05-31、显式 ## Decision 段落** |
| ADR-0002 | `0002-crawlee-migration.md` | 架构决策 | 将自建 HTTP 爬虫层迁移至 Crawlee 框架，引入双实例架构 | **新增 Status: Accepted (pending implementation)、Date: 2026-06-09、显式 ## Decision 段落** |
| Phase 1 | `2026-05-31-phase-1-foundation.md` | 实现计划 | TypeScript monorepo 骨架、SQLite、Express + Vue 3 壳（1115 行） | **新增 Status: Implemented** |
| Phase 2 | `2026-05-31-phase-2-crawler-engine.md` | 实现计划 | 爬虫引擎：Fetcher 双通道、4 个网站规则、去重、三种执行模式（1423 行） | **新增 Status: Implemented；新增 Crawlee 迁移备注说明** |
| Phase 3 | `2026-05-31-phase-3-ai-email.md` | 实现计划 | AI 结构化提取 + SMTP 邮件发送 + 引擎串联（840 行） | **新增 Status: Implemented** |
| Phase 4 | `2026-05-31-phase-4-frontend.md` | 实现计划 | Vue 3 + Element Plus 全功能前端 6 个页面（793 行） | **新增 Status: Implemented** |
| Phase 5 | `2026-05-31-phase-5-scheduler-logs-polish.md` | 实现计划 | node-cron 定时调度 + SSE 实时日志 + 收尾（367 行） | **新增 Status: Implemented** |
| Patch | `2026-05-31-plan-patch.md` | 计划补丁 | 9 项待优化/后续迭代功能 | 无变化 |
| CONTEXT.md | — | 项目上下文 | 领域模型、核心实体、术语规范、歧义决议 | **新增"以下 Crawlee 三层架构为 ADR-0002 规划目标，当前代码尚未迁移"声明** |
| spec.md | — | 原始需求规范 | 功能需求（12 个功能模块）、约束条件 | **新增废弃声明，指向 ADR-0001；"PyQt6 桌面 GUI"改为"Web UI（Express + Vue 3）"** |

**ADR 目录检查：** `docs/adr/` 下无新增文件，仍为 0001 和 0002 两份。

---

## 二、质量评估

### 2.1 ADR 结构完整性（修订后）

| 评估维度 | ADR-0001 | ADR-0002 |
|----------|----------|----------|
| 标题 | 有，清晰 | 有，清晰 |
| 状态（Status） | **已补充：Accepted** | **已补充：Accepted (pending implementation)** |
| 日期（Date） | **已补充：2026-05-31** | **已补充：2026-06-09** |
| 上下文（Context） | 有，较简略（1 段） | 有，较详细（含技术痛点分析） |
| 备选方案（Considered Options） | 有（3 个） | 有（3 个） |
| 决策（Decision） | **已补充显式 ## Decision 段落** | **已补充显式 ## Decision 段落** |
| 后果（Consequences） | 有（3 条） | 有（8 条，详细） |

**修订后评分：** ADR-0001 结构完整度 **85%**（原 60%）；ADR-0002 结构完整度 **95%**（原 75%）。

两份 ADR 均已补充 Status、Date 字段和显式 Decision 段落，符合 Michael Nygard ADR 格式的基本要求。ADR-0002 的 "Accepted (pending implementation)" 状态精准表达了"决策已确认但尚未落地"的语义，消除了上轮审计指出的"幽灵状态"问题。

### 2.2 内容清晰度

| 文档 | 清晰度 | 备注 |
|------|--------|------|
| ADR-0001 | 中等 | 仍未解释为何排除"Python + FastAPI + Vue 3"方案的详细理由（上轮 R-09 未修复） |
| ADR-0002 | 高 | 技术痛点具体、后果列举详尽、Status 语义明确 |
| Phase 1-5 | 高 | 每份已标注 Status: Implemented，消除了"计划是否已落地"的歧义 |
| plan-patch | 高 | 按优先级分层，每项有现状-目标-方案结构 |
| CONTEXT.md | 高 | **新增的 Crawlee 未迁移声明**有效避免了新成员误解 |
| spec.md | 中等偏上 | **新增废弃声明**引导读者至 ADR-0001，但正文仍有过时描述（详见下文） |

### 2.3 技术合理性

与上轮评估一致，无新增技术风险点。补充确认：
- `server/package.json` 中**仍无 crawlee 依赖**，与 ADR-0002 "pending implementation" 状态一致
- `engine.ts` 仍使用自建 Fetcher 串行架构，与 Phase 2 计划和 plan-patch 描述一致
- SSE 日志推送（`SseTransport`、`/api/logs/stream`）已完整实现，Phase 5 计划已落地

---

## 三、一致性检查

### 3.1 ADR 之间的一致性

| 检查项 | 结果 | 说明 |
|--------|------|------|
| 技术栈一致性 | **一致** | ADR-0001 选定 Node.js 栈，ADR-0002 在此基础上进化爬虫层 |
| 架构演进一致性 | **一致（已标注张力）** | ADR-0002 明确标记为 "pending implementation"，Phase 2 计划新增备注指向 ADR-0002，双方关系清晰 |

### 3.2 PRD/计划 与 ADR 的对齐

| 检查项 | 结果 | 详细说明 |
|--------|------|----------|
| ADR-0001 与 Phase 1-5 | **对齐** | 所有计划均基于 Node.js + Express + Vue 3 |
| ADR-0002 与 Phase 2 | **已对齐** | Phase 2 文档第 5 行新增备注："本计划基于自建 Fetcher 架构实现。Crawlee 迁移方案见 ADR-0002，迁移后 engine.ts、fetcher.ts、规则文件等将重写" |
| ADR-0002 提到的 CrawlConfig.vue | **未实现（符合预期）** | ADR-0002 状态为 "pending implementation"，CrawlConfig.vue 属于迁移后才需要的组件，当前不实现是合理的 |
| ADR-0002 提到的 CloakBrowser | **未实现（符合预期）** | 同上，属于迁移规划的一部分 |
| ADR-0002 提到的 schema 新增配置 | **未实现（符合预期）** | `schema.ts` 仍为 16 个默认配置值，无 `crawl_max_concurrency` 等 Crawlee 相关键。在迁移前不需要 |

### 3.3 计划与项目现状的匹配

| 检查项 | 结果 | 详细说明 |
|--------|------|----------|
| Phase 1 实现 | **已实现** | Status: Implemented 标注准确 |
| Phase 2 实现 | **已实现** | Status: Implemented 标注准确；engine.ts、fetcher.ts、filter.ts、dedup.ts 和 4 个规则文件均存在 |
| Phase 3 实现 | **已实现** | ai/extractor.ts、mail/builder.ts、mail/sender.ts 均已存在 |
| Phase 4 实现 | **已实现** | 8 个 Vue 文件均存在（含 LogView.vue，对应 Phase 5 的日志窗格） |
| Phase 5 实现 | **已实现** | cron 调度、SseTransport、graceful shutdown 均已实现 |
| spec.md 功能覆盖 | **大部分覆盖** | 1-10、12 均有对应实现 |

### 3.4 CONTEXT.md 与代码的一致性

| 检查项 | 结果 | 说明 |
|--------|------|------|
| Crawlee 架构描述 | **已标注为规划** | "以下 Crawlee 三层架构为 ADR-0002 规划目标，当前代码尚未迁移"，有效消除了上轮 R-01 指出的误导风险 |
| 领域模型 | **一致** | 频道、邮件组、解析规则、包含词/排除词等核心实体与代码 schema 完全匹配 |
| 术语规范 | **一致** | 代码中统一使用"招投标信息" |
| CloakBrowser 描述 | **存在但标注为规划** | CONTEXT.md 描述了 CloakBrowser，位于"规划目标"声明之后，逻辑上自洽 |

### 3.5 spec.md 过时引用检查

| 检查项 | 结果 | 说明 |
|--------|------|------|
| PyQt6 引用 | **已修复** | 废弃声明指向 ADR-0001；已改为"Web UI（Express + Vue 3）" |
| aiohttp 引用 | **未修复** | 仍写着"aiohttp 优先，失败时自动回退到 Playwright Chromium"，实际使用的是 axios |
| 章节编号 | **未修复** | "## 12. 前端操作界面" 跳过了第 11 章 |
| 包含词歧义 | **未修复** | spec.md 正文未更新包含词为空的描述（CONTEXT.md 已有决议但 spec.md 未同步） |

---

## 四、上次审计问题修复追踪

| 编号 | 问题描述 | 上轮状态 | 本轮状态 | 证据 |
|------|----------|----------|----------|------|
| **R-01** | ADR-0002 处于"幽灵状态" | 高风险 | **已修复** | ADR-0002 新增 `Status: Accepted (pending implementation)`；CONTEXT.md 新增未迁移声明 |
| **R-02** | spec.md 与 ADR-0001 矛盾（PyQt6 引用） | 中风险 | **部分修复** | spec.md 新增废弃声明、PyQt6 引用已移除；但第 62 行"aiohttp"仍为过时引用 |
| **R-03** | ADR 缺少 Status 字段 | 中风险 | **已修复** | 两份 ADR 均有 Status、Date、## Decision 标准字段 |
| **R-04** | Phase 2 计划与 Fetcher 架构偏差 | 中风险 | **部分修复** | Phase 2 新增 Crawlee 迁移备注，明确了计划与 ADR-0002 的关系 |
| **R-05** | plan-patch 高优先级项未跟进 | 中风险 | **未修复** | `engine.ts` 仍为串行遍历域名，无 `p-limit` 并行；`connection.ts` 无 `TEST_DB` 环境变量支持 |
| **R-06** | 计划文档过于冗长含完整代码 | 中风险 | **未修复** | Phase 1-5 行数未减少；但 Status: Implemented 标注已部分降低维护必要性 |
| **R-07** | Phase 5 SSE 日志实现状态不明确 | 中风险 | **已修复** | `logger.ts` 中 `SseTransport` 完整实现；`routes/index.ts` 有 `/api/logs/stream` 端点；Phase 5 已标记 Implemented |
| **R-08** | AI 默认 URL 为 OpenAI vs DeepSeek | 低风险 | **未修复** | Phase 1 计划中仍写 OpenAI，代码已用 DeepSeek。属于低风险的历史偏差 |
| **R-09** | ADR-0001 缺少排除 Python+FastAPI 方案理由 | 低风险 | **未修复** | ADR-0001 仍未补充为何不选 Python 后端的具体理由 |
| **R-10** | config-helper.ts 为计划外新增模块 | 低风险 | **已关闭** | Phase 1 Status: Implemented 后，此模块属于已实现的良性增强，无需追踪 |

**修复统计：** 已修复 4 项（R-01, R-03, R-07, R-10 关闭）；部分修复 2 项（R-02, R-04）；未修复 4 项（R-05, R-06, R-08, R-09）。

---

## 五、剩余风险与新发现问题

### 5.1 剩余风险

| 编号 | 问题 | 风险等级 | 说明 |
|------|------|----------|------|
| R-05' | 跨域名并行爬取仍未实现 | **中** | `engine.ts` 使用 `for...of` 串行遍历域名。spec.md 明确要求"不同域名可并行"。`p-limit` 已在依赖中但未使用。功能需求未满足 |
| R-06' | 计划文档冗长问题未处理 | **低** | 已标记 Implemented 降低了维护紧迫性，但文档中的完整代码模板将随代码演进持续偏离 |
| R-02' | spec.md "aiohttp" 过时引用 | **低** | 应为 "axios"（当前实际使用的 HTTP 库）。属于遗留文字，不影响功能 |
| R-09' | ADR-0001 缺少 Python+FastAPI 排除理由 | **低** | 对决策本身无影响，但降低了 ADR 的知识传承价值 |

### 5.2 新发现问题

| 编号 | 问题 | 风险等级 | 说明 |
|------|------|----------|------|
| N-01 | spec.md 章节编号跳跃 | **低** | "## 12. 前端操作界面" 跳过了第 11 章，属于格式瑕疵 |
| N-02 | spec.md 包含词歧义未同步修复 | **低** | CONTEXT.md 已决议"空包含词 = 该邮件组-频道关联不生效"，但 spec.md 正文仍为原始描述 |
| N-03 | plan-patch 标题"游戏上下文"疑似笔误 | **低** | "游戏上下文 Playwright 实例池"中"游戏上下文"应为笔误，实际含义是"会话级"或"进程级" |

---

## 六、改进建议

### 6.1 建议优先处理

1. **实现跨域名并行爬取（R-05'）**
   - 这是 spec.md 明确要求的功能需求，`p-limit` 已安装但未使用
   - 实现方案已在 `plan-patch.md` 第 1 项给出，改动量小（约 10 行代码修改 `engine.ts` 的 `for...of` 为 `Promise.all + pLimit`）
   - **优先级：高** — 功能需求缺口

2. **修复 spec.md 残留过时引用（R-02'）**
   - "aiohttp" 改为 "axios"
   - "## 12." 改为 "## 11."（或补充缺失章节）
   - 同步 CONTEXT.md 关于包含词为空的决议到 spec.md
   - **优先级：中** — 文档一致性

### 6.2 建议后续处理

3. **为 ADR-0001 补充 Python+FastAPI 排除理由（R-09'）**
   - 可在 Consequences 之前添加一段 Context 说明，例如：团队 TypeScript 熟练度、前后端统一语言的类型安全优势、避免 Python 与 Node.js 双运行时复杂度等
   - **优先级：低** — 知识传承价值

4. **精简计划文档或归档（R-06'）**
   - Phase 1-5 已全部 Implemented，可将 `docs/superpowers/plans/` 整体移至 `docs/archive/` 或在每份文档顶部添加归档说明
   - 或将文档中的完整代码替换为文件路径引用
   - **优先级：低** — 维护成本优化

5. **处理 plan-patch 中优先级项**
   - 测试隔离（TEST-02）：使用 `':memory:'` 内存数据库隔离测试，当前测试共享同一 DB 文件
   - 前端类型安全（T-01/T-02）：在 `shared/` 定义 TypeScript 接口替代 `Record<string, unknown>`
   - **优先级：低** — 工程质量提升

---

## 七、总结

### 整体评价

相比第一轮审计，文档质量有**显著提升**。用户针对上轮报告做了针对性修订，解决了最核心的两个问题：

1. **ADR-0002 "幽灵状态"已消除** — 新增 `Status: Accepted (pending implementation)` 精准表达了"已决策、未落地"的语义，CONTEXT.md 的未迁移声明进一步消除了对新成员的误导风险。
2. **ADR 结构规范化** — 两份 ADR 均补齐 Status、Date、Decision 标准字段，符合业界 ADR 最佳实践。
3. **计划文档状态透明** — Phase 1-5 全部标注 `Status: Implemented`，Phase 2 新增 Crawlee 迁移备注，文档间关系清晰。

### 当前核心问题

剩余问题已从"文档与代码严重脱节"降级为"细节瑕疵和功能缺口"：
- **功能缺口：** 跨域名并行爬取（spec.md 明确要求，plan-patch 已有方案，`p-limit` 已安装但未使用）
- **文档瑕疵：** spec.md 残留 "aiohttp" 引用、章节编号跳跃、包含词歧义未同步

### 建议优先行动

| 优先级 | 行动 | 预估工作量 |
|--------|------|------------|
| 高 | 实现跨域名并行爬取（engine.ts ~10 行修改） | 30 分钟 |
| 中 | 修复 spec.md 过时引用和格式问题 | 15 分钟 |
| 低 | ADR-0001 补充排除理由 | 10 分钟 |
| 低 | 计划文档归档处理 | 10 分钟 |

### 审计结论

项目文档体系当前处于**良好状态**（上轮为"中上水平"）。ADR 决策链清晰（ADR-0001 技术栈 → ADR-0002 爬虫层演进），计划与代码的对应关系明确，领域模型（CONTEXT.md）与代码实现高度一致。剩余问题均为低风险的细节优化项，不影响项目的正常开发和维护。
