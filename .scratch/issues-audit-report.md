# Issues 审计报告

**审计日期：** 2026-06-09
**审计范围：** `/home/wxdi/git_proj/zbs_nodejs/.scratch/` 下所有 issue 文件
**对照基准：** `docs/agents/issue-tracker.md`（格式规范）、`docs/agents/triage-labels.md`（标签规范）、项目当前代码状态、`.scratch/adr-prd-audit-report-v2.md`（审计报告 v2）

---

## 一、Issues 概览

### 1.1 发现的 Issue 文件

所有 issue 均位于 `.scratch/crawlee-migration/issues/` 目录下，共 5 个：

| 编号 | 文件 | 标题 | Status | Blocked by |
|------|------|------|--------|------------|
| 01 | `01-list-rules-crawlee-engine.md` | 列表型规则 Crawlee 迁移 + 引擎重写 | needs-triage | None |
| 02 | `02-search-rules-migration.md` | 搜索型规则 Crawlee 迁移 | needs-triage | #01 |
| 03 | `03-playwright-fallback.md` | PlaywrightCrawler 降级通道 | needs-triage | #01 |
| 04 | `04-cloakbrowser.md` | CloakBrowser 反爬引擎集成 | needs-triage | #03 |
| 05 | `05-crawl-config-page.md` | CrawlConfig.vue 爬虫配置页 | needs-triage | #01 |

依赖链：`#01` → `#02`、`#03`、`#05`；`#03` → `#04`。

### 1.2 关联 PRD

所有 issue 均指向父 PRD 文件 `.scratch/crawlee-migration/PRD.md`（"Crawlee 爬虫底座迁移"）。PRD 中 Status 为 `needs-triage`。

---

## 二、质量评估

### 2.1 格式合规性（对照 issue-tracker.md）

| 规范要求 | 实际状态 | 评价 |
|----------|----------|------|
| 路径格式 `.scratch/<feature-slug>/issues/<NN>-<slug>.md` | 完全符合 | 合格 |
| 文件顶部有 `Status:` 行 | 5 个文件均有 `Status: needs-triage` | 合格 |
| 底部有 `## Comments` 段落 | 5 个文件均有（目前为空） | 合格 |
| PRD 文件位于 `.scratch/<feature-slug>/PRD.md` | 存在且格式完整 | 合格 |

**结论：基本格式合规。** 存在以下格式层面的不足：

- **缺少 Priority 字段**：5 个 issue 均无优先级标注。虽然 `issue-tracker.md` 未强制要求，但 PRD 中包含多个不同优先级的需求（核心迁移 vs 配置页面 vs 反爬集成），缺少优先级会影响排序决策。
- **缺少 Labels 字段**：`triage-labels.md` 定义了 5 种标签（`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`），但 issue 文件中仅使用 `Status: needs-triage` 作为状态行，未单独声明标签。
- **缺少 Assignee 字段**：无指派信息，对于多人协作场景不利。

### 2.2 标签使用（对照 triage-labels.md）

| 标签 | 含义 | 使用情况 |
|------|------|----------|
| `needs-triage` | 维护者需要评估此 issue | 5 个 issue 全部使用（作为 Status 值） |
| `needs-info` | 等待报告者补充信息 | 未使用 |
| `ready-for-agent` | 已完全规格化，可由 AFK agent 执行 | 未使用 |
| `ready-for-human` | 需人工实现 | 未使用 |
| `wontfix` | 不会被处理 | 未使用 |

**问题：** `Status` 行与 triage 标签存在语义重叠。按规范设计，一个 issue 的 status 应当随工作流推进（如从 `needs-triage` → `ready-for-agent`），但目前所有 5 个 issue 均停留在初始状态，无人进行过 triage 操作。

### 2.3 描述质量与可操作性

| Issue | 描述清晰度 | 端到端路径 | 验收标准数量 | 评价 |
|-------|------------|-----------|-------------|------|
| #01 | 高 — 架构描述具体，模块变更明确 | 有 | 15 条 | 最全面的 issue，涵盖引擎重写、schema 变更、规则迁移、API 兼容 |
| #02 | 高 — 搜索型规则细节充分 | 有 | 8 条 | 包含反爬策略（冷却、长暂停）的具体要求 |
| #03 | 高 — 降级机制描述清晰 | 有 | 7 条 | KeyValueStore 持久化、资源释放等非功能需求也有覆盖 |
| #04 | 高 — 集成方式具体 | 有 | 8 条 | 包含二进制下载、缓存、不修改源码等约束 |
| #05 | 高 — 前后端需求均明确 | 有 | 9 条 | 配置项逐一列举，路由和导航变更也有覆盖 |

