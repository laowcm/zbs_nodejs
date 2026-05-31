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

    <div v-if="selectedGroup">
      <h3 style="margin-bottom:8px">关联频道 — {{ (selectedGroup as Record<string,unknown> | null)?.name }}</h3>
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

    <el-dialog v-model="assocDialog" :title="isEditAssoc ? '编辑频道关联' : '添加频道关联'" width="500px">
      <el-form :model="assocForm" label-width="80px">
        <el-form-item label="频道" v-if="!isEditAssoc">
          <el-select v-model="assocForm.channel_id" style="width:100%" filterable>
            <el-option v-for="ch in availableChannels" :key="ch.id" :label="ch.name" :value="ch.id" />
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

const groups = ref<Record<string, unknown>[]>([]);
const loading = ref(false);
const saving = ref(false);
const selectedGroup = ref<Record<string, unknown> | null>(null);
const groupChannels = ref<Record<string, unknown>[]>([]);
const gcLoading = ref(false);
const availableChannels = ref<Record<string, unknown>[]>([]);

const groupDialog = ref(false);
const isEditGroup = ref(false);
const groupEditId = ref(0);
const groupForm = ref({ name: '', recipients: '', enabled: 1 });

const assocDialog = ref(false);
const isEditAssoc = ref(false);
const assocForm = ref({ channel_id: 0, include_words: '', exclude_words: '' });

async function loadGroups() {
  loading.value = true;
  try { groups.value = (await api.getGroups()).rows as Record<string, unknown>[]; }
  finally { loading.value = false; }
}

function selectGroup(row: Record<string, unknown>) { selectedGroup.value = row; loadGroupChannels(); }

async function loadGroupChannels() {
  const sg = selectedGroup.value as Record<string, unknown>;
  if (!sg) return;
  gcLoading.value = true;
  try { groupChannels.value = (await api.getGroupChannels(sg.id as number)).rows as Record<string, unknown>[]; }
  finally { gcLoading.value = false; }
}

function openAddGroup() {
  isEditGroup.value = false;
  groupForm.value = { name: '', recipients: '', enabled: 1 };
  groupDialog.value = true;
}

function openEditGroup(row: Record<string,unknown>) {
  isEditGroup.value = true;
  groupEditId.value = row.id as number;
  groupForm.value = { name: row.name as string, recipients: row.recipients as string, enabled: row.enabled as number };
  groupDialog.value = true;
}

async function saveGroup() {
  saving.value = true;
  try {
    if (isEditGroup.value) { await api.updateGroup(groupEditId.value, groupForm.value); }
    else { await api.createGroup(groupForm.value); }
    groupDialog.value = false; await loadGroups(); ElMessage.success('保存成功');
  } finally { saving.value = false; }
}

async function deleteGroup(id: number) {
  await api.deleteGroup(id); await loadGroups(); selectedGroup.value = null; ElMessage.success('删除成功');
}

async function executeGroup(row: Record<string,unknown>) {
  try { await api.crawlByGroup(row.id as number); ElMessage.success(`邮件组 ${row.name} 爬取完成`); }
  catch (e: unknown) { ElMessage.error(`爬取失败: ${(e as Error).message}`); }
}

async function openAddAssociation() {
  isEditAssoc.value = false;
  assocForm.value = { channel_id: 0, include_words: '', exclude_words: '' };
  const all = (await api.getChannels()).rows as Record<string, unknown>[];
  availableChannels.value = all.filter(
    (c) => !groupChannels.value.find((gc) => gc.channel_id === c.id),
  );
  assocDialog.value = true;
}

function editAssociation(row: Record<string,unknown>) {
  isEditAssoc.value = true;
  assocForm.value = { channel_id: row.channel_id as number, include_words: row.include_words as string, exclude_words: row.exclude_words as string };
  assocDialog.value = true;
}

async function saveAssociation() {
  saving.value = true;
  const sg = selectedGroup.value!;
  try {
    await api.addGroupChannel(sg.id as number, assocForm.value);
    assocDialog.value = false; await loadGroupChannels(); ElMessage.success('保存成功');
  } finally { saving.value = false; }
}

async function removeAssociation(cid: number) {
  const sg = selectedGroup.value!;
  await api.removeGroupChannel(sg.id as number, cid);
  await loadGroupChannels();
  ElMessage.success('已移除');
}

onMounted(loadGroups);
</script>
