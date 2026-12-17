import crypto from 'node:crypto';

const MAX_AUTH_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export function parseEnvAdminEntries() {
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((val) => ({
      value: val.startsWith('@') ? val.toLowerCase() : val,
      role: 'admin',
      fromEnv: true,
    }));
}

/**
 * Cryptographically verifies Telegram WebApp initData using TELEGRAM_BOT_TOKEN.
 * Returns parsed user object { id, username, firstName } or null if invalid.
 */
export function verifyTelegramInitData(initDataRaw) {
  if (!initDataRaw || typeof initDataRaw !== 'string') return null;

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return null;

  try {
    const params = new URLSearchParams(initDataRaw);
    const hash = params.get('hash');
    if (!hash) return null;

    const authDate = Number(params.get('auth_date') || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!authDate || Math.abs(nowSec - authDate) > MAX_AUTH_AGE_SECONDS) {
      return null;
    }

    const pairs = [];
    for (const [key, value] of params.entries()) {
      if (key === 'hash') continue;
      pairs.push(`${key}=${value}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const a = Buffer.from(computedHash, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const userRaw = params.get('user');
    if (!userRaw) return null;
    const user = JSON.parse(userRaw);
    if (!user?.id) return null;

    return {
      id: Number(user.id),
      username: user.username ? String(user.username) : null,
      firstName: user.first_name ? String(user.first_name) : null,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts anonymized visitor key from verified Telegram initData (preferred)
 * or fallback anonymous browser ID header. Never stores raw personal data.
 */
export function resolveAnonymousVisitorHash(req, fallbackClientId = '') {
  const initData =
    req.headers?.['x-telegram-init-data'] ||
    req.headers?.['X-Telegram-Init-Data'] ||
    '';

  let rawIdentity = '';
  if (initData) {
    const verified = verifyTelegramInitData(Array.isArray(initData) ? initData[0] : initData);
    if (verified?.id) {
      rawIdentity = `tg:${verified.id}`;
    }
  }

  if (!rawIdentity && fallbackClientId) {
    rawIdentity = `web:${String(fallbackClientId).slice(0, 64)}`;
  }

  if (!rawIdentity) {
    const ip =
      String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'anon';
    const ua = String(req.headers?.['user-agent'] || '').slice(0, 80);
    rawIdentity = `ip:${ip}:${ua}`;
  }

  const salt = process.env.SYNC_SECRET || 'senscafe-analytics-salt';
  return crypto.createHmac('sha256', salt).update(rawIdentity).digest('hex').slice(0, 24);
}

function matchesAdminValue(user, entryValue) {
  const clean = String(entryValue || '').trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith('@')) {
    return Boolean(user.username && `@${user.username.toLowerCase()}` === clean);
  }
  return String(user.id) === clean;
}

/**
 * Resolves staff role for the incoming request:
 *  - role: 'admin' | 'moderator' | null
 *  - isStaff (can manage events & sync): role === 'admin' || role === 'moderator'
 *  - isFullAdmin (stats, rules, team management): role === 'admin'
 * Legacy entries in store.admins without `role` default to 'admin'.
 */
export function resolveAdminContext(req, dynamicAdmins = []) {
  const isLocalDevBypass = !process.env.VERCEL && process.env.DEV_LOCAL_ADMIN === '1';
  const initData =
    req.headers?.['x-telegram-init-data'] ||
    req.headers?.['X-Telegram-Init-Data'] ||
    '';

  if (initData) {
    const user = verifyTelegramInitData(Array.isArray(initData) ? initData[0] : initData);
    if (!user) {
      return { isAdmin: false, isStaff: false, isFullAdmin: false, role: null, adminUser: null };
    }
    const envAdmins = parseEnvAdminEntries();
    const isOwner = envAdmins.some((e) => matchesAdminValue(user, e.value));
    if (isOwner) {
      return {
        isAdmin: true,
        isStaff: true,
        isFullAdmin: true,
        role: 'admin',
        adminUser: { ...user, role: 'admin', isOwner: true },
      };
    }

    const matched = dynamicAdmins.find((e) => matchesAdminValue(user, e.value));
    if (matched) {
      const role = matched.role === 'moderator' ? 'moderator' : 'admin';
      return {
        isAdmin: true, // backwards-compatible flag meaning "has staff toolbar access"
        isStaff: true,
        isFullAdmin: role === 'admin',
        role,
        adminUser: { ...user, role, isOwner: false },
      };
    }

    return { isAdmin: false, isStaff: false, isFullAdmin: false, role: null, adminUser: null };
  }

  if (isLocalDevBypass) {
    const devRole = process.env.DEV_LOCAL_ROLE === 'moderator' ? 'moderator' : 'admin';
    return {
      isAdmin: true,
      isStaff: true,
      isFullAdmin: devRole === 'admin',
      role: devRole,
      adminUser: {
        id: 0,
        username: 'local_admin',
        firstName: devRole === 'admin' ? 'Локальный админ' : 'Локальный модератор',
        role: devRole,
        isOwner: devRole === 'admin',
      },
    };
  }

  return { isAdmin: false, isStaff: false, isFullAdmin: false, role: null, adminUser: null };
}

export function isValidSyncSecret(req) {
  const expected = process.env.SYNC_SECRET;
  if (!expected) return false;
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  const token = String(auth).replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
