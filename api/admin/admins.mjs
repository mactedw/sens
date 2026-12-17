import { readJsonBody, readStore, sendJson, writeStore } from '../_lib/store.mjs';
import { parseEnvAdminEntries, resolveAdminContext } from '../_lib/telegramAuth.mjs';

function normalizeAdminValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{5,15}$/.test(s)) return s;
  return s.startsWith('@') ? s.toLowerCase() : `@${s.toLowerCase()}`;
}

export default async function handler(req, res) {
  try {
    const store = await readStore();
    const { isAdmin } = resolveAdminContext(req, store.admins);
    if (!isAdmin) {
      return sendJson(res, 403, { error: 'Доступ только для администраторов SensCafe' });
    }

    if (req.method === 'GET') {
      const envAdmins = parseEnvAdminEntries().map((e) => ({
        value: e.value,
        label: 'Главный админ (env)',
        fromEnv: true,
      }));
      return sendJson(res, 200, {
        admins: [...envAdmins, ...store.admins],
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const value = normalizeAdminValue(body.value);
      const label = String(body.label || '').trim().slice(0, 60);

      if (!value || value.length < 4) {
        return sendJson(res, 400, { error: 'Укажите Telegram ID (цифры) или @username' });
      }

      const exists =
        store.admins.some((a) => a.value.toLowerCase() === value.toLowerCase()) ||
        parseEnvAdminEntries().some((a) => a.value.toLowerCase() === value.toLowerCase());

      if (!exists) {
        store.admins.push({
          value,
          label: label || undefined,
          addedAt: new Date().toISOString(),
        });
        await writeStore(store);
      }

      const envAdmins = parseEnvAdminEntries().map((e) => ({
        value: e.value,
        label: 'Главный админ (env)',
        fromEnv: true,
      }));
      return sendJson(res, 200, { ok: true, admins: [...envAdmins, ...store.admins] });
    }

    if (req.method === 'DELETE') {
      const urlObj = new URL(req.url, 'http://localhost');
      const value = normalizeAdminValue(urlObj.searchParams.get('value'));
      if (!value) {
        return sendJson(res, 400, { error: 'Missing admin value' });
      }

      store.admins = store.admins.filter((a) => a.value.toLowerCase() !== value.toLowerCase());
      await writeStore(store);

      const envAdmins = parseEnvAdminEntries().map((e) => ({
        value: e.value,
        label: 'Главный админ (env)',
        fromEnv: true,
      }));
      return sendJson(res, 200, { ok: true, admins: [...envAdmins, ...store.admins] });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/admin/admins] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
}
