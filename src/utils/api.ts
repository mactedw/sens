import type { AdminEntry, CalendarEvent, EventsPayload, RulesConfig } from '../types';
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

/**
 * Loads schedule from /api/events (Vercel + Upstash Redis),
 * falling back gracefully to static ./events.json if hosted on GitHub Pages.
 */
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
  return { ...data, isAdmin: false, storageMode: 'static' };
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
  const res = await fetch(`/api/admin/event?id=${encodeURIComponent(id)}${hard ? '&hard=1' : ''}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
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
    throw new Error(data?.error || `Ошибка загрузки админов (HTTP ${res.status})`);
  }
  return data.admins || [];
}

export async function addAdminEntry(value: string, label?: string): Promise<AdminEntry[]> {
  const res = await fetch('/api/admin/admins', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ value, label }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка добавления (HTTP ${res.status})`);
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
