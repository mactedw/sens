import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  enforceCoverRules,
  getMondayOfWeek,
  getMoscowTodayIso,
} from '../../scripts/sync-channel.mjs';
import { DEFAULT_THEMES } from '../../scripts/themes-presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const SEED_PATH = path.join(ROOT_DIR, 'public', 'events.json');
const LOCAL_STORE_PATH = path.join(ROOT_DIR, '.local-store.json');
const REDIS_KEY = 'senscafe:store:v1';

export const DEFAULT_RULES = {
  badge: 'Памятка гостя 18+',
  heading: 'Как попасть в SensCafe',
  intro:
    'Закрытый секс-позитивный клуб и тайм-кафе в Санкт-Петербурге (район Театральной площади). Вход строго по предварительной записи.',
  items: [
    {
      title: 'Активное согласие — база.',
      text: 'Любой контакт и взаимодействие возможны только при явном согласии; границы можно остановить в любой момент.',
    },
    {
      title: 'Конфиденциальность адреса.',
      text: 'Точный адрес выдаётся после записи — его запрещено публиковать в открытых источниках.',
    },
    {
      title: 'Формат тайм-кафе.',
      text: 'В будни обычно действует тариф тайм-кафе (чай и снеки включены) + донейшен ведущему. На ночные вечеринки — отдельный билет и дресс-код.',
    },
    {
      title: 'Без лишнего.',
      text: 'Запрещены наркотики, сильное опьянение, коммерческие услуги и нежелательные сообщения подписчикам канала.',
    },
  ],
  contactLabel: 'Написать администратору @SensCafe',
  contactHandle: '@SensCafe',
  fullRulesLabel: 'Читать полные правила клуба',
  fullRulesUrl: 'https://t.me/sensualcafe/763',
};

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

export function getStorageMode() {
  if (getUpstashConfig()) return 'upstash';
  if (!process.env.VERCEL) return 'local';
  return 'static';
}

async function upstashCommand(commandArray) {
  const cfg = getUpstashConfig();
  if (!cfg) throw new Error('Upstash Redis is not configured');

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commandArray),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Upstash HTTP ${res.status}: ${text.slice(0, 120)}`);
  }
  const data = await res.json();
  return data.result;
}

async function loadSeedStore() {
  const todayIso = getMoscowTodayIso();
  const currentWeekStart = getMondayOfWeek(todayIso);
  try {
    const raw = await fs.readFile(SEED_PATH, 'utf8');
    const seed = JSON.parse(raw);
    const themes =
      Array.isArray(seed.themes) && seed.themes.length > 0 ? seed.themes : DEFAULT_THEMES;
    return {
      channel: seed.channel || 'sensualcafe',
      channelTitle: seed.channelTitle || 'SensCafe 18+',
      updatedAt: seed.updatedAt || new Date().toISOString(),
      todayIso,
      currentWeekStart,
      themes,
      events: enforceCoverRules(seed.events || [], todayIso, themes),
      rules: DEFAULT_RULES,
      tombstones: [],
      admins: [],
    };
  } catch {
    return {
      channel: 'sensualcafe',
      channelTitle: 'SensCafe 18+',
      updatedAt: new Date().toISOString(),
      todayIso,
      currentWeekStart,
      themes: DEFAULT_THEMES,
      events: [],
      rules: DEFAULT_RULES,
      tombstones: [],
      admins: [],
    };
  }
}

export async function readStore() {
  const todayIso = getMoscowTodayIso();
  const currentWeekStart = getMondayOfWeek(todayIso);
  const mode = getStorageMode();

  let store = null;

  if (mode === 'upstash') {
    const raw = await upstashCommand(['GET', REDIS_KEY]);
    if (raw) {
      store = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } else {
      store = await loadSeedStore();
      await upstashCommand(['SET', REDIS_KEY, JSON.stringify(store)]);
    }
  } else if (mode === 'local') {
    try {
      const raw = await fs.readFile(LOCAL_STORE_PATH, 'utf8');
      store = JSON.parse(raw);
    } catch {
      store = await loadSeedStore();
      await fs.writeFile(LOCAL_STORE_PATH, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
    }
  } else {
    store = await loadSeedStore();
  }

  // Always normalize covers relative to live MSK todayIso (past days are text-only) & sync themes
  store.todayIso = todayIso;
  store.currentWeekStart = currentWeekStart;
  store.themes =
    Array.isArray(store.themes) && store.themes.length > 0 ? store.themes : DEFAULT_THEMES;
  store.events = enforceCoverRules(store.events || [], todayIso, store.themes);
  store.rules = store.rules && Array.isArray(store.rules.items) ? store.rules : DEFAULT_RULES;
  store.tombstones = Array.isArray(store.tombstones) ? store.tombstones : [];
  store.admins = Array.isArray(store.admins) ? store.admins : [];

  return store;
}

export async function writeStore(store, { forceReclassify = false } = {}) {
  const todayIso = getMoscowTodayIso();
  const currentWeekStart = getMondayOfWeek(todayIso);
  const mode = getStorageMode();
  const themes =
    Array.isArray(store.themes) && store.themes.length > 0 ? store.themes : DEFAULT_THEMES;

  const normalized = {
    channel: store.channel || 'sensualcafe',
    channelTitle: store.channelTitle || 'SensCafe 18+',
    updatedAt: store.updatedAt || new Date().toISOString(),
    todayIso,
    currentWeekStart,
    themes,
    events: enforceCoverRules(store.events || [], todayIso, themes, forceReclassify).sort(
      (a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.timeStart || '99:99').localeCompare(b.timeStart || '99:99');
      }
    ),
    rules: store.rules && Array.isArray(store.rules.items) ? store.rules : DEFAULT_RULES,
    tombstones: Array.isArray(store.tombstones) ? store.tombstones.slice(-400) : [],
    admins: Array.isArray(store.admins) ? store.admins : [],
  };

  if (mode === 'upstash') {
    await upstashCommand(['SET', REDIS_KEY, JSON.stringify(normalized)]);
  } else if (mode === 'local') {
    await fs.writeFile(LOCAL_STORE_PATH, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  } else {
    throw new Error(
      'Облачная БД Upstash Redis ещё не подключена в Vercel (Storage -> Create Database -> Upstash Redis).'
    );
  }

  return normalized;
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);

  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 512 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}
