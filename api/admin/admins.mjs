import { readJsonBody, readStore, sendJson, writeStore } from '../_lib/store.mjs';
import { parseEnvAdminEntries, resolveAdminContext } from '../_lib/telegramAuth.mjs';

function normalizeAdminValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{5,15}$/.test(s)) return s;
  return s.startsWith('@') ? s.toLowerCase() : `@${s.toLowerCase()}`;
}

function normalizeRole(raw) {
  return raw === 'moderator' ? 'moderator' : 'admin';
}

export default async function handler(req, res) {
  try {
    const store = await readStore();
    const { isFullAdmin } = resolveAdminContext(req, store.admins);
    if (!isFullAdmin) {
      return sendJson(res, 403, { error: 'Управление командой доступно только администраторам' });
    }

    // Owner/env admins stay completely hidden from the visible team list for everyone
    const hiddenEnvSet = new Set(parseEnvAdminEntries().map((e) => e.value.toLowerCase()));
    const visibleTeamAdmins = () =>
      store.admins
        .filter((a) => !hiddenEnvSet.has(a.value.toLowerCase()))
        .map((a) => ({
          ...a,
          role: normalizeRole(a.role),
        }));

    if (req.method === 'GET') {
      return sendJson(res, 200, {
        admins: visibleTeamAdmins(),
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const value = normalizeAdminValue(body.value);
      const label = String(body.label || '').trim().slice(0, 60);
      const role = normalizeRole(body.role);

      if (!value || value.length < 4) {
        return sendJson(res, 400, { error: 'Укажите Telegram ID (цифры) или @username' });
      }

      if (hiddenEnvSet.has(value.toLowerCase())) {
        return sendJson(res, 200, { ok: true, admins: visibleTeamAdmins() });
      }

      const existingIdx = store.admins.findIndex(
        (a) => a.value.toLowerCase() === value.toLowerCase()
      );

      if (existingIdx !== -1) {
        // Update existing team member's role / label
        store.admins[existingIdx] = {
          ...store.admins[existingIdx],
          role,
          label: label || store.admins[existingIdx].label,
        };
      } else {
        store.admins.push({
          value,
          role,
          label: label || undefined,
          addedAt: new Date().toISOString(),
        });
      }

      await writeStore(store);
      return sendJson(res, 200, { ok: true, admins: visibleTeamAdmins() });
    }

    if (req.method === 'DELETE') {
      const urlObj = new URL(req.url, 'http://localhost');
      const value = normalizeAdminValue(urlObj.searchParams.get('value'));
      if (!value) {
        return sendJson(res, 400, { error: 'Missing admin value' });
      }

      store.admins = store.admins.filter((a) => a.value.toLowerCase() !== value.toLowerCase());
      await writeStore(store);

      return sendJson(res, 200, { ok: true, admins: visibleTeamAdmins() });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/admin/admins] Error:', err);
    return sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
}
