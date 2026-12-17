interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    selectionChanged: () => void;
  };
  platform?: string;
  initData?: string;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramApp(): void {
  const tg = getTelegramWebApp();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#0b080a');
    tg.setBackgroundColor?.('#0b080a');
  } catch {
    // Running outside Telegram client
  }
}

export function hapticSelection(): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // noop
  }
}

export function hapticLight(): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred('light');
  } catch {
    // noop
  }
}

export function openTelegramUrl(url: string): void {
  hapticLight();
  const tg = getTelegramWebApp();
  if (tg?.openTelegramLink && url.startsWith('https://t.me/')) {
    try {
      tg.openTelegramLink(url);
      return;
    } catch {
      // fall back to window.open
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function buildBookingUrl(managerHandle: string, title: string, dateLabel: string): string {
  const cleanHandle = managerHandle.replace(/^@/, '').trim() || 'senscafe';
  const text = `Привет! Хочу записаться на «${title}» (${dateLabel}).`;
  return `https://t.me/${cleanHandle}?text=${encodeURIComponent(text)}`;
}
