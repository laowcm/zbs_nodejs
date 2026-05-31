import OpenAI from 'openai';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import {
  FIELD_CN_TO_EN,
  EMPTY_BIDDING_FIELDS,
  CONFIG_KEYS,
  type BiddingFields,
} from '../../../shared/fields.js';

export async function extractFields(title: string, body: string): Promise<BiddingFields> {
  const db = getDb();
  const configs = db
    .prepare(
      `SELECT key, value FROM config WHERE key IN (?, ?, ?, ?)`,
    )
    .all(
      CONFIG_KEYS.AI_API_URL,
      CONFIG_KEYS.AI_API_KEY,
      CONFIG_KEYS.AI_MODEL,
      CONFIG_KEYS.AI_SYSTEM_PROMPT,
    ) as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const c of configs) cfg[c.key] = c.value;

  if (!cfg[CONFIG_KEYS.AI_API_URL] || !cfg[CONFIG_KEYS.AI_API_KEY]) {
    logger.warn('AI config not set, skipping extraction');
    return EMPTY_BIDDING_FIELDS;
  }

  try {
    const client = getClient(cfg[CONFIG_KEYS.AI_API_URL], cfg[CONFIG_KEYS.AI_API_KEY]);

    const response = await client.chat.completions.create({
      model: cfg[CONFIG_KEYS.AI_MODEL] || 'gpt-4o-mini',
      temperature: 0,
      messages: [
        { role: 'system', content: cfg[CONFIG_KEYS.AI_SYSTEM_PROMPT] || '' },
        { role: 'user', content: `${title}\n\n${body}` },
      ],
    });

    const raw = response.choices[0]?.message?.content || '';
    return parseJsonResponse(raw);
  } catch (err) {
    logger.error(`AI extraction failed: ${err}`);
    return EMPTY_BIDDING_FIELDS;
  }
}

function parseJsonResponse(raw: string): BiddingFields {
  let json = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const start = json.indexOf('{');
  const end = json.lastIndexOf('}');
  if (start !== -1 && end !== -1) {
    json = json.slice(start, end + 1);
  }

  try {
    const obj = JSON.parse(json);
    const result: BiddingFields = { ...EMPTY_BIDDING_FIELDS };

    for (const [cnKey, enKey] of Object.entries(FIELD_CN_TO_EN)) {
      if (obj[cnKey] != null && obj[cnKey] !== '') {
        (result as unknown as Record<string, string | null>)[enKey] = String(obj[cnKey]);
      }
    }

    return result;
  } catch {
    logger.warn(`AI JSON parse failed, raw: ${raw.slice(0, 200)}`);
    return EMPTY_BIDDING_FIELDS;
  }
}

function buildBaseURL(url: string): string {
  let u = url.trim().replace(/\/+$/, '').replace(/^http:/, 'https:');
  if (!u.endsWith('/v1')) u += '/v1';
  return u;
}

function getClient(
  apiUrl: string,
  apiKey: string,
): OpenAI {
  return new OpenAI({ baseURL: buildBaseURL(apiUrl), apiKey });
}

export async function listModels(): Promise<string[]> {
  const db = getDb();
  const urlCfg = db
    .prepare(`SELECT value FROM config WHERE key = ?`)
    .get(CONFIG_KEYS.AI_API_URL) as { value: string } | undefined;
  const keyCfg = db
    .prepare(`SELECT value FROM config WHERE key = ?`)
    .get(CONFIG_KEYS.AI_API_KEY) as { value: string } | undefined;

  if (!urlCfg?.value || !keyCfg?.value) return [];

  const client = getClient(urlCfg.value, keyCfg.value);
  try {
    const resp = await client.models.list();
    return resp.data.map((m) => m.id).sort();
  } catch (err: unknown) {
    logger.warn(`获取模型列表失败: ${(err as Error).message}`);
    const modelCfg = db
      .prepare(`SELECT value FROM config WHERE key = ?`)
      .get(CONFIG_KEYS.AI_MODEL) as { value: string } | undefined;
    const current = modelCfg?.value?.trim();
    return current ? [current] : [];
  }
}

export async function testExtraction(
  title: string,
  body: string,
): Promise<{ raw: string; fields: BiddingFields }> {
  const db = getDb();
  const configs = db
    .prepare(
      `SELECT key, value FROM config WHERE key IN (?, ?, ?, ?)`,
    )
    .all(
      CONFIG_KEYS.AI_API_URL,
      CONFIG_KEYS.AI_API_KEY,
      CONFIG_KEYS.AI_MODEL,
      CONFIG_KEYS.AI_SYSTEM_PROMPT,
    ) as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const c of configs) cfg[c.key] = c.value;

  const client = getClient(cfg[CONFIG_KEYS.AI_API_URL], cfg[CONFIG_KEYS.AI_API_KEY]);

  const response = await client.chat.completions.create({
    model: cfg[CONFIG_KEYS.AI_MODEL] || 'gpt-4o-mini',
    temperature: 0,
    messages: [
      { role: 'system', content: cfg[CONFIG_KEYS.AI_SYSTEM_PROMPT] || '' },
      { role: 'user', content: `${title}\n\n${body}` },
    ],
  });

  const raw = response.choices[0]?.message?.content || '';
  return { raw, fields: parseJsonResponse(raw) };
}
