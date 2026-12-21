import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMoscowTodayIso } from '../../scripts/sync-channel.mjs';
import { DEFAULT_THEMES } from '../../scripts/themes-presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const LOCAL_ANALYTICS_PATH = path.join(ROOT_DIR, '.local-analytics.json');

const KEY_U_ALL = 'sens:a:u:all';
const KEY_U_DAY_PREFIX = 'sens:a:u:day:';
const KEY_COUNTERS = 'sens:a:c';
const KEY_OPENS_DAY = 'sens:a:opens:day';
const KEY_EV_VIEWS = 'sens:a:ev:views';
const KEY_EV_BOOKS = 'sens:a:ev:books';
const KEY_EV_POSTS = 'sens:a:ev:posts';

const SAFE_ID_RE = /^[a-z0-9_-]{2,32}$/i;

function getUpstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

async function upstashPipeline(commands) {
  const cfg = getUpstashConfig();
  if (!cfg) throw new Error('Upstash not configured');

  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Upstash pipeline HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }

  const arr = await res.json();
  return arr.map((item) => item?.result);
}

function getLastNDaysIso(n, now = new Date()) {
  const todayIso = getMoscowTodayIso(now);
  const [y, m, d] = todayIso.split('-').map(Number);
  const days = [];
  for (let i = 0; i < n; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d - i));
    const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
      dt.getUTCDate()
    ).padStart(2, '0')}`;
    days.push(iso);
  }
  return days; // [today, yesterday, ...]
}

function parseRedisHash(val) {
  if (!val) return {};
  if (!Array.isArray(val) && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = Number(v) || 0;
    return out;
  }
  if (Array.isArray(val)) {
    const out = {};
    for (let i = 0; i < val.length; i += 2) {
      out[String(val[i])] = Number(val[i + 1]) || 0;
    }
    return out;
  }
  return {};
}

async function readLocalAnalytics() {
  try {
    const raw = await fs.readFile(LOCAL_ANALYTICS_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {
      uAll: [],
      uDay: {},
      counters: {},
      opensDay: {},
      evViews: {},
      evBooks: {},
      evPosts: {},
    };
  }
}

async function writeLocalAnalytics(data) {
  await fs.writeFile(LOCAL_ANALYTICS_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export async function recordAnalyticsEvent({ type, eventId, category, visitorHash }) {
  const todayIso = getMoscowTodayIso();
  const safeEventId = eventId ? String(eventId).slice(0, 80) : '';
  const safeCat = category && SAFE_ID_RE.test(String(category)) ? String(category) : '';
  const cfg = getUpstashConfig();

  if (cfg) {
    const cmds = [];
    // Always record anonymized unique visitor on any interaction
    if (visitorHash) {
      const dayKey = `${KEY_U_DAY_PREFIX}${todayIso}`;
      cmds.push(['PFADD', KEY_U_ALL, visitorHash]);
      cmds.push(['PFADD', dayKey, visitorHash]);
      cmds.push(['EXPIRE', dayKey, 60 * 60 * 24 * 60]); // keep 60 days
    }

    switch (type) {
      case 'app_open':
        cmds.push(['HINCRBY', KEY_COUNTERS, 'opens', 1]);
        cmds.push(['HINCRBY', KEY_OPENS_DAY, todayIso, 1]);
        break;
      case 'event_open':
        if (safeEventId) cmds.push(['HINCRBY', KEY_EV_VIEWS, safeEventId, 1]);
        break;
      case 'event_book':
        if (safeEventId) cmds.push(['HINCRBY', KEY_EV_BOOKS, safeEventId, 1]);
        break;
      case 'event_post':
        if (safeEventId) cmds.push(['HINCRBY', KEY_EV_POSTS, safeEventId, 1]);
        break;
      case 'rules_open':
        cmds.push(['HINCRBY', KEY_COUNTERS, 'rules_open', 1]);
        break;
      case 'past_week':
        cmds.push(['HINCRBY', KEY_COUNTERS, 'past_week', 1]);
        break;
      case 'filter_click':
        if (safeCat) cmds.push(['HINCRBY', KEY_COUNTERS, `filter:${safeCat}`, 1]);
        break;
      default:
        return;
    }

    if (cmds.length > 0) {
      await upstashPipeline(cmds);
    }
    return;
  }

  // Local dev fallback
  if (process.env.VERCEL) return;
  const local = await readLocalAnalytics();
  if (visitorHash) {
    if (!local.uAll.includes(visitorHash)) local.uAll.push(visitorHash);
    const list = local.uDay[todayIso] || [];
    if (!list.includes(visitorHash)) list.push(visitorHash);
    local.uDay[todayIso] = list;
  }
  const inc = (obj, k) => {
    obj[k] = (Number(obj[k]) || 0) + 1;
  };
  switch (type) {
    case 'app_open':
      inc(local.counters, 'opens');
      inc(local.opensDay, todayIso);
      break;
    case 'event_open':
      if (safeEventId) inc(local.evViews, safeEventId);
      break;
    case 'event_book':
      if (safeEventId) inc(local.evBooks, safeEventId);
      break;
    case 'event_post':
      if (safeEventId) inc(local.evPosts, safeEventId);
      break;
    case 'rules_open':
      inc(local.counters, 'rules_open');
      break;
    case 'past_week':
      inc(local.counters, 'past_week');
      break;
    case 'filter_click':
      if (safeCat) inc(local.counters, `filter:${safeCat}`);
      break;
  }
  await writeLocalAnalytics(local);
}

export async function readAnalyticsSummary(events = [], themes = DEFAULT_THEMES) {
  const days7 = getLastNDaysIso(7);
  const todayIso = days7[0];
  const activeThemes = Array.isArray(themes) && themes.length > 0 ? themes : DEFAULT_THEMES;
  const cfg = getUpstashConfig();

  let uniqueToday = 0;
  let unique7d = 0;
  let uniqueAll = 0;
  let counters = {};
  let opensDay = {};
  let evViews = {};
  let evBooks = {};
  let evPosts = {};
  const uniqueByDay = {};

  if (cfg) {
    const dayKeys = days7.map((d) => `${KEY_U_DAY_PREFIX}${d}`);
    const cmds = [
      ['PFCOUNT', dayKeys[0]],
      ['PFCOUNT', ...dayKeys],
      ['PFCOUNT', KEY_U_ALL],
      ['HGETALL', KEY_COUNTERS],
      ['HGETALL', KEY_OPENS_DAY],
      ['HGETALL', KEY_EV_VIEWS],
      ['HGETALL', KEY_EV_BOOKS],
      ['HGETALL', KEY_EV_POSTS],
      ...dayKeys.map((k) => ['PFCOUNT', k]),
    ];

    const res = await upstashPipeline(cmds);
    uniqueToday = Number(res[0]) || 0;
    unique7d = Number(res[1]) || 0;
    uniqueAll = Number(res[2]) || 0;
    counters = parseRedisHash(res[3]);
    opensDay = parseRedisHash(res[4]);
    evViews = parseRedisHash(res[5]);
    evBooks = parseRedisHash(res[6]);
    evPosts = parseRedisHash(res[7]);
    days7.forEach((d, idx) => {
      uniqueByDay[d] = Number(res[8 + idx]) || 0;
    });
  } else if (!process.env.VERCEL) {
    const local = await readLocalAnalytics();
    uniqueToday = (local.uDay[todayIso] || []).length;
    const union7 = new Set();
    for (const d of days7) {
      const list = local.uDay[d] || [];
      uniqueByDay[d] = list.length;
      for (const id of list) union7.add(id);
    }
    unique7d = union7.size;
    uniqueAll = (local.uAll || []).length;
    counters = local.counters || {};
    opensDay = local.opensDay || {};
    evViews = local.evViews || {};
    evBooks = local.evBooks || {};
    evPosts = local.evPosts || {};
  }

  const eventMap = new Map(events.map((e) => [e.id, e]));
  const allEventIds = new Set([
    ...Object.keys(evViews),
    ...Object.keys(evBooks),
    ...Object.keys(evPosts),
  ]);

  let totalViews = 0;
  let totalBookings = 0;
  let totalPostClicks = 0;

  const catTotals = {};
  for (const t of activeThemes) {
    catTotals[t.id] = { views: 0, bookings: 0 };
  }

  const topEvents = [];
  for (const id of allEventIds) {
    const views = Number(evViews[id]) || 0;
    const bookings = Number(evBooks[id]) || 0;
    const postClicks = Number(evPosts[id]) || 0;
    totalViews += views;
    totalBookings += bookings;
    totalPostClicks += postClicks;

    const ev = eventMap.get(id);
    const evThemes =
      Array.isArray(ev?.themes) && ev.themes.length > 0
        ? ev.themes
        : ev?.category
          ? [ev.category]
          : [activeThemes[0]?.id || 'party'];

    for (const tid of evThemes) {
      if (catTotals[tid]) {
        catTotals[tid].views += views;
        catTotals[tid].bookings += bookings;
      }
    }

    const primaryTheme = catTotals[evThemes[0]] ? evThemes[0] : activeThemes[0]?.id || 'party';
    const conversionPct = views > 0 ? Math.min(100, Math.round((bookings / views) * 100)) : 0;
    const date = ev?.date || '';

    topEvents.push({
      eventId: id,
      title: ev?.title || id,
      date,
      category: primaryTheme,
      themes: evThemes,
      isUpcoming: Boolean(!date || date >= todayIso),
      views,
      bookings,
      postClicks,
      conversionPct,
    });
  }

  topEvents.sort((a, b) => {
    if (b.bookings !== a.bookings) return b.bookings - a.bookings;
    return b.views - a.views;
  });

  const categoryStats = activeThemes
    .map((t) => {
      const { views, bookings } = catTotals[t.id] || { views: 0, bookings: 0 };
      return {
        category: t.id,
        label: t.label,
        colorKey: t.colorKey,
        views,
        bookings,
        conversionPct: views > 0 ? Math.min(100, Math.round((bookings / views) * 100)) : 0,
      };
    })
    .sort((a, b) => b.views - a.views);

  const dailyOpens = [...days7].reverse().map((date) => ({
    date,
    opens: Number(opensDay[date]) || 0,
    unique: Number(uniqueByDay[date]) || 0,
  }));

  return {
    uniqueToday,
    unique7d,
    uniqueAll,
    opensToday: Number(opensDay[todayIso]) || 0,
    opensAll: Number(counters.opens) || 0,
    totalViews,
    totalBookings,
    totalPostClicks,
    rulesOpens: Number(counters.rules_open) || 0,
    pastWeekViews: Number(counters.past_week) || 0,
    categoryStats,
    dailyOpens,
    topEvents: topEvents.slice(0, 60),
  };
}
