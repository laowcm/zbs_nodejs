# 阶段 4：前端全功能 实现计划

**Status:** Implemented

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 Vue 3 + Element Plus 实现全部 6 个配置/操作页面，替换 Phase 1 的占位视图，提供完整的桌面操作体验。

**Architecture:** Pinia stores 封装 API 调用，Vue 组件纯展示+交互。每个页面一个主组件，复杂子组件内联。使用 Element Plus 的 el-table、el-form、el-dialog、el-button、el-input 等组件。

**Tech Stack:** Vue 3.5, Element Plus 2.9, Pinia 2, Vue Router 4

---

## 文件结构

```
client/src/
├── api/
│   └── index.ts                # axios/fetch 封装：所有后端 API 调用
├── stores/
│   ├── channels.ts             # 频道状态
│   ├── groups.ts               # 邮件组状态
│   ├── config.ts               # 系统配置状态
│   └── crawl.ts                # 爬取状态 + 实时日志
├── views/
│   ├── Home.vue                # 已存在，不变
│   ├── ChannelManage.vue       # 重写：频道 CRUD + 立即执行
│   ├── GroupManage.vue         # 重写：邮件组 CRUD + 频道关联 + 关键字
│   ├── AiConfig.vue            # 重写：AI 参数 + 模型列表 + 测试
│   ├── EmailConfig.vue         # 重写：SMTP 参数 + 测试发送
│   ├── SystemConfig.vue        # 重写：定时设置 + 爬取参数 + 全局执行
│   └── History.vue             # 重写：搜索/筛选/删除/复制URL/清理过期
```

---

### Task 1: 创建 API 封装层

**Files:**
- Create: `client/src/api/index.ts`

- [ ] **Step 1: 编写 api/index.ts**

