export type EventCategory = 'party' | 'timecafe' | 'practice' | 'dating';

export interface CalendarEvent {
  id: string;
  postId: number | null;
  postUrl: string;
  title: string;
  date: string; // YYYY-MM-DD (Europe/Moscow)
  timeStart: string | null;
  timeEnd: string | null;
  timeDisplay: string;
  category: EventCategory;
  isFlagship: boolean;
  summary: string;
  price: string;
  managerHandle: string;
  tags: string[];
  /** Strictly at most 1 cover image URL; always null for past weeks */
  coverUrl: string | null;
  sourceChannel: string | null;
  isRestrictedPreview?: boolean;
  fromDigest?: boolean;
}

export interface EventsPayload {
  channel: string;
  channelTitle: string;
  updatedAt: string;
  currentWeekStart: string; // YYYY-MM-DD (Monday of MSK week)
  events: CalendarEvent[];
}
