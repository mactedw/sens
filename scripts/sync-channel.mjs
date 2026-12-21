/**
 * Autonomous parser for https://t.me/s/sensualcafe
 *
 * Strategy:
 *  1. Fetches recent pages of t.me/s/sensualcafe (~4-5 weeks backfill via ?before=).
 *  2. Parses weekly digests ("питер | sens") as the authoritative week skeleton
 *     (capturing clean titles without broken custom-emoji fallbacks AND restricted bastión items).
 *  3. Enriches digest events from their referenced posts (time, summary, tags, single coverUrl).
 *  4. Extracts standalone upcoming announcements not yet in a digest (e.g. next week / flagship parties),
 *     strictly filtering out reminders, dress-code promos, chat launches, essays, and photo recaps.
 *  5. Merges with existing public/events.json so past weeks accumulate over time.
 *  6. Applies optional overrides.json.
 *  7. Enforces two strict media rules across ALL events:
 *       - At most ONE cover image URL per event (never album arrays).
 *       - Past weeks (date < Monday of current MSK week) ALWAYS have coverUrl: null (text only).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { DEFAULT_THEMES, classifyEventThemes } from './themes-presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'events.json');
const OVERRIDES_PATH = path.join(ROOT_DIR, 'overrides.json');

const CHANNEL = process.env.TG_CHANNEL || 'sensualcafe';
const MAX_PAGES = Number(process.env.SYNC_MAX_PAGES || 10);
const BACKFILL_DAYS = Number(process.env.SYNC_BACKFILL_DAYS || 35);

const MONTH_MAP = {
  янв: 1, январ: 1,
  фев: 2, феврал: 2,
  мар: 3, март: 3,
  апр: 4, апрел: 4,
  ма: 5, мая: 5, май: 5,
  июн: 6,
  июл: 7,
  авг: 8, август: 8,
  сен: 9, сентябр: 9,
  окт: 10, октябр: 10,
  ноя: 11, ноябр: 11,
  дек: 12, декабр: 12,
};

const KNOWN_MANAGERS = [
  'senscafe',
  'Sinerrgy',
  'Pr3tor',
  'manager_sensparty',
  'Primaladministrator',
  'daria_live_love',
  'BodyLanguageedu',
  'bastion_connection',
];

const IGNORE_HANDLES = new Set([
  'sensualcafe',
  'talkorgy',
  'sexualroleplay',
  'primalsavoboda',
  'polysens',
  'miscusi_miscusi',
  'sensshamans',
  'bastion_f22',
  'weeksense',
  'ideassens',
  'sin_greh',
]);

export function getMoscowTodayIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function getMondayOfWeek(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return formatIso(dt);
}

function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIso(dt);
}

function formatIso(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function resolveYearForMonthDay(month, day, refDateIso) {
  const [refY, refM] = refDateIso.split('-').map(Number);
  let year = refY;
  // December post announcing January/February event -> next year
  if (refM >= 10 && month <= 3) year = refY + 1;
  // January post referring to December -> previous year
  if (refM <= 2 && month >= 11) year = refY - 1;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function normalizeTextForMatch(str) {
  return (str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();
}

export function isTombstoned(tombstones, { postId, date, title }) {
  if (!Array.isArray(tombstones) || tombstones.length === 0) return false;
  const norm = normalizeTextForMatch(title);
  const words = norm.split(' ').filter((w) => w.length >= 4);

  for (const t of tombstones) {
    if (postId && t.postId && Number(t.postId) === Number(postId)) return true;
    if (date && t.date === date && t.titleNorm && norm) {
      if (t.titleNorm === norm || t.titleNorm.includes(norm) || norm.includes(t.titleNorm)) {
        return true;
      }
      if (words.length > 0 && words.filter((w) => t.titleNorm.includes(w)).length >= Math.min(2, words.length)) {
        return true;
      }
    }
  }
  return false;
}

export function enforceCoverRules(
  events,
  cutoffDateIso,
  themesList = DEFAULT_THEMES,
  forceReclassify = false
) {
  const activeThemes =
    Array.isArray(themesList) && themesList.length > 0 ? themesList : DEFAULT_THEMES;
  const validThemeIds = new Set(activeThemes.map((t) => t.id));

  return events.map((e) => {
    const validCover =
      typeof e.coverUrl === 'string' &&
      (e.coverUrl.startsWith('http://') ||
        e.coverUrl.startsWith('https://') ||
        e.coverUrl.startsWith('data:image/'))
        ? e.coverUrl
        : null;

    let safeTitle = cleanTitle(e.title || '');
    if (!safeTitle && e.summary) {
      safeTitle = cleanTitle(String(e.summary).split(/[.!?\n]/)[0].slice(0, 64)) || 'Событие SensCafe';
    }

    let resolvedThemes = [];
    if (Array.isArray(e.themes) && (!forceReclassify || e.themesLocked || e.editedByAdmin)) {
      resolvedThemes = e.themes.filter((id) => validThemeIds.has(id)).slice(0, 3);
    }
    if (resolvedThemes.length === 0) {
      resolvedThemes = classifyEventThemes(
        {
          title: safeTitle,
          text: e.summary || '',
          tags: e.tags || [],
          sourceChannel: e.sourceChannel || '',
          timeStart: e.timeStart || '',
        },
        activeThemes
      );
    }

    const primaryTheme = resolvedThemes[0] || activeThemes[0]?.id || 'party';

    return {
      ...e,
      title: safeTitle || e.title || 'Событие SensCafe',
      themes: resolvedThemes,
      category: primaryTheme,
      status: e.status || 'active',
      isFlagship: Boolean(e.isFlagship),
      tags: Array.isArray(e.tags) ? e.tags : [],
      price: e.price || 'Уточняйте при записи',
      managerHandle: e.managerHandle || '@senscafe',
      timeDisplay:
        e.timeDisplay || (e.timeStart && e.timeEnd ? `${e.timeStart} – ${e.timeEnd}` : 'вечер'),
      summary: e.summary || 'Подробности и программа — в оригинальном посте канала.',
      coverUrl: e.date < cutoffDateIso ? null : validCover,
    };
  });
}

function cleanEmojiJunk(str) {
  return (str || '')
    .replace(/[\u{1F100}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu, ' ')
    .replace(/[▪️▫️➖〰️•◆◇★☆⭐]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPostIdFromUrl(url) {
  if (!url) return null;
  const m = url.match(/t\.me\/sensualcafe\/(\d+)/i);
  return m ? Number(m[1]) : null;
}

/**
 * Extracts clean line-broken text and ordered anchors from a Telegram message node.
 */
