export type EventCategory = string;

export type EventStatus = 'active' | 'coming_soon' | 'sold_out' | 'cancelled' | 'hidden';

export type ThemeColorKey =
  | 'crimson'
  | 'ruby'
  | 'orchid'
  | 'amber'
  | 'coral'
  | 'bronze'
  | 'terracotta'
  | 'plum'
  | 'emerald'
  | 'sapphire';

export type ThemeIconKey =
  | 'flame'
  | 'link'
  | 'sparkles'
  | 'book'
  | 'heart'
  | 'dice'
  | 'palette'
  | 'users'
  | 'film'
  | 'music'
  | 'wine'
  | 'moon';

export interface ThemeConfig {
  id: string;
  label: string;
  shortLabel: string;
  colorKey: ThemeColorKey;
  iconKey: ThemeIconKey;
  keywords: string[];
}

export interface CalendarEvent {
  id: string;
  postId: number | null;
  postUrl: string | null;
  title: string;
  date: string; // YYYY-MM-DD (Europe/Moscow)
  timeStart: string | null;
  timeEnd: string | null;
  timeDisplay: string;
  /** 1 to 3 theme IDs (first is primary) */
  themes?: string[];
  themesLocked?: boolean;
  /** Primary theme ID (kept for backwards compatibility) */
  category: EventCategory;
  status?: EventStatus;
  isFlagship: boolean;
  summary: string;
  price: string;
  managerHandle: string;
  tags: string[];
  /** Strictly at most 1 cover image URL (or compressed data URL); always null for past days */
  coverUrl: string | null;
  sourceChannel: string | null;
  isRestrictedPreview?: boolean;
  fromDigest?: boolean;
  /** True when created or modified by an admin — parser will never overwrite admin fields */
  editedByAdmin?: boolean;
  manual?: boolean;
}

export interface Tombstone {
  postId?: number | null;
  date?: string;
  titleNorm?: string;
  hiddenAt: string;
}

export type AdminRole = 'admin' | 'moderator';

export interface AdminUserInfo {
  id: number;
  username: string | null;
  firstName: string | null;
  role: AdminRole;
  isOwner: boolean;
}

export interface AdminEntry {
  value: string; // Telegram numeric ID (e.g. "123456789") or "@username"
  role?: AdminRole; // defaults to 'admin' for legacy entries
  label?: string;
  addedAt?: string;
  fromEnv?: boolean;
}

export interface EventStatItem {
  eventId: string;
  title: string;
  date: string;
  category: EventCategory;
  themes?: string[];
  isUpcoming: boolean;
  views: number;
  bookings: number;
  postClicks: number;
  conversionPct: number;
}

export interface CategoryStatItem {
  category: EventCategory;
  label?: string;
  colorKey?: ThemeColorKey;
  views: number;
  bookings: number;
  conversionPct: number;
}

export interface AnalyticsSummary {
  uniqueToday: number;
  unique7d: number;
  uniqueAll: number;
  opensToday: number;
  opensAll: number;
  totalViews: number;
  totalBookings: number;
  totalPostClicks: number;
  rulesOpens: number;
  pastWeekViews: number;
  categoryStats: CategoryStatItem[];
  dailyOpens: Array<{ date: string; opens: number; unique: number }>;
  topEvents: EventStatItem[];
}

export interface RuleItem {
  title: string;
  text: string;
}

export interface RulesConfig {
  badge: string;
  heading: string;
  intro: string;
  items: RuleItem[];
  contactLabel: string;
  contactHandle: string;
  fullRulesLabel: string;
  fullRulesUrl: string;
}

export interface EventsPayload {
  channel: string;
  channelTitle: string;
  updatedAt: string;
  todayIso?: string;
  currentWeekStart: string;
  themes?: ThemeConfig[];
  events: CalendarEvent[];
  rules?: RulesConfig;
  /** Only returned to authenticated staff (admin or moderator) */
  isAdmin?: boolean;
  role?: AdminRole | null;
  adminUser?: AdminUserInfo | null;
  storageMode?: 'upstash' | 'local' | 'static';
  hiddenCount?: number;
}
