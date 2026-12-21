import crypto from 'node:crypto';
import { readJsonBody, readStore, sendJson, writeStore } from '../_lib/store.mjs';
import { resolveAdminContext } from '../_lib/telegramAuth.mjs';
import {
  DEFAULT_THEMES,
  THEME_COLOR_PALETTE,
  THEME_ICON_KEYS,
} from '../../scripts/themes-presets.mjs';

const VALID_COLORS = new Set(Object.keys(THEME_COLOR_PALETTE));
const VALID_ICONS = new Set(THEME_ICON_KEYS);

function slugifyId(raw) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 28);
  return clean || `theme-${crypto.randomBytes(3).toString('hex')}`;
}

export default async function handler(req, res) {
  try {
    const store = await readStore();
    const { isFullAdmin } = resolveAdminContext(req, store.admins);
    if (!isFullAdmin) {
      return sendJson(res, 403, { error: 'Управлять тематиками могут только администраторы' });
    }

    if (req.method === 'GET') {
      return sendJson(res, 200, { ok: true, themes: store.themes });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readJsonBody(req);

    if (body.resetDefaults === true) {
      store.themes = DEFAULT_THEMES;
      const saved = await writeStore(store, { forceReclassify: true });
      return sendJson(res, 200, {
        ok: true,
        themes: saved.themes,
        totalEvents: saved.events.length,
      });
    }

    const rawThemes = Array.isArray(body.themes) ? body.themes : [];
    if (rawThemes.length === 0) {
      return sendJson(res, 400, { error: 'Должна остаться хотя бы одна тематика' });
    }
    if (rawThemes.length > 20) {
      return sendJson(res, 400, { error: 'Максимум 20 тематик' });
    }

    const seenIds = new Set();
    const sanitized = [];

    for (const item of rawThemes) {
      const label = String(item?.label || '').trim().slice(0, 44);
      if (!label) continue;

      let id = slugifyId(item?.id);
      if (seenIds.has(id)) {
        id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
      }
      seenIds.add(id);

      const shortLabel = String(item?.shortLabel || label).trim().slice(0, 24) || label.slice(0, 24);
      const colorKey = VALID_COLORS.has(item?.colorKey) ? item.colorKey : 'amber';
      const iconKey = VALID_ICONS.has(item?.iconKey) ? item.iconKey : 'sparkles';

      const keywords = Array.isArray(item?.keywords)
        ? item.keywords
            .map((k) => String(k || '').trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 40)
        : String(item?.keywords || '')
            .split(',')
            .map((k) => k.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 40);

      sanitized.push({
        id,
        label,
        shortLabel,
        colorKey,
        iconKey,
        keywords,
      });
    }

    if (sanitized.length === 0) {
      return sendJson(res, 400, { error: 'Укажите название хотя бы одной тематики' });
    }

    store.themes = sanitized;
    const saved = await writeStore(store, { forceReclassify: Boolean(body.reclassify) });

    return sendJson(res, 200, {
      ok: true,
      themes: saved.themes,
      totalEvents: saved.events.length,
    });
  } catch (err) {
    console.error('[api/admin/themes] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Failed to save themes' });
  }
}