function extractMessageTextAndLinks($, $textEl) {
  const innerHtml = ($textEl.html() || '')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n');

  const $frag = cheerio.load(`<div id="__root">${innerHtml}</div>`);
  const $root = $frag('#__root');

  // Collapse custom Telegram animated emoji tags to their fallback text
  $root.find('tg-emoji, i.emoji').each((_, el) => {
    const fallback = $frag(el).text();
    $frag(el).replaceWith(fallback || ' ');
  });

  const links = [];
  $root.find('a').each((_, a) => {
    const href = $frag(a).attr('href') || '';
    const text = $frag(a).text().trim();
    if (href) links.push({ href, text });
  });

  const rawText = $root.text().replace(/\r/g, '');
  const lines = rawText
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim());

  return { rawText, lines, links };
}

/**
 * Parses raw HTML from t.me/s/sensualcafe into structured message records.
 * Strictly grabs AT MOST ONE cover photo URL per message.
 */
export function parseChannelHtml(html) {
  const $ = cheerio.load(html);
  const messages = [];

  $('.tgme_widget_message').each((_, el) => {
    const $m = $(el);
    const dataPost = $m.attr('data-post') || '';
    const idMatch = dataPost.match(/\/(\d+)$/);
    if (!idMatch) return;

    const postId = Number(idMatch[1]);
    const postDateIso = $m.find('time').attr('datetime') || '';
    const forwardedFrom = $m.find('.tgme_widget_message_forwarded_from_name').text().trim() || null;
    const $textEl = $m.find('.tgme_widget_message_text').first();
    const { rawText, lines, links } = extractMessageTextAndLinks($, $textEl);

    // STRICTLY AT MOST 1 COVER IMAGE (first photo or video poster only — never channel avatar)
    let coverUrl = null;
    const mediaSelectors = [
      '.tgme_widget_message_photo_wrap',
      '.tgme_widget_message_video_thumb',
      'i.tgme_widget_message_video_thumb',
      '.tgme_widget_message_roundvideo_thumb',
      '.link_preview_image',
    ];
    for (const sel of mediaSelectors) {
      const style = $m.find(sel).first().attr('style') || '';
      const photoMatch = style.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/i);
      if (photoMatch) {
        coverUrl = photoMatch[1];
        break;
      }
    }
    if (!coverUrl) {
      const poster = $m.find('video[poster]').first().attr('poster') || '';
      if (poster.startsWith('http')) coverUrl = poster;
    }

    const isRestricted =
      /please open telegram to view this post/i.test($m.text()) && rawText.trim().length < 20;

    messages.push({
      postId,
      postUrl: `https://t.me/${CHANNEL}/${postId}`,
      postDateIso,
      postDayIso: postDateIso ? postDateIso.slice(0, 10) : getMoscowTodayIso(),
      forwardedFrom,
      rawText,
      lines,
      links,
      coverUrl, // 0 or 1 URL only
      isRestricted,
    });
  });

  return messages;
}

/**
 * Detects whether a message is a weekly digest ("питер | sens")
 */
function isWeeklyDigest(msg) {
  const lower = msg.rawText.toLowerCase();
  return (
    (lower.includes('питер | sens') || (msg.forwardedFrom || '').toLowerCase().includes('планы на неделю')) &&
    /\d{1,2}\.\d{2}/.test(msg.rawText)
  );
}

/**
 * Parses a "питер | sens" weekly digest into clean event stubs.
 */
