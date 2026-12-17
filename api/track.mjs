import { readJsonBody, readStore, sendJson } from './_lib/store.mjs';
import { resolveAdminContext, resolveAnonymousVisitorHash } from './_lib/telegramAuth.mjs';
import { recordAnalyticsEvent } from './_lib/analytics.mjs';

const ALLOWED_TYPES = new Set([
  'app_open',
  'event_open',
  'event_book',
  'event_post',
  'rules_open',
  'past_week',
  'filter_click',
]);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const type = String(body.type || '').trim();
    if (!ALLOWED_TYPES.has(type)) {
      return sendJson(res, 400, { error: 'Unknown event type' });
    }

    // Exclude admins & moderators from guest analytics so numbers stay 100% honest
    const store = await readStore();
    const { isStaff } = resolveAdminContext(req, store.admins);
    if (isStaff && process.env.VERCEL) {
      return sendJson(res, 200, { ok: true, skipped: 'staff' });
    }

    const visitorHash = resolveAnonymousVisitorHash(req, body.clientId);
    await recordAnalyticsEvent({
      type,
      eventId: body.eventId,
      category: body.category,
      visitorHash,
    });

    return sendJson(res, 200, { ok: true });
  } catch (err) {
    console.error('[api/track] Error:', err);
    return sendJson(res, 200, { ok: false });
  }
}