```typescript
const BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export const api = {
  // 频道
  getChannels: () => request<{ rows: any[] }>('/channels'),
  createChannel: (data: any) => request<any>('/channels', { method: 'POST', body: JSON.stringify(data) }),
  updateChannel: (id: number, data: any) => request<any>(`/channels/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteChannel: (id: number) => request<any>(`/channels/${id}`, { method: 'DELETE' }),

  // 邮件组
  getGroups: () => request<{ rows: any[] }>('/email-groups'),
  createGroup: (data: any) => request<any>('/email-groups', { method: 'POST', body: JSON.stringify(data) }),
  updateGroup: (id: number, data: any) => request<any>(`/email-groups/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteGroup: (id: number) => request<any>(`/email-groups/${id}`, { method: 'DELETE' }),

  // 邮件组-频道关联
  getGroupChannels: (gid: number) => request<{ rows: any[] }>(`/email-groups/${gid}/channels`),
  addGroupChannel: (gid: number, data: any) => request<any>(`/email-groups/${gid}/channels`, { method: 'POST', body: JSON.stringify(data) }),
  removeGroupChannel: (gid: number, cid: number) => request<any>(`/email-groups/${gid}/channels/${cid}`, { method: 'DELETE' }),

  // 配置
  getConfig: () => request<{ rows: { key: string; value: string }[] }>('/config'),
  updateConfig: (key: string, value: string) => request<any>(`/config/${key}`, { method: 'PUT', body: JSON.stringify({ value }) }),
  updateAiConfig: (data: any) => request<any>('/config/ai', { method: 'PUT', body: JSON.stringify(data) }),
  updateSmtpConfig: (data: any) => request<any>('/config/smtp', { method: 'PUT', body: JSON.stringify(data) }),

  // AI
  listModels: () => request<{ models: string[] }>('/ai/models'),
  testAi: (title: string, body: string) => request<any>('/ai/test', { method: 'POST', body: JSON.stringify({ title, body }) }),

  // 邮件
  testEmail: (to: string) => request<any>('/email/test', { method: 'POST', body: JSON.stringify({ to, subject: '测试邮件', body: '这是一封来自招投标信息爬虫的测试邮件' }) }),

  // 爬取
  crawlGlobal: () => request<any>('/crawl/global', { method: 'POST' }),
  crawlByGroup: (gid: number) => request<any>(`/crawl/group/${gid}`, { method: 'POST' }),
  crawlByChannel: (cid: number) => request<any>(`/crawl/channel/${cid}`, { method: 'POST' }),

  // 招投标信息
  getBiddingInfo: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ total: number; page: number; pageSize: number; rows: any[] }>(`/bidding-info?${qs}`);
  },
  deleteBiddingInfo: (id: number) => request<any>(`/bidding-info/${id}`, { method: 'DELETE' }),
  cleanupBiddingInfo: () => request<{ deleted: number }>('/bidding-info/cleanup', { method: 'POST' }),
};
```

- [ ] **Step 2: 验证编译**

```bash
npx vue-tsc --noEmit -p client/tsconfig.json
```

- [ ] **Step 3: Commit**

```bash
git add client/src/api/index.ts
git commit -m "feat: add API client layer for all backend endpoints"
```

---

### Task 2: 重写 频道配置 页面

**Files:**
- Modify: `client/src/views/ChannelManage.vue` (替换占位内容)

- [ ] **Step 1: 编写 ChannelManage.vue**

```vue
<template>
  <div>
    <div style="display:flex;justify-content:space-between;margin-bottom:12px">
      <h2>频道配置</h2>
      <el-button type="primary" @click="openAdd">添加频道</el-button>
    </div>

    <el-input v-model="search" placeholder="搜索频道" clearable style="width:300px;margin-bottom:12px" />

    <el-table :data="filteredChannels" border stripe v-loading="loading">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="name" label="名称" />
      <el-table-column prop="url" label="URL" show-overflow-tooltip />
      <el-table-column prop="parse_rule" label="解析规则" width="130" />
      <el-table-column label="启用" width="70">
        <template #default="{ row }">
          <el-tag :type="row.enabled ? 'success' : 'info'" size="small">{{ row.enabled ? '启用' : '禁用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180">
        <template #default="{ row }">
          <el-button size="small" @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="success" @click="executeChannel(row)">执行</el-button>
          <el-popconfirm title="确定删除?" @confirm="doDelete(row.id)">
            <template #reference>
              <el-button size="small" type="danger">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑频道' : '添加频道'" width="500px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="URL">
          <el-input v-model="form.url" />
        </el-form-item>
        <el-form-item label="解析规则">
          <el-select v-model="form.parse_rule" style="width:100%">
            <el-option label="CITIC (列表)" value="citic" />
            <el-option label="CCGP (列表)" value="ccgp" />
            <el-option label="CCGP (搜索)" value="ccgp_search" />
            <el-option label="CEB (搜索)" value="ceb" />
          </el-select>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="save" :loading="saving">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const channels = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const search = ref('');
const dialogVisible = ref(false);
const isEdit = ref(false);
const editId = ref(0);
const form = ref({ name: '', url: '', parse_rule: 'citic', enabled: 1 });

const filteredChannels = computed(() => {
  if (!search.value) return channels.value;
  const s = search.value.toLowerCase();
  return channels.value.filter((c: any) =>
    c.name.toLowerCase().includes(s) || c.url.toLowerCase().includes(s)
  );
});

async function load() {
  loading.value = true;
  try {
    const res = await api.getChannels();
    channels.value = res.rows;
  } finally { loading.value = false; }
}

function openAdd() { isEdit.value = false; form.value = { name: '', url: '', parse_rule: 'citic', enabled: 1 }; dialogVisible.value = true; }
function openEdit(row: any) { isEdit.value = true; editId.value = row.id; form.value = { ...row }; dialogVisible.value = true; }

async function save() {
  saving.value = true;
  try {
    if (isEdit.value) {
      await api.updateChannel(editId.value, form.value);
    } else {
      await api.createChannel(form.value);
    }
    dialogVisible.value = false;
    await load();
    ElMessage.success('保存成功');
  } finally { saving.value = false; }
}

async function doDelete(id: number) {
  await api.deleteChannel(id);
  await load();
  ElMessage.success('删除成功');
}

async function executeChannel(row: any) {
  try {
    await api.crawlByChannel(row.id);
    ElMessage.success(`频道 ${row.name} 爬取完成`);
  } catch (e: any) {
    ElMessage.error(`爬取失败: ${e.message}`);
  }
}

onMounted(load);
</script>
```

- [ ] **Step 2: 验证编译**

```bash
npx vue-tsc --noEmit -p client/tsconfig.json
```

- [ ] **Step 3: Commit**

```bash
git add client/src/views/ChannelManage.vue
git commit -m "feat: implement ChannelManage page with CRUD and execute"
```

---

### Task 3: 重写 邮件组管理 页面

**Files:**
- Modify: `client/src/views/GroupManage.vue` (替换占位)

`GroupManage.vue` 分上下两部分：上部邮件组表格 CRUD，下部选中组时的频道关联编辑（含包含词/排除词）。

- [ ] **Step 1: 编写 GroupManage.vue**

```vue
<template>
  <div>
    <div style="display:flex;justify-content:space-between;margin-bottom:12px">
      <h2>邮件组管理</h2>
      <el-button type="primary" @click="openAddGroup">添加邮件组</el-button>
    </div>

    <el-table :data="groups" border stripe highlight-current-row @row-click="selectGroup" v-loading="loading" style="margin-bottom:20px">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="name" label="名称" />
      <el-table-column prop="recipients" label="收件人" show-overflow-tooltip />
      <el-table-column label="启用" width="70">
        <template #default="{ row }"><el-tag :type="row.enabled ? 'success' : 'info'" size="small">{{ row.enabled ? '启用' : '禁用' }}</el-tag></template>
      </el-table-column>
      <el-table-column label="操作" width="200">
        <template #default="{ row }">
          <el-button size="small" @click="openEditGroup(row)">编辑</el-button>
          <el-button size="small" type="success" @click="executeGroup(row)">按组执行</el-button>
          <el-popconfirm title="确定删除?" @confirm="deleteGroup(row.id)">
            <template #reference><el-button size="small" type="danger">删除</el-button></template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 选中邮件组的频道关联 -->
    <div v-if="selectedGroup">
      <h3 style="margin-bottom:8px">关联频道 — {{ selectedGroup.name }}</h3>
      <el-table :data="groupChannels" border stripe v-loading="gcLoading">
        <el-table-column prop="channel_name" label="频道名称" />
        <el-table-column prop="channel_url" label="频道 URL" show-overflow-tooltip />
        <el-table-column prop="parse_rule" label="规则" width="120" />
        <el-table-column prop="include_words" label="包含词" width="200" show-overflow-tooltip />
        <el-table-column prop="exclude_words" label="排除词" width="200" show-overflow-tooltip />
        <el-table-column label="操作" width="140">
          <template #default="{ row }">
            <el-button size="small" @click="editAssociation(row)">编辑</el-button>
            <el-popconfirm title="取消关联?" @confirm="removeAssociation(row.channel_id)">
              <template #reference><el-button size="small" type="danger">移除</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>

      <el-button type="primary" style="margin-top:8px" @click="openAddAssociation">添加关联</el-button>
    </div>

    <!-- 邮件组弹窗 -->
    <el-dialog v-model="groupDialog" :title="isEditGroup ? '编辑邮件组' : '添加邮件组'" width="500px">
      <el-form :model="groupForm" label-width="80px">
        <el-form-item label="名称"><el-input v-model="groupForm.name" /></el-form-item>
        <el-form-item label="收件人"><el-input v-model="groupForm.recipients" placeholder="分号分隔多个邮箱" /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="groupForm.enabled" :active-value="1" :inactive-value="0" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="groupDialog = false">取消</el-button>
        <el-button type="primary" @click="saveGroup" :loading="saving">保存</el-button>
      </template>
    </el-dialog>

    <!-- 关联编辑弹窗 -->
    <el-dialog v-model="assocDialog" title="编辑频道关联" width="500px">
      <el-form :model="assocForm" label-width="80px">
        <el-form-item label="频道" v-if="!isEditAssoc">
          <el-select v-model="assocForm.channel_id" style="width:100%" filterable>
            <el-option v-for="ch in allChannels" :key="ch.id" :label="ch.name" :value="ch.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="包含词"><el-input v-model="assocForm.include_words" placeholder="逗号分隔" /></el-form-item>
        <el-form-item label="排除词"><el-input v-model="assocForm.exclude_words" placeholder="逗号分隔" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assocDialog = false">取消</el-button>
        <el-button type="primary" @click="saveAssociation" :loading="saving">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const groups = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const selectedGroup = ref<any>(null);
const groupChannels = ref<any[]>([]);
const gcLoading = ref(false);
const allChannels = ref<any[]>([]);

const groupDialog = ref(false);
const isEditGroup = ref(false);
const groupEditId = ref(0);
const groupForm = ref({ name: '', recipients: '', enabled: 1 });

const assocDialog = ref(false);
const isEditAssoc = ref(false);
const assocForm = ref({ channel_id: 0, include_words: '', exclude_words: '' });

async function loadGroups() { loading.value = true; try { groups.value = (await api.getGroups()).rows; } finally { loading.value = false; } }

function selectGroup(row: any) { selectedGroup.value = row; loadGroupChannels(); }

async function loadGroupChannels() {
  if (!selectedGroup.value) return;
  gcLoading.value = true;
  try { groupChannels.value = (await api.getGroupChannels(selectedGroup.value.id)).rows; } finally { gcLoading.value = false; }
}

function openAddGroup() { isEditGroup.value = false; groupForm.value = { name: '', recipients: '', enabled: 1 }; groupDialog.value = true; }
function openEditGroup(row: any) { isEditGroup.value = true; groupEditId.value = row.id; groupForm.value = { ...row }; groupDialog.value = true; }

async function saveGroup() {
  saving.value = true;
  try {
    if (isEditGroup.value) { await api.updateGroup(groupEditId.value, groupForm.value); }
    else { await api.createGroup(groupForm.value); }
    groupDialog.value = false; await loadGroups(); ElMessage.success('保存成功');
  } finally { saving.value = false; }
}

async function deleteGroup(id: number) { await api.deleteGroup(id); await loadGroups(); selectedGroup.value = null; ElMessage.success('删除成功'); }

async function executeGroup(row: any) {
  try { await api.crawlByGroup(row.id); ElMessage.success(`邮件组 ${row.name} 爬取完成`); }
  catch (e: any) { ElMessage.error(`爬取失败: ${e.message}`); }
}

async function openAddAssociation() {
  isEditAssoc.value = false;
  assocForm.value = { channel_id: 0, include_words: '', exclude_words: '' };
  allChannels.value = (await api.getChannels()).rows.filter((c: any) => !groupChannels.value.find((gc: any) => gc.channel_id === c.id));
  assocDialog.value = true;
}

function editAssociation(row: any) {
  isEditAssoc.value = true;
  assocForm.value = { channel_id: row.channel_id, include_words: row.include_words, exclude_words: row.exclude_words };
  assocDialog.value = true;
}

async function saveAssociation() {
  saving.value = true;
  try {
    await api.addGroupChannel(selectedGroup.value.id, { channel_id: assocForm.value.channel_id, ...assocForm.value });
    assocDialog.value = false; await loadGroupChannels(); ElMessage.success('保存成功');
  } finally { saving.value = false; }
}

async function removeAssociation(cid: number) {
  await api.removeGroupChannel(selectedGroup.value.id, cid); await loadGroupChannels(); ElMessage.success('已移除');
}

onMounted(() => { loadGroups(); });
</script>
```

- [ ] **Step 2: Commit**

```bash
git add client/src/views/GroupManage.vue
git commit -m "feat: implement GroupManage page with CRUD, channel association, and keywords"
```

---

### Task 4: 重写 AI 配置、邮件配置、系统配置、历史数据 页面

**Files:**
- Modify: `client/src/views/AiConfig.vue`
- Modify: `client/src/views/EmailConfig.vue`
- Modify: `client/src/views/SystemConfig.vue`
- Modify: `client/src/views/History.vue`

- [ ] **Step 1: 编写 AiConfig.vue**

```vue
<template>
  <div>
    <h2>AI 配置</h2>
    <el-form :model="form" label-width="120px" style="max-width:600px">
      <el-form-item label="API 地址">
        <el-input v-model="form.ai_api_url" placeholder="https://api.openai.com/v1" />
      </el-form-item>
      <el-form-item label="API 密钥">
        <el-input v-model="form.ai_api_key" type="password" show-password />
      </el-form-item>
      <el-form-item label="模型">
        <el-select v-model="form.ai_model" style="width:100%" filterable allow-create>
          <el-option v-for="m in models" :key="m" :label="m" :value="m" />
        </el-select>
      </el-form-item>
      <el-form-item label="系统提示词">
        <el-input v-model="form.ai_system_prompt" type="textarea" :rows="4" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="save" :loading="saving">保存配置</el-button>
        <el-button @click="fetchModels">获取模型列表</el-button>
      </el-form-item>
    </el-form>

    <el-divider />
    <h3>实时测试</h3>
    <el-form label-width="80px" style="max-width:600px">
      <el-form-item label="标题">
        <el-input v-model="testTitle" placeholder="输入测试标题" />
      </el-form-item>
      <el-form-item label="正文">
        <el-input v-model="testBody" type="textarea" :rows="4" placeholder="输入测试正文" />
      </el-form-item>
      <el-form-item>
        <el-button type="success" @click="test" :loading="testing">测试提取</el-button>
      </el-form-item>
    </el-form>
    <div v-if="testResult" style="margin-top:12px">
      <h4>原始返回</h4>
      <pre>{{ testResult.raw }}</pre>
      <h4>解析结果</h4>
      <pre>{{ JSON.stringify(testResult.fields, null, 2) }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const form = ref({ ai_api_url: '', ai_api_key: '', ai_model: '', ai_system_prompt: '' });
const models = ref<string[]>([]);
const saving = ref(false);
const testing = ref(false);
const testTitle = ref('');
const testBody = ref('');
const testResult = ref<any>(null);

async function load() {
  const res = await api.getConfig();
  for (const r of res.rows) {
    if (r.key in form.value) (form.value as any)[r.key] = r.value;
  }
}
async function save() { saving.value = true; try { await api.updateAiConfig(form.value); ElMessage.success('保存成功'); } finally { saving.value = false; } }
async function fetchModels() { const res = await api.listModels(); models.value = res.models; ElMessage.success(`获取到 ${models.value.length} 个模型`); }
async function test() { testing.value = true; try { testResult.value = await api.testAi(testTitle.value, testBody.value); } finally { testing.value = false; } }

onMounted(load);
</script>
```

- [ ] **Step 2: 编写 EmailConfig.vue**

```vue
<template>
  <div>
    <h2>邮件配置</h2>
    <el-form :model="form" label-width="100px" style="max-width:600px">
      <el-form-item label="SMTP 主机">
        <el-input v-model="form.smtp_host" placeholder="smtp.example.com" />
      </el-form-item>
      <el-form-item label="端口">
        <el-input v-model="form.smtp_port" placeholder="465" />
      </el-form-item>
      <el-form-item label="用户名">
        <el-input v-model="form.smtp_user" />
      </el-form-item>
      <el-form-item label="密码">
        <el-input v-model="form.smtp_pass" type="password" show-password />
      </el-form-item>
      <el-form-item label="SSL">
        <el-switch v-model="form.smtp_ssl" active-value="1" inactive-value="0" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="save" :loading="saving">保存配置</el-button>
      </el-form-item>
    </el-form>

    <el-divider />
    <h3>测试发送</h3>
    <el-form label-width="100px" style="max-width:600px">
      <el-form-item label="收件人邮箱">
        <el-input v-model="testTo" placeholder="test@example.com" />
      </el-form-item>
      <el-form-item>
        <el-button type="success" @click="sendTest" :loading="testing">发送测试邮件</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const form = ref({ smtp_host: '', smtp_port: '465', smtp_user: '', smtp_pass: '', smtp_ssl: '1' });
const saving = ref(false);
const testing = ref(false);
const testTo = ref('');

async function load() {
  const res = await api.getConfig();
  for (const r of res.rows) {
    if (r.key in form.value) (form.value as any)[r.key] = r.value;
  }
}
async function save() { saving.value = true; try { await api.updateSmtpConfig(form.value); ElMessage.success('保存成功'); } finally { saving.value = false; } }
async function sendTest() {
  testing.value = true;
  try {
    const r = await api.testEmail(testTo.value);
    if (r.success) ElMessage.success('测试邮件发送成功');
    else ElMessage.error(`发送失败: ${r.error}`);
  } finally { testing.value = false; }
}

onMounted(load);
</script>
```

- [ ] **Step 3: 编写 SystemConfig.vue**

```vue
<template>
  <div>
    <h2>系统配置</h2>
    <el-form :model="form" label-width="120px" style="max-width:500px">
      <el-form-item label="每日执行时间">
        <el-time-picker v-model="form.schedule_time" format="HH:mm" value-format="HH:mm" placeholder="选择时间" />
      </el-form-item>
      <el-form-item label="跳过周末">
        <el-switch v-model="form.skip_weekend" active-value="1" inactive-value="0" />
      </el-form-item>
      <el-form-item label="最大翻页数">
        <el-input-number v-model="form.max_pages" :min="1" :max="100" />
      </el-form-item>
      <el-form-item label="过期天数">
        <el-input-number v-model="form.expire_days" :min="1" :max="365" />
      </el-form-item>
      <el-form-item label="搜索延迟(秒)">
        <el-input-number v-model="form.search_interval_sec" :min="1" :max="60" />
      </el-form-item>
      <el-form-item label="请求间隔(秒)">
        <el-input-number v-model="form.crawl_interval_min" :min="1" :max="10" />
        <span style="margin:0 4px">-</span>
        <el-input-number v-model="form.crawl_interval_max" :min="1" :max="30" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="saveAll" :loading="saving">保存配置</el-button>
        <el-button type="success" @click="executeGlobal">全局执行</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const form = reactive<Record<string, any>>({
  schedule_time: '08:00',
  skip_weekend: '0',
  max_pages: 10,
  expire_days: 60,
  search_interval_sec: 5,
  crawl_interval_min: 1,
  crawl_interval_max: 3,
});
const saving = ref(false);

async function load() {
  const res = await api.getConfig();
  for (const r of res.rows) {
    if (r.key in form) {
      form[r.key] = isNaN(Number(r.value)) ? r.value : Number(r.value);
    }
  }
}
async function saveAll() {
  saving.value = true;
  try {
    for (const [k, v] of Object.entries(form)) {
      await api.updateConfig(k, String(v));
    }
    ElMessage.success('配置保存成功');
  } finally { saving.value = false; }
}
async function executeGlobal() {
  try { await api.crawlGlobal(); ElMessage.success('全局爬取完成'); }
  catch (e: any) { ElMessage.error(`爬取失败: ${e.message}`); }
}

onMounted(load);
</script>
```

- [ ] **Step 4: 编写 History.vue**

```vue
<template>
  <div>
    <h2>历史数据</h2>
    <div style="display:flex;gap:12px;margin-bottom:12px;align-items:center">
      <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" />
      <el-button @click="load">查询</el-button>
      <el-popconfirm title="确定清理所有过期记录?" @confirm="cleanup">
        <template #reference><el-button type="warning">清理过期</el-button></template>
      </el-popconfirm>
      <el-button type="danger" @click="deleteSelected" :disabled="selectedIds.length === 0">删除选中 ({{ selectedIds.length }})</el-button>
    </div>

    <el-table :data="rows" border stripe v-loading="loading" @selection-change="onSelectionChange" ref="tableRef">
      <el-table-column type="selection" width="50" />
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="title" label="标题" show-overflow-tooltip />
      <el-table-column prop="project_name" label="项目名称" show-overflow-tooltip />
      <el-table-column prop="buyer" label="采购人" width="120" show-overflow-tooltip />
      <el-table-column prop="budget" label="预算" width="100" />
      <el-table-column prop="deadline" label="截止日期" width="110" />
      <el-table-column prop="publish_date" label="发布日期" width="110" />
      <el-table-column label="URL" width="100">
        <template #default="{ row }">
          <el-button size="small" @click="copyUrl(row.url)">复制</el-button>
          <a :href="row.url" target="_blank" style="margin-left:4px">打开</a>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="入库时间" width="160" />
    </el-table>

    <el-pagination
      v-model:current-page="page"
      :page-size="pageSize"
      :total="total"
      layout="prev, pager, next, total"
      @current-change="load"
      style="margin-top:12px"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const rows = ref<any[]>([]);
const loading = ref(false);
const page = ref(1);
const pageSize = ref(50);
const total = ref(0);
const dateRange = ref<[string, string] | null>(null);
const selectedIds = ref<number[]>([]);

function onSelectionChange(selection: any[]) { selectedIds.value = selection.map((r: any) => r.id); }

async function load() {
  loading.value = true;
  try {
    const params: Record<string, string> = { page: String(page.value), pageSize: String(pageSize.value) };
    if (dateRange.value) { params.dateFrom = dateRange.value[0]; params.dateTo = dateRange.value[1]; }
    const res = await api.getBiddingInfo(params);
    rows.value = res.rows; total.value = res.total;
  } finally { loading.value = false; }
}

async function deleteSelected() {
  for (const id of selectedIds.value) { await api.deleteBiddingInfo(id); }
  ElMessage.success(`删除 ${selectedIds.value.length} 条`); await load();
}

async function cleanup() {
  const res = await api.cleanupBiddingInfo();
  ElMessage.success(`清理 ${res.deleted} 条过期记录`); await load();
}

function copyUrl(url: string) {
  navigator.clipboard.writeText(url);
  ElMessage.success('URL 已复制');
}

onMounted(load);
</script>
```

- [ ] **Step 5: 验证编译 + 构建**

```bash
npx vue-tsc --noEmit -p client/tsconfig.json && npm --prefix client run build
```

Expected: 无类型错误，构建成功。

- [ ] **Step 6: Commit**

```bash
git add client/src/views/AiConfig.vue client/src/views/EmailConfig.vue client/src/views/SystemConfig.vue client/src/views/History.vue
git commit -m "feat: implement AiConfig, EmailConfig, SystemConfig, and History pages"
```

---

## 阶段 4 验收标准

- [ ] 频道配置页：CRUD + 搜索 + 立即执行正常
- [ ] 邮件组管理页：CRUD + 频道关联 + 包含词/排除词编辑 + 按组执行正常
- [ ] AI 配置页：保存参数 + 获取模型列表 + 实时测试正常
- [ ] 邮件配置页：保存 SMTP + 测试发送正常
- [ ] 系统配置页：定时/翻页/延迟参数保存 + 全局执行正常
- [ ] 历史数据页：日期筛选 + 分页 + 多选删除 + 复制 URL + 清理过期正常
- [ ] `npm run build` 构建成功
