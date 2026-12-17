import { getStorageMode, readStore, sendJson } from './_lib/store.mjs';
import { resolveAdminContext } from './_lib/telegramAuth.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const store = await readStore();
    const { isAdmin, adminUser } = resolveAdminContext(req, store.admins);

    const hiddenCount = store.events.filter((e) => e.status === 'hidden').length;
    const events = isAdmin
      ? store.events
      : store.events.filter((e) => e.status !== 'hidden');

    return sendJson(res, 200, {
      channel: store.channel,
      channelTitle: store.channelTitle,
      updatedAt: store.updatedAt,
      currentWeekStart: store.currentWeekStart,
      events,
      rules: store.rules,
      isAdmin,
      adminUser,
      storageMode: getStorageMode(),
      hiddenCount: isAdmin ? hiddenCount : undefined,
    });
  } catch (err) {
    console.error('[api/events] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Failed to load events' });
  }
}