export function parseWeeklyDigest(msg) {
  const items = [];
  const refDay = msg.postDayIso || getMoscowTodayIso();

  // Map normalized link text -> { href, text } for quick lookup
  const linkByTitle = new Map();
  for (const l of msg.links) {
    if (
      l.href.includes('t.me/') &&
      !l.href.includes('/ideassens') &&
      !l.href.includes('/addlist/') &&
      !l.text.startsWith('@') &&
      l.text.toLowerCase() !== 'питер | sens'
    ) {
      const key = normalizeTextForMatch(l.text);
      if (key) linkByTitle.set(key, { href: l.href.replace(/\?single$/i, ''), text: l.text.trim() });
    }
  }

  let section = 'evening'; // 'evening' | 'night' | 'day' | 'main'
  let sectionToggleCount = 0;
  let current = null;

  const flushCurrent = () => {
    if (!current) return;
    if (current.title && current.date) {
      items.push(current);
    }
    current = null;
  };

  let digestLines = msg.lines.filter(Boolean);
  // Resilience: if <br> tags were stripped upstream, split on known SensCafe digest markers
  if (digestLines.length <= 3 && msg.rawText.length > 150) {
    const normalized = msg.rawText
      .replace(/(?:🅰️)+/gu, '\n$&\n')
      .replace(/(?:☁️)+/gu, '\n$&\n')
      .replace(/(❤️\s*ГЛАВНЫЕ СОБЫТИЯ)/gi, '\n$1\n')
      .replace(/(ВАЖНО!!!)/gi, '\n$1\n')
      .replace(/(Понедельник|Вторник|Среда|Четверг|Пятница|Суббота|Воскресенье)\s*(\d{1,2}\.\d{2})/gi, '\n$1 $2\n')
      .replace(/(?<!\d)(\d{1,2}\.\d{2})(?!\d)/g, '\n$1\n')
      .replace(/(▪️)/g, '\n$1')
      .replace(/(запись[:\s]*@[A-Za-z0-9_]+)/gi, '\n$1\n')
      .replace(/(Новогодняя Ночь)/gi, '\n$1');
    digestLines = normalized
      .split('\n')
      .map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);
  }

  for (const rawLine of digestLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Stop at footer
    if (/^важно[!]*$/i.test(line) || /перед записью обязательно/i.test(line)) {
      flushCurrent();
      break;
    }

    // Section transitions
    if (/главные события/i.test(line)) {
      flushCurrent();
      section = 'main';
      continue;
    }
    if (/^[🅰️\s]+$/.test(line)) {
      flushCurrent();
      sectionToggleCount += 1;
      if (sectionToggleCount === 1) section = 'evening';
      else if (sectionToggleCount === 2) section = 'night';
      else section = 'day';
      continue;
    }
    if (/^[❤️☁️\s]+$/.test(line)) continue;
    if (/^питер\s*\|\s*sens$/i.test(line)) continue;
    if (/^\d{1,2}\s*[–—-]\s*\d{1,2}\s+[а-яё]+$/i.test(line)) continue;
    if (/^(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)$/i.test(line)) continue;

    // Date marker like "14.12", "Понедельник 14.12", or "17.12 бдсм практикум"
    const dateLineMatch = line.match(
      /^(?:(?:понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)\s+)?(\d{1,2})\.(\d{2})(?:\s+(.+))?$/i
    );
    if (dateLineMatch) {
      flushCurrent();
      const day = Number(dateLineMatch[1]);
      const month = Number(dateLineMatch[2]);
      const date = resolveYearForMonthDay(month, day, refDay);
      const restTitle = (dateLineMatch[3] || '').trim();
      current = {
        date,
        section,
        title: restTitle || '',
        priceParts: [],
        managerHandle: null,
        postUrl: null,
        postId: null,
        notes: [],
      };
      if (restTitle) {
        attachDigestLink(current, restTitle, linkByTitle);
      }
      continue;
    }

    // Special flagship without numeric date (e.g. "Новогодняя Ночь в SensCafe")
    if (section === 'main' && /новогодняя ночь/i.test(line)) {
      flushCurrent();
      const date = resolveYearForMonthDay(12, 31, refDay);
      current = {
        date,
        section: 'main',
        title: 'Новогодняя Ночь в SensCafe',
        priceParts: [],
        managerHandle: null,
        postUrl: null,
        postId: null,
        notes: [],
      };
      attachDigestLink(current, 'Новогодняя Ночь', linkByTitle);
      const inlinePrice = extractInlinePrice(line);
      if (inlinePrice) current.priceParts.push(inlinePrice);
      const inlineMgr = extractManagerHandle(line);
      if (inlineMgr) current.managerHandle = inlineMgr;
      if (/вайбчек/i.test(line)) current.notes.push('Вайб-чек');
      continue;
    }

    if (!current) continue;

    // First non-date, non-bullet line becomes the title if empty
    if (!current.title && !line.startsWith('▪') && !/^запись/i.test(line)) {
      // Split title from inline description after " — "
      const [titlePart, ...descRest] = line.split(/\s+[—–-]\s+(?=[а-яё])/);
      current.title = cleanTitle(titlePart);
      if (descRest.length > 0) {
        const rest = descRest.join(' — ');
        if (/тайм-кафе|руб|₽|\d{3,4}/i.test(rest)) {
          current.priceParts.push(cleanEmojiJunk(rest));
        } else {
          current.notes.push(rest);
        }
      }
      attachDigestLink(current, titlePart, linkByTitle);
      continue;
    }

    // Sub-title line for main events like "большая ночь поцелуев" + "PUNK NIGHT"
    if (
      section === 'main' &&
      current.title &&
      /^[A-ZА-ЯЁ0-9\s!.-]{3,32}$/.test(line) &&
      !/\d{3,4}/.test(line) &&
      !/запись/i.test(line)
    ) {
      current.title = `${current.title}: ${line}`;
      attachDigestLink(current, line, linkByTitle);
      continue;
    }

    // Extract manager handle
    const mgr = extractManagerHandle(line);
    if (mgr && (/запись/i.test(line) || !current.managerHandle)) {
      current.managerHandle = mgr;
    }
    if (/вайб-?чек/i.test(line)) {
      current.notes.push('Вайб-чек');
    }

    // Extract price lines
    const strippedLine = line.replace(/^▪️\s*/, '').trim();
    if (
      !strippedLine.toLowerCase().startsWith('запись') &&
      !strippedLine.toLowerCase().startsWith('в день мероприятия') &&
      !/^вайб-?чек$/i.test(strippedLine)
    ) {
      const cleaned = strippedLine.replace(/▪️\s*запись.*$/i, '').trim();
      if (/тайм-кафе|донат|руб|₽|\d[\d.\s]{2,5}/i.test(cleaned)) {
        current.priceParts.push(cleaned);
      }
    }
  }

  flushCurrent();
  return items;
}

function attachDigestLink(item, text, linkByTitle) {
  const norm = normalizeTextForMatch(text);
  if (!norm) return;
  for (const [k, info] of linkByTitle.entries()) {
    if (norm === k || norm.includes(k) || k.includes(norm)) {
      item.postUrl = info.href;
      item.postId = extractPostIdFromUrl(info.href);
      // If text had glued price/description, snap title to the clean link anchor text
      if (info.text.length >= 4 && (/\d{3,4}/.test(item.title) || item.title.length > info.text.length + 12)) {
        item.title = cleanTitle(info.text);
      }
      return;
    }
  }
}

