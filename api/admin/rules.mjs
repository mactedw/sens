import { DEFAULT_RULES, readJsonBody, readStore, sendJson, writeStore } from '../_lib/store.mjs';
import { resolveAdminContext } from '../_lib/telegramAuth.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const store = await readStore();
    const { isFullAdmin } = resolveAdminContext(req, store.admins);
    if (!isFullAdmin) {
      return sendJson(res, 403, { error: 'Изменять правила могут только администраторы' });
    }

    const body = await readJsonBody(req);
    const heading = String(body.heading || '').trim().slice(0, 120);
    if (!heading) {
      return sendJson(res, 400, { error: 'Укажите заголовок раздела правил' });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .map((item) => ({
        title: String(item?.title || '').trim().slice(0, 120),
        text: String(item?.text || '').trim().slice(0, 500),
      }))
      .filter((item) => item.title || item.text)
      .slice(0, 15);

    const contactRaw = String(body.contactHandle || DEFAULT_RULES.contactHandle).trim();
    const contactHandle = contactRaw ? (contactRaw.startsWith('@') ? contactRaw : `@${contactRaw}`) : '';

    const fullRulesUrlRaw = String(body.fullRulesUrl || '').trim();
    const fullRulesUrl =
      fullRulesUrlRaw.startsWith('http://') || fullRulesUrlRaw.startsWith('https://')
        ? fullRulesUrlRaw
        : '';

    const nextRules = {
      badge: String(body.badge || DEFAULT_RULES.badge).trim().slice(0, 60) || DEFAULT_RULES.badge,
      heading,
      intro: String(body.intro || '').trim().slice(0, 500),
      items,
      contactLabel:
        String(body.contactLabel || '').trim().slice(0, 80) ||
        (contactHandle ? `Написать администратору ${contactHandle}` : ''),
      contactHandle,
      fullRulesLabel:
        String(body.fullRulesLabel || '').trim().slice(0, 80) || 'Читать полные правила клуба',
      fullRulesUrl,
    };

    store.rules = nextRules;
    await writeStore(store);

    return sendJson(res, 200, { ok: true, rules: nextRules });
  } catch (err) {
    console.error('[api/admin/rules] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Failed to save rules' });
  }
}
