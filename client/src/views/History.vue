<template>
  <div>
    <h2>历史数据</h2>
    <div style="display:flex;gap:12px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
      <el-date-picker v-model="dateRange" type="daterange" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" />
      <el-button @click="load">查询</el-button>
      <el-popconfirm title="确定清理所有过期记录?" @confirm="cleanup">
        <template #reference><el-button type="warning">清理过期</el-button></template>
      </el-popconfirm>
      <el-button type="danger" @click="deleteSelected" :disabled="selectedIds.length === 0">删除选中 ({{ selectedIds.length }})</el-button>
    </div>

    <el-table :data="rows" border stripe v-loading="loading" @selection-change="onSelectionChange">
      <el-table-column type="selection" width="50" />
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="title" label="标题" show-overflow-tooltip />
      <el-table-column prop="project_name" label="项目名称" show-overflow-tooltip />
      <el-table-column prop="buyer" label="采购人" width="120" show-overflow-tooltip />
      <el-table-column prop="budget" label="预算" width="100" />
      <el-table-column prop="deadline" label="截止日期" width="110" />
      <el-table-column prop="publish_date" label="发布日期" width="110" />
      <el-table-column label="URL" width="120">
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

const rows = ref<Record<string, unknown>[]>([]);
const loading = ref(false);
const page = ref(1);
const pageSize = ref(50);
const total = ref(0);
const dateRange = ref<[string, string] | null>(null);
const selectedIds = ref<number[]>([]);

function onSelectionChange(selection: Record<string, unknown>[]) {
  selectedIds.value = selection.map((r) => r.id as number);
}

async function load() {
  loading.value = true;
  try {
    const params: Record<string, string> = { page: String(page.value), pageSize: String(pageSize.value) };
    if (dateRange.value) { params.dateFrom = dateRange.value[0]; params.dateTo = dateRange.value[1]; }
    const res = await api.getBiddingInfo(params);
    rows.value = res.rows as Record<string, unknown>[];
    total.value = res.total;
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