function cleanTitle(raw) {
  let t = (raw || '')
    .replace(/[\u{1F100}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu, '')
    .replace(/[▪️▫️➖〰️⭐★☆]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function extractManagerHandle(text) {
  if (!text) return null;
  // Prioritize handles near booking keywords
  const bookingLine = text.match(/(?:запис[ьяи]|билет|рег|брон|вопрос|участи)[^\n]{0,60}@([A-Za-z0-9_]{3,})/i);
  if (bookingLine && !IGNORE_HANDLES.has(bookingLine[1].toLowerCase())) {
    return `@${bookingLine[1]}`;
  }
  const allHandles = [...text.matchAll(/@([A-Za-z0-9_]{3,})/g)].map((m) => m[1]);
  for (const h of allHandles) {
    const known = KNOWN_MANAGERS.find((k) => k.toLowerCase() === h.toLowerCase());
    if (known) return `@${known}`;
  }
  for (const h of allHandles) {
    if (!IGNORE_HANDLES.has(h.toLowerCase())) return `@${h}`;
  }
  return null;
}

function extractInlinePrice(text) {
  const m = text.match(/(\d[\d\s.]*\s*(?:р\.?|руб\.?|₽)[^▪️\n]*)/i);
  return m ? m[1].trim() : null;
}

function extractTimeRange(text) {
  // e.g. "19:00–22:30", "с 23:00 до 06:00", "23:30 - 05:00"
  const rangeMatch = text.match(/(?:с\s*)?(\d{1,2}[:.]\d{2})\s*(?:[-–—]|до)\s*(\d{1,2}[:.]\d{2})/i);
  if (rangeMatch) {
    const start = rangeMatch[1].replace('.', ':').padStart(5, '0');
    const end = rangeMatch[2].replace('.', ':').padStart(5, '0');
    return { timeStart: start, timeEnd: end, timeDisplay: `${start} – ${end}` };
  }
  const singleMatch = text.match(/(?:в|начало\s*в?|старт\s*в?)\s*(\d{1,2}[:.]\d{2})/i);
  if (singleMatch) {
    const start = singleMatch[1].replace('.', ':').padStart(5, '0');
    return { timeStart: start, timeEnd: null, timeDisplay: `с ${start}` };
  }
  return { timeStart: null, timeEnd: null, timeDisplay: '' };
}

function extractEventDateFromPost(text, refDayIso) {
  // 1. "18 декабря", "6 января", "22 января 2027"
  const rusMatch = text.match(
    /\b(\d{1,2})\s+(январ[яь]|феврал[яь]|март[а]?|апрел[яь]|ма[яй]|июн[яь]|июл[яь]|август[а]?|сентябр[яь]|октябр[яь]|ноябр[яь]|декабр[яь])(?:\s+(202\d))?/i
  );
  if (rusMatch) {
    const day = Number(rusMatch[1]);
    const monthPrefix = rusMatch[2].toLowerCase().slice(0, 3);
    const month = MONTH_MAP[monthPrefix] || MONTH_MAP[rusMatch[2].toLowerCase().slice(0, 2)];
    if (month && day >= 1 && day <= 31) {
      if (rusMatch[3]) return `${rusMatch[3]}-${pad2(month)}-${pad2(day)}`;
      return resolveYearForMonthDay(month, day, refDayIso);
    }
  }
  // 2. "17.12" or "22.01.2027"
  const dotMatch = text.match(/\b(\d{1,2})\.(\d{2})(?:\.(202\d))?\b/);
  if (dotMatch) {
    const day = Number(dotMatch[1]);
    const month = Number(dotMatch[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      if (dotMatch[3]) return `${dotMatch[3]}-${pad2(month)}-${pad2(day)}`;
      return resolveYearForMonthDay(month, day, refDayIso);
    }
  }
  return null;
}

function extractPriceFromPost(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  // Look for time-cafe tariff
  for (const line of lines) {
    if (/тариф[ау]?\s+тайм-?кафе|тайм-?кафе\s*\+/i.test(line)) {
      const donat = line.match(/доней?ш[еа]н[^,.!\n]*|донат[^,.!\n]*/i);
      return donat ? `Тайм-кафе + ${donat[0].toLowerCase()}` : 'По тарифу тайм-кафе';
    }
  }

  // Collect tiered pricing lines (Ж / М / Пара / Соло)
  const priceLines = [];
  for (const line of lines) {
    if (/в день мероприятия|после \d/i.test(line)) continue;
    if (/(?:соло|девуш|парен|мужч|пар[аы]|билет|вход|стоимост|цена|участие)[^\n]*\d[\d.\s]{2,5}/i.test(line)) {
      priceLines.push(cleanEmojiJunk(line));
    } else if (/^\d[\d.\s]{2,5}\s*(?:р\.?|руб|₽)/i.test(line)) {
      priceLines.push(cleanEmojiJunk(line));
    }
  }
  if (priceLines.length > 0) {
    return priceLines.slice(0, 3).join(' · ').slice(0, 120);
  }

  const fallback = text.match(/(\d[\d\s.]{2,5}\s*(?:₽|руб\.?|р\.))/i);
  return fallback ? fallback[1].replace(/\s+/g, ' ').trim() : 'Уточняйте при записи';
}

function extractTags(text, section, priceStr) {
  const tags = [];
  const lower = text.toLowerCase();
  if (/дресс-?код|костюм|наряд/i.test(lower)) tags.push('Дресс-код');
  if (/вайб-?чек|строгий отбор|отбор/i.test(lower)) tags.push('Вайб-чек');
  if (/для девушек|только девуш|девичник/i.test(lower)) tags.push('Для девушек');
  if (/гендерн\w+\s+баланс|50\/50|7\s*женщин/i.test(lower)) tags.push('Баланс М/Ж');
  if (section === 'night' || /23:[03]0|до 0[56]:00|всю ночь/i.test(lower)) tags.push('Ночная');
  if (/предоплат/i.test(lower)) tags.push('Предоплата');
  const limitMatch = lower.match(/(?:до|всего|максимум|лимит)\s*(\d{1,2})\s*(?:мест|человек|гост|участ)/i);
  if (limitMatch) tags.push(`До ${limitMatch[1]} мест`);
  else if (/16\s*мест|15\s*мест|20\s*мест|30\s*гост/i.test(lower)) {
    const n = lower.match(/(15|16|20|30)\s*(?:мест|гост)/i);
    if (n) tags.push(`До ${n[1]} мест`);
  }
  if (/тайм-?кафе/i.test(priceStr) && !tags.includes('Тайм-кафе')) {
    tags.push('Тайм-кафе');
  }
  return [...new Set(tags)].slice(0, 4);
}

function classifyCategory(title, text, section) {
  const titleLower = (title || '').toLowerCase();
  const hay = `${title} ${text}`.toLowerCase();

  // Check explicit dating / games titles first (before generic "вечеринка" word in body text)
  if (/dating|дейтинг|знакомств|игротека|эротическая\s+игра/i.test(titleLower)) {
    return 'dating';
  }
  if (
    section === 'night' ||
    section === 'main' ||
    /kinky|бдсм\s*бал|punk\s*night|true\s*blood|новогодняя\s*ночь|хогвартс|шалость|ночь\s+поцелуев|кино-?ночь|рагнар[её]к|горячая\s+ночь|поли-?вписка/i.test(
      titleLower
    )
  ) {
    return 'party';
  }
  if (
    /лекци|практикум|мастер-?класс|школа\s+начинающей|терапия|праймал|тантрич|проявленность|психологи|сенспросвет|девичник|фотоартпросвет|сосать или не сосать|доминирован|бондаж|полиамори|свинг|swing/i.test(
      titleLower
    )
  ) {
    return 'practice';
  }
  if (/dating|знакомств|игротека/i.test(hay)) {
    return 'dating';
  }
  if (/вечеринк|бал|ночь/i.test(titleLower)) {
    return 'party';
  }
  return 'timecafe';
}

function detectFlagship(title, text, section, dateIso, currentWeekEndIso, fromDigest = false) {
  // Authoritative rule: if an event is listed in the weekly digest "питер | sens",
  // ONLY events explicitly placed under "❤️ГЛАВНЫЕ СОБЫТИЯ" (section === 'main') are flagship!
  // Regular club night events (e.g. kinky night, бдсм бал in section === 'night') are NOT flagship.
  if (fromDigest) {
    return section === 'main';
  }

  const hay = `${title} ${text}`.toLowerCase();
  // Chamber/recurring club nights (up to 30 guests) are never flagship unless digest puts them in ГЛАВНЫЕ СОБЫТИЯ
  if (/камерн|kinky\s*night|бдсм\s*бал/i.test(hay)) {
    return false;
  }

  // Standalone announcements scheduled beyond the current week's digest
  if (dateIso > currentWeekEndIso) {
    if (
      /новогодняя\s*ночь|true\s*blood|хогвартс|замышляю\s+только\s+шалость|punk\s*night|большая\s+(?:ночь|тактильная|вечеринка)/i.test(
        hay
      )
    ) {
      return true;
    }
    // Large standalone future night party with high solo ticket price (>= 4500 ₽)
    const soloPrice = text.match(/(?:соло|билет|вход)[^\n]{0,20}(\d[\d\s.]{3,5})\s*(?:₽|руб|р\.)/i);
    const numPrice = soloPrice ? Number(soloPrice[1].replace(/[\s.]/g, '')) : 0;
    if (/вечеринк|ноч[ьи]/i.test(hay) && numPrice >= 4500) {
      return true;
    }
  }

  return false;
}

function buildConciseSummary(rawText, title) {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^[➖〰️⭐️❤️🔹🔸🔥🖤🤩🔤\s]+$/u.test(l)) return false;
      if (/^(инфо|запись|стоимость|цена|где|когда|адрес|билеты|дата)[:\s]/i.test(l)) return false;
      if (/^@[a-z0-9_]+$/i.test(l)) return false;
      if (/^#\S+/.test(l)) return false;
      if (normalizeTextForMatch(l) === normalizeTextForMatch(title)) return false;
      return true;
    })
    .map((l) =>
      l
        .replace(/https?:\/\/\S+/g, '')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((l) => l.length > 18);

  const joined = lines.slice(0, 3).join(' ');
  if (joined.length <= 240) return joined || 'Подробности и полная программа — в оригинальном посте канала.';
  return `${joined.slice(0, 237).replace(/\s+\S*$/, '')}…`;
}

/**
 * Checks if a standalone post is noise / reminder / non-event and should NOT create a new event.
 */
function isNonEventOrNoisePost(msg) {
  if (msg.isRestricted) return true;
  if (isWeeklyDigest(msg)) return true;

  const lower = msg.rawText.toLowerCase();
  const fwd = (msg.forwardedFrom || '').toLowerCase();

  // Essays & values posts
  if (fwd.includes('жить вместе')) return true;
  // Photo recaps
  if (/красивое-показываем|фотоотч[её]т/i.test(lower)) return true;
  // Pure reminders / promos / dress-code / chat launches / weekend roundups / teasers
  const firstClean = cleanEmojiJunk(msg.lines[0] || '');
  if (
    /^(напоминалка|уже завтра|чатик|дресс-код на|тематические выходные|жаркие выходные|жаркая суббота|анонс мероприятий|каждую пятницу|воскресные делишки|целовать фореста|целоваться и пиздиться|а можно без костюма|мур мяу|приветствую вас|а ты когда-нибудь|ежедневный пророк)/i.test(
      firstClean
    )
  ) {
    return true;
  }
  if (/^\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2}$/.test(firstClean)) return true;
  if (/чатик .* запущен|дресс-код на/i.test(lower) && lower.length < 900) return true;
  if (/напоминалка|воскресные делишки|тематические выходные|жаркие выходные/i.test(lower)) return true;

  return false;
}

function normalizePriceFromDigest(priceParts) {
  if (!priceParts || priceParts.length === 0) return 'Уточняйте при записи';
  const joined = priceParts.join(' · ').replace(/\s+/g, ' ').trim();
  if (/тарифу\s+тайм-кафе/i.test(joined)) return 'Тайм-кафе + донейшен';
  return joined.slice(0, 120);
}

function defaultTimeForSection(section) {
  if (section === 'night') return { timeStart: '23:00', timeEnd: '06:00', timeDisplay: '23:00 – 06:00' };
  if (section === 'day') return { timeStart: '14:00', timeEnd: '17:00', timeDisplay: '14:00 – 17:00' };
  return { timeStart: '19:00', timeEnd: '22:30', timeDisplay: '19:00 – 22:30' };
}

/**
 * Main pipeline: builds clean CalendarEvent[] from scraped Telegram messages + previous history.
 * Respects admin edits (editedByAdmin), tombstones (deleted/hidden events never return),
 * and enriches manual "coming_soon" events automatically when their Telegram post is published.
 */
export function buildEventsDataset({
  messages,
  existingEvents = [],
  tombstones = [],
  themes = DEFAULT_THEMES,
  overridesConfig = {},
  now = new Date(),
}) {
  const todayIso = getMoscowTodayIso(now);
  const currentWeekStart = getMondayOfWeek(todayIso);
  const currentWeekEnd = addDays(currentWeekStart, 6);

  const msgById = new Map(messages.map((m) => [m.postId, m]));
  const eventsByKey = new Map();

  // Seed with existing history first (so older weeks & admin edits survive)
  for (const prev of existingEvents) {
    eventsByKey.set(prev.id, { ...prev, status: prev.status || 'active' });
  }

  // Build combined tombstone list including any existing hidden events
  const effectiveTombstones = [...tombstones];
  for (const ev of eventsByKey.values()) {
    if (ev.status === 'hidden') {
      effectiveTombstones.push({
        postId: ev.postId || null,
        date: ev.date,
        titleNorm: normalizeTextForMatch(ev.title),
        hiddenAt: now.toISOString(),
      });
    }
  }

  const isPlaceholderPrice = (p) => !p || p === 'Уточняйте при записи';
  const isPlaceholderSummary = (s) =>
    !s || s.startsWith('Подробности и программа') || s.startsWith('Подробности и полная программа');

  const mergeIncomingEvent = (key, incoming) => {
    const prev = eventsByKey.get(key);
    if (!prev) {
      eventsByKey.set(key, { ...incoming, status: incoming.status || 'active' });
      return;
    }

    // Never resurrect hidden events
    if (prev.status === 'hidden') return;

    // Admin-edited or manual event: preserve all admin fields, only enrich missing post link / cover!
    if (prev.editedByAdmin || prev.manual) {
      const nextStatus =
        prev.status === 'coming_soon' && incoming.postUrl ? 'active' : prev.status || 'active';
      const keepAdminCover =
        typeof prev.coverUrl === 'string' && prev.coverUrl.startsWith('data:image/');
      eventsByKey.set(key, {
        ...prev,
        postId: prev.postId || incoming.postId || null,
        postUrl: prev.postUrl || incoming.postUrl || null,
        coverUrl: keepAdminCover ? prev.coverUrl : incoming.coverUrl || prev.coverUrl || null,
        sourceChannel: prev.sourceChannel || incoming.sourceChannel || null,
        fromDigest: prev.fromDigest || incoming.fromDigest,
        status: nextStatus,
      });
      return;
    }

    const bestPrice = !isPlaceholderPrice(incoming.price)
      ? incoming.price
      : prev.price || incoming.price;
    const bestSummary = !isPlaceholderSummary(incoming.summary)
      ? incoming.summary
      : prev.summary || incoming.summary;
    const bestTimeStart = incoming.timeStart ?? prev.timeStart ?? null;
    const bestTimeEnd = incoming.timeEnd ?? prev.timeEnd ?? null;
    const bestTimeDisplay =
      incoming.timeDisplay && incoming.timeDisplay !== 'вечер'
        ? incoming.timeDisplay
        : prev.timeDisplay || incoming.timeDisplay || 'вечер';
    const bestManager =
      incoming.managerHandle && incoming.managerHandle !== '@senscafe'
        ? incoming.managerHandle
        : prev.managerHandle || incoming.managerHandle || '@senscafe';

    eventsByKey.set(key, {
      ...prev,
      ...incoming,
      title: incoming.title || prev.title,
      themes:
        Array.isArray(incoming.themes) && incoming.themes.length > 0
          ? incoming.themes
          : prev.themes,
      category: incoming.category || prev.category,
      price: bestPrice,
      summary: bestSummary,
      managerHandle: bestManager,
      tags:
        Array.isArray(incoming.tags) && incoming.tags.length > 0
          ? incoming.tags
          : prev.tags || [],
      timeStart: bestTimeStart,
      timeEnd: bestTimeEnd,
      timeDisplay: bestTimeDisplay,
      isFlagship: Boolean(incoming.isFlagship || prev.isFlagship),
      status: prev.status || incoming.status || 'active',
      coverUrl: incoming.coverUrl || prev.coverUrl || null,
    });
  };

  // 1. Parse all weekly digests (authoritative week skeleton)
  const digests = messages.filter(isWeeklyDigest);
  const coveredPostIds = new Set();
  const digestWeeksCovered = new Set();

  for (const digestMsg of digests) {
    const digestItems = parseWeeklyDigest(digestMsg);
    for (const item of digestItems) {
      if (item.section !== 'main') {
        digestWeeksCovered.add(getMondayOfWeek(item.date));
      }
      const linkedMsg = item.postId ? msgById.get(item.postId) : null;
      if (item.postId) coveredPostIds.add(item.postId);

      // Skip if tombstoned by an admin
      if (isTombstoned(effectiveTombstones, { postId: item.postId, date: item.date, title: item.title })) {
        continue;
      }

      // Also check if another scraped post matches same date + similar title
      let matchedMsg = linkedMsg;
      if (!matchedMsg) {
        const itemNorm = normalizeTextForMatch(item.title);
        matchedMsg = messages.find((m) => {
          if (isNonEventOrNoisePost(m)) return false;
          const mDate = extractEventDateFromPost(m.rawText, m.postDayIso);
          if (mDate !== item.date) return false;
          const mNorm = normalizeTextForMatch(m.rawText.slice(0, 260));
          return itemNorm.split(' ').some((w) => w.length >= 4 && mNorm.includes(w));
        });
        if (matchedMsg) coveredPostIds.add(matchedMsg.postId);
      }

      const postText = matchedMsg && !matchedMsg.isRestricted ? matchedMsg.rawText : '';
      const timeInfo = postText ? extractTimeRange(postText) : { timeStart: null, timeEnd: null, timeDisplay: '' };
      const finalTime = timeInfo.timeStart ? timeInfo : defaultTimeForSection(item.section);

      const price =
        item.priceParts.length > 0
          ? normalizePriceFromDigest(item.priceParts)
          : postText
            ? extractPriceFromPost(postText)
            : 'Уточняйте при записи';

      const managerHandle =
        item.managerHandle || (postText ? extractManagerHandle(postText) : null) || '@senscafe';

      const tags = [
        ...new Set([...item.notes, ...extractTags(postText, item.section, price)]),
      ].slice(0, 4);
      const eventThemes = classifyEventThemes(
        {
          title: item.title,
          text: postText,
          tags,
          section: item.section,
          sourceChannel: matchedMsg?.forwardedFrom || '',
          timeStart: finalTime.timeStart || '',
        },
        themes
      );
      const category = eventThemes[0] || classifyCategory(item.title, postText, item.section);
      const isFlagship = detectFlagship(item.title, postText, item.section, item.date, currentWeekEnd, true);

      const summary = postText
        ? buildConciseSummary(postText, item.title)
        : matchedMsg?.isRestricted || (item.postUrl || '').includes('bastion_f22')
          ? 'Закрытое событие канала bastión — подробное описание доступно при открытии поста в Telegram.'
          : 'Подробности и программа — в оригинальном посте канала.';

      const slug = normalizeTextForMatch(item.title).replace(/\s+/g, '-').slice(0, 32);
      const stableId = item.postId ? `post-${item.postId}` : `digest-${item.date}-${slug}`;

      // Deduplicate against an existing event on the same date with overlapping title (including manual admin events!)
      const dupKey = findDuplicateKey(eventsByKey, item.date, item.title, item.postId);
      const key = dupKey || stableId;

      mergeIncomingEvent(key, {
        id: key,
        postId: item.postId || matchedMsg?.postId || null,
        postUrl: item.postUrl || matchedMsg?.postUrl || digestMsg.postUrl,
        title: cleanTitle(item.title),
        date: item.date,
        timeStart: finalTime.timeStart,
        timeEnd: finalTime.timeEnd,
        timeDisplay: finalTime.timeDisplay,
        themes: eventThemes,
        category,
        status: 'active',
        isFlagship,
        summary,
        price,
        managerHandle,
        tags,
        coverUrl: matchedMsg?.coverUrl || null,
        sourceChannel:
          matchedMsg?.forwardedFrom || ((item.postUrl || '').includes('bastion') ? 'bastión' : null),
        isRestrictedPreview: Boolean(matchedMsg?.isRestricted || (item.postUrl || '').includes('bastion_f22')),
        fromDigest: true,
      });
    }
  }

  // Remove any previously saved non-digest, non-admin noise inside weeks that now have an authoritative digest
  for (const [k, ev] of [...eventsByKey.entries()]) {
    if (!ev.fromDigest && !ev.editedByAdmin && !ev.manual && digestWeeksCovered.has(getMondayOfWeek(ev.date))) {
      eventsByKey.delete(k);
    }
  }

  // 2. Parse standalone event announcements not yet covered by digests (mainly next week & future flagships)
  for (const msg of messages) {
    if (coveredPostIds.has(msg.postId)) continue;
    if (isNonEventOrNoisePost(msg)) continue;

    const eventDate = extractEventDateFromPost(msg.rawText, msg.postDayIso);
    if (!eventDate) continue;

    // Extract best title from first meaningful line
    const firstTitleLine = msg.lines.find((l) => {
      const cleaned = cleanTitle(l);
      return cleaned.length >= 4 && !/^\d{1,2}[:.]\d{2}/.test(cleaned);
    });
    const title = cleanTitle(firstTitleLine || '');
    if (!title || title.length < 4) continue;

    // Skip if tombstoned by an admin
    if (isTombstoned(effectiveTombstones, { postId: msg.postId, date: eventDate, title })) {
      continue;
    }

    // Check if this post matches an existing event (e.g. a manual "coming_soon" card created by an admin!)
    const dupKey = findDuplicateKey(eventsByKey, eventDate, title, msg.postId);
    if (dupKey) {
      mergeIncomingEvent(dupKey, {
        id: dupKey,
        postId: msg.postId,
        postUrl: msg.postUrl,
        title: title.slice(0, 80),
        date: eventDate,
        coverUrl: msg.coverUrl || null,
        sourceChannel: msg.forwardedFrom || null,
      });
      continue;
    }

    // If this week already has an authoritative weekly digest "питер | sens", skip standalone posts to avoid promo/teaser noise
    if (digestWeeksCovered.has(getMondayOfWeek(eventDate))) continue;

    const timeInfo = extractTimeRange(msg.rawText);
    const section = timeInfo.timeStart && Number(timeInfo.timeStart.slice(0, 2)) >= 22 ? 'night' : 'evening';
    const price = extractPriceFromPost(msg.rawText);
    const managerHandle = extractManagerHandle(msg.rawText) || '@senscafe';
    const tags = extractTags(msg.rawText, section, price);
    const eventThemes = classifyEventThemes(
      {
        title,
        text: msg.rawText,
        tags,
        section,
        sourceChannel: msg.forwardedFrom || '',
        timeStart: timeInfo.timeStart || '',
      },
      themes
    );
    const category = eventThemes[0] || classifyCategory(title, msg.rawText, section);
    const isFlagship = detectFlagship(title, msg.rawText, section, eventDate, currentWeekEnd, false);

    const id = `post-${msg.postId}`;
    mergeIncomingEvent(id, {
      id,
      postId: msg.postId,
      postUrl: msg.postUrl,
      title: title.slice(0, 80),
      date: eventDate,
      timeStart: timeInfo.timeStart,
      timeEnd: timeInfo.timeEnd,
      timeDisplay: timeInfo.timeDisplay || 'вечер',
      themes: eventThemes,
      category,
      status: 'active',
      isFlagship,
      summary: buildConciseSummary(msg.rawText, title),
      price,
      managerHandle,
      tags,
      coverUrl: msg.coverUrl || null,
      sourceChannel: msg.forwardedFrom || null,
      fromDigest: false,
    });
  }

  // 3. Apply overrides.json (optional manual tweaks/hides/additions)
  const hideSet = new Set((overridesConfig.hidePostIds || []).map(Number));
  const fieldOverrides = overridesConfig.overrides || {};
  const manualEvents = overridesConfig.manualEvents || [];

  for (const mEvt of manualEvents) {
    if (mEvt.id) eventsByKey.set(mEvt.id, { ...mEvt });
  }

  let events = [...eventsByKey.values()]
    .filter((e) => !(e.postId && hideSet.has(e.postId)))
    .map((e) => {
      const patch = fieldOverrides[e.id] || (e.postId ? fieldOverrides[String(e.postId)] : null);
      return patch ? { ...e, ...patch } : e;
    });

  // 4. STRICT MEDIA & THEME CLEANUP PASS
  //    Rule A: Strictly at most ONE cover image URL (string | null).
  //    Rule B: For past days (date < todayIso in MSK), ALWAYS strip coverUrl to null!
  events = enforceCoverRules(events, todayIso, themes);

  // Sort chronologically by date, then timeStart
  events.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.timeStart || '99:99').localeCompare(b.timeStart || '99:99');
  });

  return {
    channel: CHANNEL,
    channelTitle: 'SensCafe 18+',
    updatedAt: now.toISOString(),
    todayIso,
    currentWeekStart,
    themes,
    events,
  };
}

