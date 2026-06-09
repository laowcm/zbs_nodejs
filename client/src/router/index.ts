import { createRouter, createWebHashHistory } from 'vue-router';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('../views/Home.vue'),
  },
  {
    path: '/channels',
    name: 'Channels',
    component: () => import('../views/ChannelManage.vue'),
  },
  {
    path: '/groups',
    name: 'Groups',
    component: () => import('../views/GroupManage.vue'),
  },
  {
    path: '/ai-config',
    name: 'AiConfig',
    component: () => import('../views/AiConfig.vue'),
  },
  {
    path: '/email-config',
    name: 'EmailConfig',
    component: () => import('../views/EmailConfig.vue'),
  },
  {
    path: '/system',
    name: 'System',
    component: () => import('../views/SystemConfig.vue'),
  },
  {
    path: '/history',
    name: 'History',
    component: () => import('../views/History.vue'),
  },
  {
    path: '/logs',
    name: 'Logs',
    component: () => import('../views/LogView.vue'),
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

export default router;
