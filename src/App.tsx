import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Clock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { CalendarEvent, EventCategory, EventsPayload } from './types';
import { CATEGORIES, CATEGORY_LIST } from './utils/categories';
import {
  addDays,
  formatHumanDate,
  formatUpdatedAt,
  formatWeekRange,
  getMondayOfWeek,
  getMoscowTodayIso,
  getWeekDays,
} from './utils/dates';
import {
  hapticLight,
  hapticSelection,
  initTelegramApp,
  openTelegramUrl,
} from './utils/telegram';
import { EventCover } from './components/EventCover';
import { EventDetailSheet } from './components/EventDetailSheet';
import { RulesSheet } from './components/RulesSheet';

export function App() {
  const [payload, setPayload] = useState<EventsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayIso = useMemo(() => getMoscowTodayIso(), []);
  const currentWeekMonday = useMemo(() => getMondayOfWeek(todayIso), [todayIso]);

  const [weekMonday, setWeekMonday] = useState<string>(currentWeekMonday);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<EventCategory | 'all'>('all');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    initTelegramApp();
    let cancelled = false;

    fetch('./events.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<EventsPayload>;
      })
      .then((data) => {
        if (!cancelled) {
          setPayload(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить расписание');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const events = payload?.events ?? [];
  const isPastWeek = weekMonday < currentWeekMonday;
  const isCurrentWeek = weekMonday === currentWeekMonday;

  // Earliest & latest reachable week Mondays based on dataset
  const { minWeekMonday, maxWeekMonday } = useMemo(() => {
    if (events.length === 0) {
      return {
        minWeekMonday: addDays(currentWeekMonday, -7),
        maxWeekMonday: addDays(currentWeekMonday, 7),
      };
    }
    const earliest = getMondayOfWeek(events[0].date);
    const latest = getMondayOfWeek(events[events.length - 1].date);
    return {
      minWeekMonday: earliest < currentWeekMonday ? earliest : addDays(currentWeekMonday, -7),
      maxWeekMonday: latest > currentWeekMonday ? latest : addDays(currentWeekMonday, 7),
    };
  }, [events, currentWeekMonday]);

  // Flagship upcoming events (today or future)
  const flagshipEvents = useMemo(
    () => events.filter((e) => e.isFlagship && e.date >= todayIso),
    [events, todayIso]
  );

  // Days in the currently viewed week
  const weekDays = useMemo(() => getWeekDays(weekMonday), [weekMonday]);
  const weekEndIso = useMemo(() => addDays(weekMonday, 6), [weekMonday]);

  // All events in the viewed week (before day & category filter, for calendar dots)
  const weekEventsAll = useMemo(
    () => events.filter((e) => e.date >= weekMonday && e.date <= weekEndIso),
    [events, weekMonday, weekEndIso]
  );

  const eventsByDayInWeek = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of weekEventsAll) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [weekEventsAll]);

  // Filtered events for display
  const visibleEvents = useMemo(() => {
    return weekEventsAll.filter((e) => {
      if (selectedDay && e.date !== selectedDay) return false;
      if (activeCategory !== 'all' && e.category !== activeCategory) return false;
      return true;
    });
  }, [weekEventsAll, selectedDay, activeCategory]);

  // Group visible events by date
  const groupedEvents = useMemo(() => {
    const groups: Array<{ date: string; items: CalendarEvent[] }> = [];
    for (const ev of visibleEvents) {
      const last = groups[groups.length - 1];
      if (last && last.date === ev.date) {
        last.items.push(ev);
      } else {
        groups.push({ date: ev.date, items: [ev] });
      }
    }
    return groups;
  }, [visibleEvents]);

  const handleShiftWeek = (deltaWeeks: number) => {
    hapticSelection();
    const next = addDays(weekMonday, deltaWeeks * 7);
    setWeekMonday(next);
    setSelectedDay(null);
  };

  const handleJumpToday = () => {
    hapticLight();
    setWeekMonday(currentWeekMonday);
    setSelectedDay(null);
  };

  const handleSelectDay = (dayIso: string) => {
    hapticSelection();
    setSelectedDay((prev) => (prev === dayIso ? null : dayIso));
  };

  const handleSelectCategory = (cat: EventCategory | 'all') => {
    hapticSelection();
    setActiveCategory(cat);
  };

  const handleOpenEvent = (ev: CalendarEvent) => {
    hapticLight();
    setSelectedEvent(ev);
  };

  const weekStatusLabel = isCurrentWeek
    ? 'Текущая неделя'
    : isPastWeek
      ? 'Архив · прошлая неделя'
      : 'Будущая неделя';

  const selectedEventIsPastWeek = selectedEvent ? selectedEvent.date < currentWeekMonday : false;

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-row">
            <h1 className="brand-title">SensCafe</h1>
            <span className="brand-age">18+</span>
          </div>
          <div className="brand-sub">
            <span className="sync-dot" aria-hidden="true" />
            <span>
              {payload?.updatedAt
                ? `Афиша · обн. ${formatUpdatedAt(payload.updatedAt)}`
                : 'Афиша клуба · Санкт-Петербург'}
            </span>
          </div>
        </div>

        <button
          className="rules-btn"
          onClick={() => {
            hapticLight();
            setRulesOpen(true);
          }}
        >
          <ShieldCheck size={15} color="#e5be84" />
          Правила
        </button>
      </header>

      {/* Flagship / Upcoming Big Parties Carousel */}
      {flagshipEvents.length > 0 && (
        <section className="flagship-section" aria-label="Крупные события">
          <div className="section-header">
            <span className="section-title">
              <Sparkles size={13} />
              Крупные события · Скоро
            </span>
          </div>

          <div className="flagship-track">
            {flagshipEvents.map((ev) => (
              <button
                key={ev.id}
                className="flagship-card"
                onClick={() => handleOpenEvent(ev)}
              >
                <div className="flagship-bg">
                  <EventCover
                    coverUrl={ev.coverUrl}
                    category={ev.category}
                    alt={ev.title}
                    iconSize={30}
                  />
                </div>
                <div className="flagship-scrim" />

                <div className="flagship-top">
                  <span className="flagship-date-pill">
                    {formatHumanDate(ev.date, false)}
                  </span>
                  <span className="flagship-time-pill">{ev.timeStart || ev.timeDisplay}</span>
                </div>

                <div className="flagship-bottom">
                  <h3 className="flagship-title">{ev.title}</h3>
                  <div className="flagship-price">{ev.price}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Week Navigator & Mon-Sun Day Strip */}
      <section className="week-panel" aria-label="Календарь по неделям">
        <div className="week-nav-row">
          <button
            className="week-arrow"
            onClick={() => handleShiftWeek(-1)}
            disabled={weekMonday <= minWeekMonday}
            aria-label="Предыдущая неделя"
          >
            <ChevronLeft size={18} />
          </button>

          <div className="week-center">
            <div className="week-range-label">{formatWeekRange(weekMonday)}</div>
            <div className="week-status-row">
              <span className={`week-badge ${isPastWeek ? 'archive' : ''}`}>
                {weekStatusLabel}
              </span>
              {!isCurrentWeek && (
                <button className="today-jump-btn" onClick={handleJumpToday}>
                  Сегодня
                </button>
              )}
            </div>
          </div>

          <button
            className="week-arrow"
            onClick={() => handleShiftWeek(1)}
            disabled={weekMonday >= maxWeekMonday}
            aria-label="Следующая неделя"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="day-strip">
          {weekDays.map((day) => {
            const dayEvents = eventsByDayInWeek.get(day.iso) ?? [];
            const isSelected = selectedDay === day.iso;
            const isToday = day.iso === todayIso;
            const uniqueCats = [...new Set(dayEvents.map((e) => e.category))].slice(0, 3);

            return (
              <button
                key={day.iso}
                className={[
                  'day-cell',
                  isToday ? 'today' : '',
                  isSelected ? 'active' : '',
                  dayEvents.length === 0 ? 'empty-day' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => handleSelectDay(day.iso)}
                aria-pressed={isSelected}
              >
                <span className="day-weekday">{day.weekdayShort}</span>
                <span className="day-num">{day.dayNum}</span>
                <span className="day-dots">
                  {uniqueCats.map((cat) => (
                    <span
                      key={cat}
                      className="day-dot"
                      style={{ background: CATEGORIES[cat].color }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Format Filter Chips */}
      <div className="filter-row" role="tablist" aria-label="Фильтр по форматам">
        <button
          className={`filter-chip ${activeCategory === 'all' ? 'active' : ''}`}
          onClick={() => handleSelectCategory('all')}
          role="tab"
          aria-selected={activeCategory === 'all'}
        >
          Все ({weekEventsAll.length})
        </button>

        {CATEGORY_LIST.map((cat) => {
          const count = weekEventsAll.filter((e) => e.category === cat.id).length;
          return (
            <button
              key={cat.id}
              className={`filter-chip ${activeCategory === cat.id ? 'active' : ''}`}
              onClick={() => handleSelectCategory(cat.id)}
              role="tab"
              aria-selected={activeCategory === cat.id}
            >
              <span className="chip-dot" style={{ background: cat.color }} />
              {cat.label}
              {count > 0 ? ` · ${count}` : ''}
            </button>
          );
        })}
      </div>

      {/* Selected Day vs Full Week Toolbar */}
      <div className="list-toolbar">
        <span className="list-heading">
          {selectedDay
            ? formatHumanDate(selectedDay, true)
            : `События недели (${visibleEvents.length})`}
        </span>
        {selectedDay && (
          <button
            className="show-all-week-btn"
            onClick={() => {
              hapticSelection();
              setSelectedDay(null);
            }}
          >
            Показать всю неделю
          </button>
        )}
      </div>

      {/* Archive notice for past weeks (text-only mode) */}
      {isPastWeek && (
        <div className="archive-notice">
          <Archive size={15} color="#e5be84" style={{ flexShrink: 0 }} />
          <span>Прошлая неделя — текстовый архив без обложек, чтобы оценить форматы клуба.</span>
        </div>
      )}

      {/* Main Event Feed */}
      {loading ? (
        <div className="empty-state">
          <h3>Загружаем афишу…</h3>
          <p>Подтягиваем актуальное расписание @sensualcafe</p>
        </div>
      ) : error ? (
        <div className="empty-state">
          <h3>Не удалось загрузить расписание</h3>
          <p>{error}</p>
        </div>
      ) : groupedEvents.length === 0 ? (
        <div className="empty-state">
          <h3>Событий не найдено</h3>
          <p>
            {selectedDay || activeCategory !== 'all'
              ? 'На выбранный день или фильтр нет мероприятий. Попробуйте сбросить фильтр или посмотреть всю неделю.'
              : 'Расписание на эту неделю ещё не опубликовано в канале — обычно дайджест выходит в воскресенье вечером.'}
          </p>
          {(selectedDay || activeCategory !== 'all') && (
            <button
              className="empty-btn"
              onClick={() => {
                hapticSelection();
                setSelectedDay(null);
                setActiveCategory('all');
              }}
            >
              Показать все события недели
            </button>
          )}
        </div>
      ) : (
        <div className="events-list">
          {groupedEvents.map((group) => {
            const isTodayGroup = group.date === todayIso;
            return (
              <div key={group.date} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {!selectedDay && (
                  <div className={`day-group-label ${isTodayGroup ? 'is-today' : ''}`}>
                    <span>{formatHumanDate(group.date, true)}</span>
                    {isTodayGroup && <span>· Сегодня</span>}
                  </div>
                )}

                {group.items.map((ev) => {
                  const cat = CATEGORIES[ev.category];
                  // Strict user rule: past weeks are text-only (never render cover box)
                  const showThumb = !isPastWeek;

                  return (
                    <button
                      key={ev.id}
                      className={`event-card ${isPastWeek ? 'past-card' : ''}`}
                      onClick={() => handleOpenEvent(ev)}
                    >
                      {showThumb && (
                        <div className="event-thumb">
                          <EventCover
                            coverUrl={ev.coverUrl}
                            category={ev.category}
                            alt={ev.title}
                            iconSize={22}
                          />
                        </div>
                      )}

                      <div className="event-body">
                        <div>
                          <div className="event-meta-top">
                            <span className="event-time">
                              <Clock size={12} />
                              {ev.timeDisplay}
                            </span>
                            <span
                              className="category-pill"
                              style={{ color: cat.color, background: cat.softBg }}
                            >
                              {cat.shortLabel}
                            </span>
                          </div>

                          <h3 className="event-title">{ev.title}</h3>
                          {isPastWeek && (
                            <p className="event-summary-mini">{ev.summary}</p>
                          )}
                        </div>

                        <div className="event-meta-bottom">
                          <span className="event-price-inline">{ev.price}</span>
                          <span className="event-manager-inline">{ev.managerHandle}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer */}
      <footer className="app-footer">
        <span>Автоафиша канала @sensualcafe</span>
        <button
          className="footer-link"
          onClick={() => openTelegramUrl('https://t.me/sensualcafe')}
        >
          Открыть канал →
        </button>
      </footer>

      {/* Event Detail Bottom Sheet */}
      <EventDetailSheet
        event={selectedEvent}
        isPastWeek={selectedEventIsPastWeek}
        onClose={() => setSelectedEvent(null)}
      />

      {/* Club Rules Bottom Sheet */}
      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

export default App;
