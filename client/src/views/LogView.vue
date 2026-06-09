<template>
  <div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h2 style="margin:0">实时日志</h2>
      <el-button size="small" @click="clearLogs">清空</el-button>
    </div>
    <div
      ref="logContainer"
      style="height:calc(100vh - 140px);overflow-y:auto;padding:8px 12px;font-family:monospace;font-size:12px;background:#1e1e1e;color:#d4d4d4;border-radius:4px"
    >
      <div v-for="(line, i) in logLines" :key="i">{{ line }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';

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
