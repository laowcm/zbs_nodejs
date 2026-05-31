/**
 * 字段定义的单点真相源 —— 借鉴 Python 版 publication.py 模式。
 * AI 提取、邮件 HTML 生成、历史展示均引用此文件。
 */

export interface BiddingFields {
  project_name: string | null;
  buyer: string | null;
  budget: string | null;
  deadline: string | null;
  bid_opening_time: string | null;
  contact_info: string | null;
}

export const EMPTY_BIDDING_FIELDS: BiddingFields = {
  project_name: null,
  buyer: null,
  budget: null,
  deadline: null,
  bid_opening_time: null,
  contact_info: null,
};

/** AI 返回的中文键 → 数据库英文字段名 */
export const FIELD_CN_TO_EN: Record<string, keyof BiddingFields> = {
  '项目名称': 'project_name',
  '采购单位': 'buyer',
  '预算': 'budget',
  '截止时间': 'deadline',
  '开标时间': 'bid_opening_time',
  '联系人/联系方式': 'contact_info',
};

/** 数据库英文字段名 → 邮件/UI 展示用的中文标签 */
export const FIELD_EN_TO_CN: Record<keyof BiddingFields, string> = {
  project_name: '项目名称',
  buyer: '采购人/招标人',
  budget: '预算金额',
  deadline: '截止日期',
  bid_opening_time: '开标时间',
  contact_info: '联系方式',
};

/** 邮件表格列和 UI 展示的字段顺序 */
export const FIELD_DISPLAY_ORDER: (keyof BiddingFields)[] = [
  'project_name',
  'buyer',
  'budget',
  'deadline',
  'bid_opening_time',
  'contact_info',
];

export const DEFAULT_AI_PROMPT = [
  '你是一个招标公告信息提取助手。从给定文本中提取以下字段返回JSON：',
  '{ "项目名称": "...", "采购单位": "...", "预算": "...",',
  '  "截止时间": "...", "开标时间": "...", "联系人/联系方式": "..." }',
  '取不到填null。只返回JSON，不要其他内容。',
].join('\n');
