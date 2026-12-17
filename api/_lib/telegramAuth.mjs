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

function matchesAdminValue(user, entryValue) {
  const clean = String(entryValue || '').trim().toLowerCase();
  if (!clean) return false;
  if (clean.startsWith('@')) {
    return Boolean(user.username && `@${user.username.toLowerCase()}` === clean);
  }
  return String(user.id) === clean;
}

/**
 * Resolves whether the incoming request belongs to an authorized admin.
 * Supports local dev preview ONLY when running outside Vercel with DEV_LOCAL_ADMIN=1.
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
      return { isAdmin: false, adminUser: null };
    }
    const envAdmins = parseEnvAdminEntries();
    const isOwner = envAdmins.some((e) => matchesAdminValue(user, e.value));
    const isDynamic = dynamicAdmins.some((e) => matchesAdminValue(user, e.value));
    if (isOwner || isDynamic) {
      return {
        isAdmin: true,
        adminUser: { ...user, isOwner },
      };
    }
    return { isAdmin: false, adminUser: null };
  }

  if (isLocalDevBypass) {
    return {
      isAdmin: true,
      adminUser: {
        id: 0,
        username: 'local_admin',
        firstName: 'Локальный админ',
        isOwner: true,
      },
    };
  }

  return { isAdmin: false, adminUser: null };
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
