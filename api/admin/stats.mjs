import { readStore, sendJson } from '../_lib/store.mjs';
import { resolveAdminContext } from '../_lib/telegramAuth.mjs';
import { readAnalyticsSummary } from '../_lib/analytics.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const store = await readStore();
    const { isFullAdmin } = resolveAdminContext(req, store.admins);
    if (!isFullAdmin) {
      return sendJson(res, 403, { error: 'Статистика доступна только администраторам' });
    }

    const stats = await readAnalyticsSummary(store.events, store.themes);
    return sendJson(res, 200, { ok: true, stats });
  } catch (err) {
    console.error('[api/admin/stats] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Failed to load stats' });
  }
}
