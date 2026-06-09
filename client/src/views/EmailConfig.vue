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
    if (r.key === 'smtp_pass') continue;
    if (r.key in form.value) (form.value as Record<string, string>)[r.key] = r.value;
  }
}
async function save() {
  saving.value = true;
  try { await api.updateSmtpConfig(form.value); ElMessage.success('保存成功'); }
  catch (e: any) { ElMessage.error(`保存失败: ${e.message || e}`); }
  finally { saving.value = false; }
}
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
