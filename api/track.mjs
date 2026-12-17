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

let cachedAdmins = { ts: 0, list: [] };

async function getAdminsFast() {
  if (Date.now() - cachedAdmins.ts < 30_000) {
    return cachedAdmins.list;
  }
  const store = await readStore();
  cachedAdmins = { ts: Date.now(), list: store.admins || [] };
  return cachedAdmins.list;
}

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

    // Support initData passed either in header (fetch) or JSON body (sendBeacon)
    const effectiveReq =
      !req.headers?.['x-telegram-init-data'] && body.initData
        ? {
            ...req,
            headers: {
              ...req.headers,
              'x-telegram-init-data': String(body.initData),
            },
          }
        : req;

    // Exclude admins & moderators from guest analytics so numbers stay 100% honest
    const hasInitData = Boolean(effectiveReq.headers?.['x-telegram-init-data']);
    if (hasInitData) {
      const admins = await getAdminsFast();
      const { isStaff } = resolveAdminContext(effectiveReq, admins);
      if (isStaff && process.env.VERCEL) {
        return sendJson(res, 200, { ok: true, skipped: 'staff' });
      }
    }

    const visitorHash = resolveAnonymousVisitorHash(effectiveReq, body.clientId);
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
