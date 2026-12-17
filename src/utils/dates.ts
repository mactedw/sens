const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const WEEKDAYS_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const WEEKDAYS_FULL = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

/** Returns YYYY-MM-DD in Europe/Moscow timezone */
export function getMoscowTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

/** Returns Monday YYYY-MM-DD for the week containing `iso` */
export function getMondayOfWeek(iso: string): string {
  const d = parseIsoDate(iso);
  const dow = d.getUTCDay(); // 0=Sun, 1=Mon...
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return formatIsoDate(d);
}

export function getWeekDays(mondayIso: string): Array<{
  iso: string;
  dayNum: number;
  weekdayShort: string;
  weekdayFull: string;
}> {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(mondayIso, i);
    const d = parseIsoDate(iso);
    const dow = d.getUTCDay();
    return {
      iso,
      dayNum: d.getUTCDate(),
      weekdayShort: WEEKDAYS_SHORT[dow],
      weekdayFull: WEEKDAYS_FULL[dow],
    };
  });
}

export function formatWeekRange(mondayIso: string): string {
  const start = parseIsoDate(mondayIso);
  const end = parseIsoDate(addDays(mondayIso, 6));
  const sDay = start.getUTCDate();
  const eDay = end.getUTCDate();
  const sMonth = start.getUTCMonth();
  const eMonth = end.getUTCMonth();

  if (sMonth === eMonth) {
    return `${sDay} – ${eDay} ${MONTHS_GENITIVE[eMonth]}`;
  }
  return `${sDay} ${MONTHS_SHORT[sMonth]} – ${eDay} ${MONTHS_SHORT[eMonth]}`;
}

export function formatHumanDate(iso: string, includeWeekday = true): string {
  const d = parseIsoDate(iso);
  const day = d.getUTCDate();
  const month = MONTHS_GENITIVE[d.getUTCMonth()];
  const weekday = WEEKDAYS_SHORT[d.getUTCDay()];
  return includeWeekday ? `${weekday}, ${day} ${month}` : `${day} ${month}`;
}

export function formatUpdatedAt(isoTimestamp: string): string {
  try {
    const dt = new Date(isoTimestamp);
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Europe/Moscow',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return '';
  }
}
