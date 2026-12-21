import { readStore, sendJson, writeStore } from './_lib/store.mjs';
import { isValidSyncSecret, resolveAdminContext } from './_lib/telegramAuth.mjs';
import { buildEventsDataset, fetchChannelPages } from '../scripts/sync-channel.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const store = await readStore();
    const { isAdmin } = resolveAdminContext(req, store.admins);
    const hasSecret = isValidSyncSecret(req);

    if (!isAdmin && !hasSecret) {
      return sendJson(res, 403, { error: 'Недостаточно прав для запуска синхронизации' });
    }

    let messages = [];
    let warning = null;
    try {
      messages = await fetchChannelPages();
    } catch (err) {
      warning = `Не удалось подключиться к t.me/s/sensualcafe: ${err?.message || 'timeout'}`;
    }

    const merged = buildEventsDataset({
      messages,
      existingEvents: store.events,
      tombstones: store.tombstones,
      themes: store.themes,
    });

    const cleanedEvents = merged.events.filter(
      (e) => e.editedByAdmin || !/^ежедневный пророк$/i.test(e.title || '')
    );

    const saved = await writeStore(
      {
        ...store,
        updatedAt: merged.updatedAt,
        todayIso: merged.todayIso,
        currentWeekStart: merged.currentWeekStart,
        events: cleanedEvents,
      },
      { forceReclassify: true }
    );

    return sendJson(res, 200, {
      ok: true,
      fetchedMessages: messages.length,
      totalEvents: saved.events.length,
      updatedAt: saved.updatedAt,
      warning,
    });
  } catch (err) {
    console.error('[api/sync] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Sync failed' });
  }
}
