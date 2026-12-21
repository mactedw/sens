import type {
  AdminEntry,
  AdminRole,
  AnalyticsSummary,
  CalendarEvent,
  EventCategory,
  EventsPayload,
  RulesConfig,
  ThemeConfig,
} from '../types';
import { getTelegramWebApp } from './telegram';

function getAuthHeaders(): Record<string, string> {
  const initData = getTelegramWebApp()?.initData || '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (initData) {
    headers['X-Telegram-Init-Data'] = initData;
  }
  return headers;
}

function getOrCreateClientId(): string {
  try {
    const key = 'sens_anon_cid';
    let cid = localStorage.getItem(key);
    if (!cid) {
      cid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, cid);
    }
    return cid;
  } catch {
    return '';
  }
}

export type TrackType =
  | 'app_open'
  | 'event_open'
  | 'event_book'
  | 'event_post'
  | 'rules_open'
  | 'past_week'
  | 'filter_click';

/**
 * Fire-and-forget anonymized analytics event (uses sendBeacon when possible).
 */
export function trackEvent(
  type: TrackType,
  extra?: { eventId?: string; category?: EventCategory }
): void {
  try {
    const payload = JSON.stringify({
      type,
      eventId: extra?.eventId,
      category: extra?.category,
      clientId: getOrCreateClientId(),
      initData: getTelegramWebApp()?.initData || '',
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/track', blob)) {
        return;
      }
    }

    void fetch('/api/track', {
      method: 'POST',
      headers: getAuthHeaders(),
      keepalive: true,
      body: payload,
    }).catch(() => {
      // ignore network/static errors
    });
  } catch {
    // noop
  }
}

/**
 * Awaits analytics delivery (capped at 400ms) before calling tg.openTelegramLink(),
 * because Telegram immediately suspends/closes the WebView upon opening a t.me link.
 */
export async function trackEventBeforeRedirect(
  type: TrackType,
  extra?: { eventId?: string; category?: EventCategory }
): Promise<void> {
  try {
    const payload = JSON.stringify({
      type,
      eventId: extra?.eventId,
      category: extra?.category,
      clientId: getOrCreateClientId(),
      initData: getTelegramWebApp()?.initData || '',
    });

    const reqPromise = fetch('/api/track', {
      method: 'POST',
      headers: getAuthHeaders(),
      keepalive: true,
      body: payload,
    }).catch(() => undefined);

    const timeoutPromise = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 400);
    });

    await Promise.race([reqPromise, timeoutPromise]);
  } catch {
    // never block opening the Telegram link
  }
}

export async function fetchSchedule(): Promise<EventsPayload> {
  try {
    const res = await fetch('/api/events', {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      return (await res.json()) as EventsPayload;
    }
  } catch {
    // Fall through to static events.json
  }

  const fallback = await fetch('./events.json', { cache: 'no-cache' });
  if (!fallback.ok) {
    throw new Error(`HTTP ${fallback.status}`);
  }
  const data = (await fallback.json()) as EventsPayload;
  return { ...data, isAdmin: false, role: null, storageMode: 'static' };
}

export async function saveAdminEvent(event: Partial<CalendarEvent>): Promise<{
  ok: boolean;
  event: CalendarEvent;
  updatedAt: string;
}> {
  const res = await fetch('/api/admin/event', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(event),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка сохранения (HTTP ${res.status})`);
  }
  return data;
}

export async function hideAdminEvent(id: string, hard = false): Promise<void> {
  const res = await fetch(
    `/api/admin/event?id=${encodeURIComponent(id)}${hard ? '&hard=1' : ''}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders(),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка скрытия (HTTP ${res.status})`);
  }
}

export async function triggerChannelSync(): Promise<{
  ok: boolean;
  fetchedMessages: number;
  totalEvents: number;
  updatedAt: string;
  warning?: string | null;
}> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка синхронизации (HTTP ${res.status})`);
  }
  return data;
}

export async function fetchAdminsList(): Promise<AdminEntry[]> {
  const res = await fetch('/api/admin/admins', {
    headers: getAuthHeaders(),
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка загрузки команды (HTTP ${res.status})`);
  }
  return data.admins || [];
}

export async function saveAdminEntry(
  value: string,
  role: AdminRole,
  label?: string
): Promise<AdminEntry[]> {
  const res = await fetch('/api/admin/admins', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ value, role, label }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка сохранения участника (HTTP ${res.status})`);
  }
  return data.admins || [];
}

export async function removeAdminEntry(value: string): Promise<AdminEntry[]> {
  const res = await fetch(`/api/admin/admins?value=${encodeURIComponent(value)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка удаления (HTTP ${res.status})`);
  }
  return data.admins || [];
}

export async function saveAdminRules(rules: RulesConfig): Promise<RulesConfig> {
  const res = await fetch('/api/admin/rules', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(rules),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка сохранения правил (HTTP ${res.status})`);
  }
  return data.rules as RulesConfig;
}

export async function fetchAdminStats(): Promise<AnalyticsSummary> {
  const res = await fetch('/api/admin/stats', {
    headers: getAuthHeaders(),
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка загрузки статистики (HTTP ${res.status})`);
  }
  return data.stats as AnalyticsSummary;
}

export async function saveAdminThemes(
  themes: ThemeConfig[],
  options?: { reclassify?: boolean; resetDefaults?: boolean }
): Promise<ThemeConfig[]> {
  const res = await fetch('/api/admin/themes', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      themes,
      reclassify: Boolean(options?.reclassify),
      resetDefaults: Boolean(options?.resetDefaults),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка сохранения тематик (HTTP ${res.status})`);
  }
  return data.themes as ThemeConfig[];
}
