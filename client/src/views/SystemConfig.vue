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
import { reactive, ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api';

const form = reactive<Record<string, string | number>>({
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
  catch (e: unknown) { ElMessage.error(`爬取失败: ${(e as Error).message}`); }
}

onMounted(load);
</script>