function findDuplicateKey(map, date, title, postId) {
  const norm = normalizeTextForMatch(title);
  const words = norm.split(' ').filter((w) => w.length >= 4);

  for (const [k, ev] of map.entries()) {
    if (postId && ev.postId === postId) return k;
    if (ev.date !== date) continue;
    const evNorm = normalizeTextForMatch(ev.title);
    if (evNorm === norm || evNorm.includes(norm) || norm.includes(evNorm)) return k;
    if (words.length > 0 && words.filter((w) => evNorm.includes(w)).length >= Math.min(2, words.length)) {
      return k;
    }
  }
  return null;
}

export async function fetchChannelPages() {
  const allMessages = new Map();
  let beforeId = null;
  const cutoffIso = addDays(getMoscowTodayIso(), -BACKFILL_DAYS);

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = beforeId
      ? `https://t.me/s/${CHANNEL}?before=${beforeId}`
      : `https://t.me/s/${CHANNEL}`;

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`Telegram responded with HTTP ${res.status} for ${url}`);
    }

    const html = await res.text();
    const msgs = parseChannelHtml(html);
    if (msgs.length === 0) break;

    let minId = Infinity;
    let oldestDay = '9999-99-99';

    for (const m of msgs) {
      allMessages.set(m.postId, m);
      if (m.postId < minId) minId = m.postId;
      if (m.postDayIso && m.postDayIso < oldestDay) oldestDay = m.postDayIso;
    }

    if (!Number.isFinite(minId) || minId === beforeId) break;
    beforeId = minId;

    if (oldestDay < cutoffIso) break;
    // Gentle pause between pages
    await new Promise((r) => setTimeout(r, 400));
  }

  return [...allMessages.values()].sort((a, b) => a.postId - b.postId);
}