**验收标准评价：** 5 个 issue 的验收标准均使用 checkbox 格式（`- [ ]`），可操作、可验证，质量**良好**。

### 2.4 验收标准中发现的细节问题

| Issue | 问题 | 说明 |
|-------|------|------|
| #01 | 验收标准过于庞大 | 15 条验收标准涵盖了安装依赖、schema 变更、文件删除、规则重写、引擎重写、API 兼容、端到端测试、现有测试——实质上是跨越多个模块的完整迁移，建议拆分为子任务 |
| #01 | 缺少回滚方案 | 作为核心引擎重写，未提及迁移失败时的回退策略 |
| #03 | `launchContext.useChrome` API 可能不匹配 | Crawlee PlaywrightCrawler 的实际 API 是 `launchContext.launchOptions`，`useChrome` 是否为有效属性需验证 |

---

## 三、与项目现状的一致性

### 3.1 Issue 描述的问题是否真实存在

| Issue | 涉及代码模块 | 当前代码状态 | 一致性 |
|-------|-------------|-------------|--------|
| #01 | `fetcher.ts`、`utils.ts`、`engine.ts`、`rules/types.ts`、`citic.ts`、`ccgp.ts` | 全部存在，使用自建 axios+Playwright 双通道架构，**无 Crawlee 依赖** | **一致** — 迁移尚未开始 |
| #02 | `ccgp_search.ts`、`ceb.ts` | 存在，使用 `walk()` AsyncGenerator 模式 | **一致** — 等待 #01 完成后迁移 |
| #03 | `fetcher.ts` 中的降级逻辑 | 存在自建降级（axios 失败 → Playwright） | **一致** — 需要 Crawlee 化 |
| #04 | 无（新增功能） | `server/package.json` 无 cloakbrowser 依赖 | **一致** — 尚未集成 |
| #05 | `CrawlConfig.vue`（不存在）、`config` 表 | 前端无此页面；`CONFIG_KEYS` 无 `crawl_*` 键；`schema.ts` 无 Crawlee 相关配置 | **一致** — 尚未创建 |

### 3.2 是否有已修复但未关闭的 Issue

**无。** 5 个 issue 全部处于 `needs-triage` 状态，且代码中确实没有进行任何 Crawlee 迁移工作。

### 3.3 PRD 中提到但缺少对应 Issue 的需求（重要缺口）

PRD 的 Problem Statement 列举了 7 个问题，其中问题 1-3 由 Crawlee 迁移 issue 覆盖，但**问题 4-7 没有对应的 issue 文件**：

| PRD 问题编号 | 问题描述 | 是否有 Issue | 当前代码状态 |
|-------------|---------|-------------|-------------|
| 4 | SMTP 密码脱敏覆盖 — 二次保存丢失真实密码 | **无** | **已修复**：`EmailConfig.vue` 跳过加载密码；`routes/index.ts` 跳过保存脱敏值 |
| 5 | Tab 切换丢数据 — 表单数据丢失 | **无** | **已修复**：`App.vue` 已使用 `<keep-alive>` 包裹 `<router-view>` |
| 6 | AI 测试说明不清 — 标题/正文字段无说明 | **无** | **已修复**：`AiConfig.vue` 已添加说明文字和 placeholder |
| 7 | 日志占用空间 — 固定 150px footer 可视范围小 | **无** | **已修复**：`LogView.vue` 已作为独立全屏页面实现 |

**这是 issue 追踪器的一个重要缺口：PRD 中 4 个已修复的需求没有任何 issue 跟踪记录。** 这些修复没有经过正式的 triage 流程，无法追溯修复的决策和实现细节。

### 3.4 对照审计报告 v2 中提到的问题

| 审计报告 v2 编号 | 问题 | 是否有对应 Issue | 说明 |
|-----------------|------|-----------------|------|
| R-05' | 跨域名并行爬取未实现（`p-limit` 已安装但未使用） | **无** | spec.md 明确要求的功能缺口，审计报告建议优先级为"高" |
| R-02' | spec.md "aiohttp" 过时引用 | **无** | 文档修复，低风险 |
| N-02 | spec.md 包含词歧义未同步 | **无** | 文档修复，低风险 |
| N-03 | plan-patch "游戏上下文" 笔误 | **无** | 文档修复，低风险 |

