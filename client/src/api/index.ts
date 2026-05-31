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
  getChannels: () => request<{ rows: unknown[] }>('/channels'),
  createChannel: (data: unknown) =>
    request<{ id: number }>('/channels', { method: 'POST', body: JSON.stringify(data) }),
  updateChannel: (id: number, data: unknown) =>
    request<{ success: boolean }>(`/channels/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteChannel: (id: number) =>
    request<{ success: boolean }>(`/channels/${id}`, { method: 'DELETE' }),

  getGroups: () => request<{ rows: unknown[] }>('/email-groups'),
  createGroup: (data: unknown) =>
    request<{ id: number }>('/email-groups', { method: 'POST', body: JSON.stringify(data) }),
  updateGroup: (id: number, data: unknown) =>
    request<{ success: boolean }>(`/email-groups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteGroup: (id: number) =>
    request<{ success: boolean }>(`/email-groups/${id}`, { method: 'DELETE' }),

  getGroupChannels: (gid: number) =>
    request<{ rows: unknown[] }>(`/email-groups/${gid}/channels`),
  addGroupChannel: (gid: number, data: unknown) =>
    request<{ id: number }>(`/email-groups/${gid}/channels`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  removeGroupChannel: (gid: number, cid: number) =>
    request<{ success: boolean }>(`/email-groups/${gid}/channels/${cid}`, { method: 'DELETE' }),

  getConfig: () => request<{ rows: { key: string; value: string }[] }>('/config'),
  updateConfig: (key: string, value: string) =>
    request<{ success: boolean }>(`/config/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    }),
  updateAiConfig: (data: unknown) =>
    request<{ success: boolean }>('/config/ai', { method: 'PUT', body: JSON.stringify(data) }),
  updateSmtpConfig: (data: unknown) =>
    request<{ success: boolean }>('/config/smtp', { method: 'PUT', body: JSON.stringify(data) }),

  listModels: () => request<{ models: string[] }>('/ai/models'),
  testAi: (title: string, body: string) =>
    request<{ raw: string; fields: unknown }>('/ai/test', {
      method: 'POST',
      body: JSON.stringify({ title, body }),
    }),

  testEmail: (to: string) =>
    request<{ success: boolean; error?: string }>('/email/test', {
      method: 'POST',
      body: JSON.stringify({ to, subject: '测试邮件', body: '这是一封来自招投标信息爬虫的测试邮件' }),
    }),

  crawlGlobal: () => request<{ success: boolean; results: unknown[] }>('/crawl/global', { method: 'POST' }),
  crawlByGroup: (gid: number) =>
    request<{ success: boolean; results: unknown[] }>(`/crawl/group/${gid}`, { method: 'POST' }),
  crawlByChannel: (cid: number) =>
    request<{ success: boolean; results: unknown[] }>(`/crawl/channel/${cid}`, { method: 'POST' }),

  getBiddingInfo: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ total: number; page: number; pageSize: number; rows: unknown[] }>(
      `/bidding-info?${qs}`,
    );
  },
  deleteBiddingInfo: (id: number) =>
    request<{ success: boolean }>(`/bidding-info/${id}`, { method: 'DELETE' }),
  cleanupBiddingInfo: () =>
    request<{ deleted: number }>('/bidding-info/cleanup', { method: 'POST' }),
};