async function loadJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function main() {
  const existingPayload = await loadJsonSafe(OUTPUT_PATH, { events: [] });
  const overridesConfig = await loadJsonSafe(OVERRIDES_PATH, {});

  const fromHtmlArgIdx = process.argv.indexOf('--from-html');
  let messages = [];

  if (fromHtmlArgIdx !== -1 && process.argv[fromHtmlArgIdx + 1]) {
    const html = await fs.readFile(process.argv[fromHtmlArgIdx + 1], 'utf8');
    messages = parseChannelHtml(html);
  } else {
    try {
      messages = await fetchChannelPages();
      console.log(`[sync] Fetched ${messages.length} messages from @${CHANNEL}`);
    } catch (err) {
      console.warn(`[sync] Could not reach t.me/s/${CHANNEL}: ${err.message}`);
      console.warn('[sync] Keeping existing events.json and running past-week cover cleanup pass.');
      messages = [];
    }
  }

  const payload = buildEventsDataset({
    messages,
    existingEvents: existingPayload.events || [],
    themes: existingPayload.themes || DEFAULT_THEMES,
    overridesConfig,
  });

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const withCovers = payload.events.filter((e) => Boolean(e.coverUrl)).length;
  const pastCount = payload.events.filter((e) => e.date < payload.todayIso).length;
  console.log(
    `[sync] Wrote ${payload.events.length} events (${pastCount} past text-only, ${withCovers} current/upcoming with single cover) -> public/events.json`
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error('[sync] Fatal error:', err);
    process.exit(1);
  });
}
