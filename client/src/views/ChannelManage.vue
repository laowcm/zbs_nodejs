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
      <el-table-column label="操作" width="200">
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

const channels = ref<Record<string, unknown>[]>([]);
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
  return channels.value.filter(
    (c) =>
      String(c.name).toLowerCase().includes(s) || String(c.url).toLowerCase().includes(s),
  );
});

async function load() {
  loading.value = true;
  try {
    channels.value = (await api.getChannels()).rows as Record<string, unknown>[];
  } finally {
    loading.value = false;
  }
}

function openAdd() {
  isEdit.value = false;
  form.value = { name: '', url: '', parse_rule: 'citic', enabled: 1 };
  dialogVisible.value = true;
}

function openEdit(row: Record<string, unknown>) {
  isEdit.value = true;
  editId.value = row.id as number;
  form.value = { ...row } as typeof form.value;
  dialogVisible.value = true;
}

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
  } finally {
    saving.value = false;
  }
}

async function doDelete(id: number) {
  await api.deleteChannel(id);
  await load();
  ElMessage.success('删除成功');
}

async function executeChannel(row: Record<string, unknown>) {
  try {
    await api.crawlByChannel(row.id as number);
    ElMessage.success(`频道 ${row.name} 爬取完成`);
  } catch (e: unknown) {
    ElMessage.error(`爬取失败: ${(e as Error).message}`);
  }
}

onMounted(load);
</script>
