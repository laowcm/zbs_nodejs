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
    <p style="color:#909399;font-size:13px;margin-bottom:12px">输入招投标信息标题及正文，测试 AI 能否正确提取项目名称、采购人、预算金额等结构化字段。</p>
    <el-form label-width="80px" style="max-width:600px">
      <el-form-item label="标题">
        <el-input v-model="testTitle" placeholder="输入测试页面的标题" />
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
      <pre>{{ (testResult as Record<string,unknown>).raw }}</pre>
      <h4>解析结果</h4>
      <pre>{{ JSON.stringify((testResult as Record<string,unknown>).fields, null, 2) }}</pre>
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
const testResult = ref<unknown>(null);

async function load() {
  const res = await api.getConfig();
  for (const r of res.rows) {
    if (r.key in form.value) (form.value as Record<string, string>)[r.key] = r.value;
  }
}
async function save() {
  saving.value = true;
  try { await api.updateAiConfig(form.value); ElMessage.success('保存成功'); }
  catch (e: any) { ElMessage.error(`保存失败: ${e.message || e}`); }
  finally { saving.value = false; }
}
async function fetchModels() {
  const res = await api.listModels();
  models.value = res.models;
  if (models.value.length === 0) {
    ElMessage.warning('未获取到模型列表（该服务商可能不支持），请手动输入模型名');
  } else {
    ElMessage.success(`获取到 ${models.value.length} 个模型`);
  }
}
async function test() {
  testing.value = true;
  try { testResult.value = await api.testAi(testTitle.value, testBody.value); }
  finally { testing.value = false; }
}

onMounted(load);
</script>
