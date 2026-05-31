import {
  FIELD_DISPLAY_ORDER,
  FIELD_EN_TO_CN,
  type BiddingFields,
} from '../../../shared/fields.js';

interface EmailItem {
  title: string;
  url: string;
  fields: BiddingFields;
}

export function buildHtmlEmail(
  groupName: string,
  items: EmailItem[],
  dateStr: string,
): string {
  const subject = buildSubject(groupName, dateStr);

  const displayHeaders = [
    '项目名称',
    ...FIELD_DISPLAY_ORDER.map((k) => FIELD_EN_TO_CN[k]),
    'URL',
  ];

  const rows = items.map((item) => {
    const cells = [
      `<td>${escapeHtml(item.title)}</td>`,
      ...FIELD_DISPLAY_ORDER.map(
        (k) => `<td>${escapeHtml(item.fields[k] || '-')}</td>`,
      ),
      `<td><a href="${escapeHtml(item.url)}" target="_blank">查看</a></td>`,
    ];
    return `<tr>${cells.join('')}</tr>`;
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body>
<h2>${escapeHtml(subject)}</h2>
<p>共 ${items.length} 条新增公告</p>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%">
<thead><tr>${displayHeaders.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
<tbody>${rows.join('')}</tbody>
</table>
</body></html>`;
}

export function buildSubject(groupName: string, dateStr: string): string {
  return `[${groupName}] 新增招标公告 (${dateStr})`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
