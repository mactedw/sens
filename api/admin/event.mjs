import crypto from 'node:crypto';
import { readJsonBody, readStore, sendJson, writeStore } from '../_lib/store.mjs';
import { resolveAdminContext } from '../_lib/telegramAuth.mjs';
import { normalizeTextForMatch } from '../../scripts/sync-channel.mjs';

const VALID_STATUSES = new Set(['active', 'coming_soon', 'sold_out', 'cancelled', 'hidden']);

function extractPostId(url) {
  if (!url) return null;
  const m = String(url).match(/t\.me\/sensualcafe\/(\d+)/i);
  return m ? Number(m[1]) : null;
}

function buildTimeDisplay(timeStart, timeEnd, fallback) {
  if (timeStart && timeEnd) return `${timeStart} – ${timeEnd}`;
  if (timeStart) return `с ${timeStart}`;
  return (fallback || 'вечер').trim();
}

function addTombstone(tombstones, event) {
  const titleNorm = normalizeTextForMatch(event.title);
  const exists = tombstones.some(
    (t) =>
      (event.postId && t.postId === event.postId) ||
      (t.date === event.date && t.titleNorm === titleNorm)
  );
  if (!exists) {
    tombstones.push({
      postId: event.postId || null,
      date: event.date,
      titleNorm,
      hiddenAt: new Date().toISOString(),
    });
  }
}

function removeMatchingTombstones(tombstones, event) {
  const titleNorm = normalizeTextForMatch(event.title);
  return tombstones.filter((t) => {
    if (event.postId && t.postId === event.postId) return false;
    if (t.date === event.date && t.titleNorm === titleNorm) return false;
    return true;
  });
}

export default async function handler(req, res) {
  try {
    const store = await readStore();
    const { isAdmin } = resolveAdminContext(req, store.admins);
    if (!isAdmin) {
      return sendJson(res, 403, { error: 'Доступ только для администраторов SensCafe' });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const date = String(body.date || '').trim();

      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return sendJson(res, 400, { error: 'Укажите название и корректную дату (YYYY-MM-DD)' });
      }

      const validThemeIds = new Set((store.themes || []).map((t) => t.id));
      const fallbackThemeId = store.themes?.[0]?.id || 'party';

      const requestedThemes = Array.isArray(body.themes)
        ? body.themes.map((t) => String(t).trim()).filter((id) => validThemeIds.has(id))
        : [];
      const themes =
        requestedThemes.length > 0
          ? [...new Set(requestedThemes)].slice(0, 3)
          : validThemeIds.has(body.category)
            ? [body.category]
            : [fallbackThemeId];
      const category = themes[0];
      const status = VALID_STATUSES.has(body.status) ? body.status : 'active';
      const timeStart = body.timeStart ? String(body.timeStart).trim().slice(0, 5) : null;
      const timeEnd = body.timeEnd ? String(body.timeEnd).trim().slice(0, 5) : null;
      const timeDisplay = buildTimeDisplay(timeStart, timeEnd, body.timeDisplay);

      const postUrl = body.postUrl ? String(body.postUrl).trim() : null;
      const postId = body.postId ? Number(body.postId) : extractPostId(postUrl);

      let coverUrl = null;
      if (typeof body.coverUrl === 'string' && body.coverUrl.trim()) {
        const trimmed = body.coverUrl.trim();
        if (trimmed.startsWith('data:image/') && trimmed.length > 220 * 1024) {
          return sendJson(res, 400, { error: 'Обложка слишком большая — попробуйте другое фото' });
        }
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:image/')) {
          coverUrl = trimmed;
        }
      }

      const managerRaw = String(body.managerHandle || '@senscafe').trim();
      const managerHandle = managerRaw.startsWith('@') ? managerRaw : `@${managerRaw}`;

      const tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
        : String(body.tags || '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 6);

      const existingIdx = body.id ? store.events.findIndex((e) => e.id === body.id) : -1;
      const isNew = existingIdx === -1;
      const id = isNew ? `manual-${date}-${crypto.randomBytes(3).toString('hex')}` : store.events[existingIdx].id;
      const prev = isNew ? null : store.events[existingIdx];

      const savedEvent = {
        id,
        postId: postId ?? prev?.postId ?? null,
        postUrl: postUrl || null,
        title: title.slice(0, 120),
        date,
        timeStart,
        timeEnd,
        timeDisplay,
        themes,
        themesLocked: true,
        category,
        status,
        isFlagship: Boolean(body.isFlagship),
        summary: String(body.summary || '').trim().slice(0, 600) || 'Подробности уточняйте у менеджера записи.',
        price: String(body.price || '').trim().slice(0, 140) || 'Уточняйте при записи',
        managerHandle,
        tags,
        coverUrl: date < store.todayIso ? null : coverUrl,
        sourceChannel: body.sourceChannel ? String(body.sourceChannel).trim() : prev?.sourceChannel || 'SensCafe 18+',
        isRestrictedPreview: prev?.isRestrictedPreview || false,
        fromDigest: prev?.fromDigest || false,
        editedByAdmin: true,
        manual: isNew ? true : Boolean(prev?.manual),
      };

      if (isNew) {
        store.events.push(savedEvent);
      } else {
        store.events[existingIdx] = savedEvent;
      }

      // Sync tombstones with hidden/unhidden state
      if (savedEvent.status === 'hidden') {
        addTombstone(store.tombstones, savedEvent);
      } else {
        store.tombstones = removeMatchingTombstones(store.tombstones, savedEvent);
      }

      store.updatedAt = new Date().toISOString();
      const savedStore = await writeStore(store);
      const finalEvent = savedStore.events.find((e) => e.id === id) || savedEvent;

      return sendJson(res, 200, { ok: true, event: finalEvent, updatedAt: savedStore.updatedAt });
    }

    if (req.method === 'DELETE') {
      const urlObj = new URL(req.url, 'http://localhost');
      const id = urlObj.searchParams.get('id');
      const hard = urlObj.searchParams.get('hard') === '1';

      if (!id) {
        return sendJson(res, 400, { error: 'Missing event id' });
      }

      const idx = store.events.findIndex((e) => e.id === id);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'Event not found' });
      }

      const target = store.events[idx];
      if (hard && target.manual && !target.postId) {
        store.events.splice(idx, 1);
      } else {
        // Tombstone hide: parser will NEVER resurrect this post again
        store.events[idx] = { ...target, status: 'hidden', editedByAdmin: true };
        addTombstone(store.tombstones, target);
      }

      store.updatedAt = new Date().toISOString();
      const savedStore = await writeStore(store);
      return sendJson(res, 200, { ok: true, id, updatedAt: savedStore.updatedAt });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/admin/event] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
}