**R-05'（跨域名并行爬取）是一个值得关注的遗漏**——这是审计报告明确标记为"高优先级"的功能缺口，但没有被纳入 issue 追踪器。该问题在 Crawlee 迁移后会被自然解决，但如果迁移周期较长，功能缺口将持续存在。

---

## 四、问题与建议

### 4.1 发现的问题

| 编号 | 问题 | 严重程度 | 说明 |
|------|------|----------|------|
| F-01 | **PRD 问题 4-7 缺少 issue 跟踪** | **高** | 4 个需求已在代码中修复但从未创建 issue，完全绕过了 issue 追踪流程 |
| F-02 | **所有 issue 均未进行 triage** | **中** | 5 个 issue 全部停留在 `needs-triage` 初始状态，整个 triage 流程尚未启动 |
| F-03 | **缺少跨域名并行爬取的 issue（R-05'）** | **中** | 审计报告 v2 标记为"高优先级"的功能缺口，issue 追踪器中无对应记录 |
| F-04 | **#01 验收标准过于庞大** | **低** | 15 条验收标准跨越多个模块，建议拆分为更小的可独立验证的子任务 |
| F-05 | **缺少 Priority 和 Labels 字段** | **低** | 所有 issue 仅有 Status 行，无独立的优先级和标签信息 |
| F-06 | **Status 与 Label 语义重叠** | **低** | "needs-triage" 同时作为状态和标签使用，概念不够清晰 |

### 4.2 改进建议

| 优先级 | 建议 | 具体操作 |
|--------|------|----------|
| **高** | 为 PRD 问题 4-7 补充追溯记录 | 方案 A：创建对应 issue 文件并标记为已修复。方案 B：在 PRD 中标注这些问题已在代码中修复并引用具体代码位置 |
| **高** | 对 5 个现有 issue 执行 triage | 由维护者逐个评估，将符合条件的 issue 状态推进到 `ready-for-agent` 或 `ready-for-human`，补充优先级排序 |
| **中** | 为 R-05'（跨域名并行爬取）创建独立 issue | 可在 `.scratch/` 下新建 feature-slug 目录（如 `parallel-crawling/`），该 issue 不依赖 Crawlee 迁移，可独立实现 |
| **低** | 拆分 #01 的验收标准 | 将 15 条验收标准分为"基础设施变更"、"规则迁移"、"引擎重写" 三个阶段 |
| **低** | 在 issue 格式中增加 Priority 字段 | 更新 `issue-tracker.md` 规范，建议在 Status 行下方添加 `Priority: high/medium/low` 行 |

---

## 五、总结

### 整体评价

当前 issue 追踪器**结构规范、内容质量高**，5 个 issue 的描述清晰、验收标准具体、依赖关系合理、端到端路径完整。PRD 文档详尽，覆盖了架构设计、模块划分、配置项、测试策略等方面。

### 核心问题

Issue 追踪器的主要问题不在于已有 issue 的质量，而在于**覆盖范围不足和流程执行缺失**：

1. **PRD 中 7 个问题有 4 个完全没有 issue 跟踪**（问题 4-7），且这 4 个问题在代码中已被修复，形成了"代码已变更但追踪器无记录"的脱节
2. **审计报告 v2 识别的高优先级功能缺口（R-05' 跨域名并行爬取）也未进入 issue 追踪器**
3. **5 个现有 issue 全部未进行 triage**，追踪器处于"只建未管"的状态

### 评分

| 维度 | 评分 | 说明 |
|------|------|------|
| 格式合规性 | **85%** | 路径、Status 行、Comments 段落均符合规范；缺少 Priority 和独立 Labels 字段 |
| 内容质量 | **90%** | 描述具体、验收标准可操作、依赖关系清晰 |
| 覆盖完整性 | **55%** | PRD 中 4/7 的需求无 issue 跟踪；审计报告的高优先级缺口遗漏 |
| 流程执行 | **30%** | 所有 issue 未 triage，追踪器处于初始化状态 |
| **综合** | **65%** | 已创建的 issue 质量优秀，但追踪器覆盖范围和流程执行存在显著缺口 |

### 建议优先行动

1. **立即**：对 5 个 Crawlee 迁移 issue 执行 triage，确定执行顺序和时间预期
2. **本周内**：为 PRD 问题 4-7 的修复补充追溯记录（issue 或 PRD 注释）
3. **本周内**：为 R-05' 跨域名并行爬取创建独立 issue（不依赖 Crawlee 迁移，可独立实施）
