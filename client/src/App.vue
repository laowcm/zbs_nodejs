<template>
  <el-container style="height: 100vh">
    <el-aside width="200px">
      <el-menu :default-active="activeMenu" router>
        <el-menu-item index="/">
          <el-icon><HomeFilled /></el-icon>
          <span>首页</span>
        </el-menu-item>
        <el-menu-item index="/channels">
          <el-icon><Link /></el-icon>
          <span>频道配置</span>
        </el-menu-item>
        <el-menu-item index="/groups">
          <el-icon><UserFilled /></el-icon>
          <span>邮件组管理</span>
        </el-menu-item>
        <el-menu-item index="/ai-config">
          <el-icon><Cpu /></el-icon>
          <span>AI 配置</span>
        </el-menu-item>
        <el-menu-item index="/email-config">
          <el-icon><Message /></el-icon>
          <span>邮件配置</span>
        </el-menu-item>
        <el-menu-item index="/system">
          <el-icon><Setting /></el-icon>
          <span>系统配置</span>
        </el-menu-item>
        <el-menu-item index="/history">
          <el-icon><Clock /></el-icon>
          <span>历史数据</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-main>
        <router-view />
      </el-main>
      <el-footer height="150px" style="padding:0;border-top:1px solid #dcdfe6">
        <div
          style="display:flex;justify-content:space-between;align-items:center;padding:4px 12px;background:#f5f7fa"
        >
          <span style="font-weight:bold">实时日志</span>
          <el-button size="small" @click="clearLogs">清空</el-button>
        </div>
        <div
          ref="logContainer"
          style="height:120px;overflow-y:auto;padding:4px 12px;font-family:monospace;font-size:12px;background:#1e1e1e;color:#d4d4d4"
        >
          <div v-for="(line, i) in logLines" :key="i">{{ line }}</div>
        </div>
      </el-footer>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import {
  HomeFilled,
  Link,
  UserFilled,
  Cpu,
  Message,
  Setting,
  Clock,
} from '@element-plus/icons-vue';

const route = useRoute();
const activeMenu = computed(() => route.path);

const logLines = ref<string[]>([]);
const logContainer = ref<HTMLElement | null>(null);
let eventSource: EventSource | null = null;

onMounted(() => {
  eventSource = new EventSource('/api/logs/stream');
  eventSource.onmessage = (event) => {
    logLines.value.push(event.data);
    if (logLines.value.length > 500) logLines.value.shift();
    nextTick(() => {
      if (logContainer.value) {
        logContainer.value.scrollTop = logContainer.value.scrollHeight;
      }
    });
  };
});

onUnmounted(() => {
  eventSource?.close();
});

function clearLogs() {
  logLines.value = [];
}
</script>
