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

export interface AdminUserInfo {
  id: number;
  username: string | null;
  firstName: string | null;
  isOwner: boolean;
}

export interface AdminEntry {
  value: string; // Telegram numeric ID (e.g. "123456789") or "@username"
  label?: string;
  addedAt?: string;
  fromEnv?: boolean;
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
  /** Only returned to authenticated admins */
  isAdmin?: boolean;
  adminUser?: AdminUserInfo | null;
  storageMode?: 'upstash' | 'local' | 'static';
  hiddenCount?: number;
}
