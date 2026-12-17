export type EventCategory = 'party' | 'timecafe' | 'practice' | 'dating';

export type EventStatus = 'active' | 'coming_soon' | 'sold_out' | 'cancelled' | 'hidden';

export interface CalendarEvent {
  id: string;
  postId: number | null;
  postUrl: string | null;
  title: string;
  date: string; // YYYY-MM-DD (Europe/Moscow)
  timeStart: string | null;
  timeEnd: string | null;
  timeDisplay: string;
  category: EventCategory;
  status?: EventStatus;
  isFlagship: boolean;
  summary: string;
  price: string;
  managerHandle: string;
  tags: string[];
  /** Strictly at most 1 cover image URL (or compressed data URL); always null for past weeks */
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
  isUpcoming: boolean;
  views: number;
  bookings: number;
  postClicks: number;
  conversionPct: number;
}

export interface CategoryStatItem {
  category: EventCategory;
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
  currentWeekStart: string; // YYYY-MM-DD (Monday of MSK week)
  events: CalendarEvent[];
  rules?: RulesConfig;
  /** Only returned to authenticated staff (admin or moderator) */
  isAdmin?: boolean;
  role?: AdminRole | null;
  adminUser?: AdminUserInfo | null;
  storageMode?: 'upstash' | 'local' | 'static';
  hiddenCount?: number;
}
