import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { CalendarEvent, EventCategory, EventsPayload, RulesConfig } from './types';
import { CATEGORIES, CATEGORY_LIST } from './utils/categories';
import {
  fetchSchedule,
  hideAdminEvent,
  saveAdminEvent,
  saveAdminRules,
  trackEvent,
  triggerChannelSync,
} from './utils/api';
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
import { FALLBACK_RULES, RulesSheet } from './components/RulesSheet';
import { AdminEventSheet } from './components/AdminEventSheet';
import { AdminTeamSheet } from './components/AdminTeamSheet';
import { AdminStatsSheet } from './components/AdminStatsSheet';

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

  // Admin state (only active when server verifies Telegram admin initData)
  const [adminMode, setAdminMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [teamSheetTab, setTeamSheetTab] = useState<'hidden' | 'admins'>('hidden');
  const [statsOpen, setStatsOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const reloadSchedule = useCallback(async () => {
    try {
      const data = await fetchSchedule();
      setPayload(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить расписание');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initTelegramApp();
    reloadSchedule();
    trackEvent('app_open');
  }, [reloadSchedule]);

  const isStaff = Boolean(payload?.isAdmin);
  const userRole = payload?.role ?? (payload?.isAdmin ? 'admin' : null);
  const isFullAdmin = userRole === 'admin';
  const allEvents = payload?.events ?? [];

  const hiddenEvents = useMemo(
    () => allEvents.filter((e) => e.status === 'hidden'),
    [allEvents]
  );

  // Publicly visible events (never show hidden in main calendar feed)
  const events = useMemo(
    () => allEvents.filter((e) => e.status !== 'hidden'),
    [allEvents]
  );

  const isPastWeek = weekMonday < currentWeekMonday;
  const isCurrentWeek = weekMonday === currentWeekMonday;

  const { minWeekMonday, maxWeekMonday } = useMemo(() => {
    if (events.length === 0) {
      return {
        minWeekMonday: addDays(currentWeekMonday, -7),
        maxWeekMonday: addDays(currentWeekMonday, 14),
      };
    }
    const earliest = getMondayOfWeek(events[0].date);
    const latest = getMondayOfWeek(events[events.length - 1].date);
    return {
      minWeekMonday: earliest < currentWeekMonday ? earliest : addDays(currentWeekMonday, -7),
      maxWeekMonday:
        latest > addDays(currentWeekMonday, 7) ? latest : addDays(currentWeekMonday, 14),
    };
  }, [events, currentWeekMonday]);

  // Flagship upcoming events (today or future, excluding cancelled)
  const flagshipEvents = useMemo(
    () => events.filter((e) => e.isFlagship && e.date >= todayIso && e.status !== 'cancelled'),
    [events, todayIso]
  );

  const weekDays = useMemo(() => getWeekDays(weekMonday), [weekMonday]);
  const weekEndIso = useMemo(() => addDays(weekMonday, 6), [weekMonday]);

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

  const visibleEvents = useMemo(() => {
    return weekEventsAll.filter((e) => {
      if (selectedDay && e.date !== selectedDay) return false;
      if (activeCategory !== 'all' && e.category !== activeCategory) return false;
      return true;
    });
  }, [weekEventsAll, selectedDay, activeCategory]);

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
    if (next < currentWeekMonday) {
      trackEvent('past_week');
    }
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
    if (cat !== 'all') {
      trackEvent('filter_click', { category: cat });
    }
    setActiveCategory(cat);
  };

  const handleOpenEvent = (ev: CalendarEvent) => {
    hapticLight();
    trackEvent('event_open', { eventId: ev.id });
    setSelectedEvent(ev);
  };

  const handleOpenCreate = () => {
    hapticLight();
    setEditingEvent(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (ev: CalendarEvent) => {
    hapticLight();
    setEditingEvent(ev);
    setEditorOpen(true);
  };

  const handleSaveEvent = async (data: Partial<CalendarEvent>) => {
    await saveAdminEvent(data);
    await reloadSchedule();
    showToast(data.id ? 'Событие обновлено' : 'Событие добавлено в календарь');
  };

  const handleHideEvent = async (id: string) => {
    await hideAdminEvent(id);
    await reloadSchedule();
    showToast('Событие скрыто — парсер его не вернёт');
  };

  const handleRestoreEvent = async (ev: CalendarEvent) => {
    await saveAdminEvent({ ...ev, status: ev.postUrl ? 'active' : 'coming_soon' });
    await reloadSchedule();
    showToast(`«${ev.title}» возвращено в афишу`);
  };

  const handleSaveRules = async (nextRules: RulesConfig) => {
    await saveAdminRules(nextRules);
    await reloadSchedule();
    showToast('Правила клуба обновлены');
  };

  const handleManualSync = async () => {
    if (syncing) return;
    hapticLight();
    setSyncing(true);
    try {
      const res = await triggerChannelSync();
      await reloadSchedule();
      if (res.warning) {
        showToast('Канал временно недоступен, база сохранена');
      } else {
        showToast(`Синхронизировано: ${res.totalEvents} событий`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка синхронизации');
    } finally {
      setSyncing(false);
    }
  };

  const weekStatusLabel = isCurrentWeek
    ? 'Текущая неделя'
    : isPastWeek
      ? 'Архив · прошлая неделя'
      : 'Будущая неделя';

  const selectedEventIsPastWeek = selectedEvent ? selectedEvent.date < currentWeekMonday : false;
  const defaultNewDate = selectedDay || (weekMonday >= todayIso ? weekMonday : todayIso);

  return (
    <div className="app-shell">
      {/* Toast Notification */}
      {toast && (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      )}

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

        <div className="topbar-actions">
          {isStaff && (
            <button
              className={`admin-mode-btn ${adminMode ? 'active' : ''}`}
              onClick={() => {
                hapticSelection();
                setAdminMode((v) => !v);
              }}
              aria-label="Режим управления"
            >
              <Settings size={15} />
              <span>{isFullAdmin ? 'Админ' : 'Модер'}</span>
            </button>
          )}

          <button
            className="rules-btn"
            onClick={() => {
              hapticLight();
              trackEvent('rules_open');
              setRulesOpen(true);
            }}
          >
            <ShieldCheck size={15} color="#e5be84" />
            Правила
          </button>
        </div>
      </header>

      {/* Staff Action Bar (Moderator: events + sync + hidden; Full Admin: + Stats + Team) */}
      {isStaff && adminMode && (
        <section
          className={`admin-bar ${isFullAdmin ? 'is-full-admin' : 'is-moderator'}`}
          aria-label="Панель управления"
        >
          <button className="admin-bar-btn primary" onClick={handleOpenCreate}>
            <Plus size={15} />
            Событие
          </button>

          <button
            className="admin-bar-btn"
            onClick={handleManualSync}
            disabled={syncing}
          >
            {syncing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            {syncing ? 'Синк…' : 'Обновить'}
          </button>

          <button
            className="admin-bar-btn"
            onClick={() => {
              hapticSelection();
              setTeamSheetTab('hidden');
              setTeamSheetOpen(true);
            }}
          >
            <EyeOff size={14} />
            Скрытые ({hiddenEvents.length})
          </button>

          {isFullAdmin && (
            <button
              className="admin-bar-btn"
              onClick={() => {
                hapticLight();
                setStatsOpen(true);
              }}
            >
              <BarChart3 size={14} />
              Стата
            </button>
          )}

          {isFullAdmin && (
            <button
              className="admin-bar-btn"
              onClick={() => {
                hapticSelection();
                setTeamSheetTab('admins');
                setTeamSheetOpen(true);
              }}
            >
              <Users size={14} />
              Команда
            </button>
          )}
        </section>
      )}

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
                  <span className="flagship-time-pill">
                    {ev.status === 'sold_out'
                      ? 'Мест нет'
                      : ev.status === 'coming_soon'
                        ? 'Скоро'
                        : ev.timeStart || ev.timeDisplay}
                  </span>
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
                      style={{ background: (CATEGORIES[cat] ?? CATEGORIES.timecafe).color }}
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
                  const cat = CATEGORIES[ev.category] ?? CATEGORIES.timecafe;
                  const status = ev.status || 'active';
                  const isCancelled = status === 'cancelled';
                  const showThumb = !isPastWeek;

                  return (
                    <div
                      key={ev.id}
                      className={`event-card-wrap ${isCancelled ? 'is-cancelled' : ''}`}
                    >
                      <button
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
                              {status === 'coming_soon' && (
                                <span className="status-pill coming-soon">Анонс скоро</span>
                              )}
                              {status === 'sold_out' && (
                                <span className="status-pill sold-out">Мест нет</span>
                              )}
                              {status === 'cancelled' && (
                                <span className="status-pill cancelled">Отменено</span>
                              )}
                            </div>

                            <h3 className={`event-title ${isCancelled ? 'is-cancelled-title' : ''}`}>
                              {ev.title}
                            </h3>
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

                      {isStaff && adminMode && (
                        <button
                          className="card-admin-edit-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEdit(ev);
                          }}
                          aria-label={`Редактировать ${ev.title}`}
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer with subtle @Mactedwell attribution */}
      <footer className="app-footer">
        <div className="footer-top-row">
          <span>Автоафиша канала @sensualcafe</span>
          <button
            className="footer-link"
            onClick={() => openTelegramUrl('https://t.me/sensualcafe')}
          >
            Открыть канал →
          </button>
        </div>
        <div className="footer-credit">
          <button
            className="footer-credit-link"
            onClick={() => openTelegramUrl('https://t.me/Mactedwell')}
          >
            by @Mactedwell
          </button>
        </div>
      </footer>

      {/* Event Detail Bottom Sheet */}
      <EventDetailSheet
        event={selectedEvent}
        isPastWeek={selectedEventIsPastWeek}
        adminMode={isStaff && adminMode}
        onEdit={handleOpenEdit}
        onClose={() => setSelectedEvent(null)}
      />

      {/* Club Rules Bottom Sheet (edit button ONLY for full admins, hidden from moderators!) */}
      <RulesSheet
        open={rulesOpen}
        rules={payload?.rules || FALLBACK_RULES}
        isAdmin={isFullAdmin}
        onSaveRules={isFullAdmin ? handleSaveRules : undefined}
        onClose={() => setRulesOpen(false)}
      />

      {/* Staff Create / Edit Event Sheet (admin + moderator) */}
      {isStaff && (
        <AdminEventSheet
          open={editorOpen}
          initialEvent={editingEvent}
          defaultDate={defaultNewDate}
          currentWeekStart={currentWeekMonday}
          onClose={() => setEditorOpen(false)}
          onSave={handleSaveEvent}
          onHide={handleHideEvent}
        />
      )}

      {/* Hidden Events & Team Sheet (Team tab ONLY for full admins!) */}
      {isStaff && (
        <AdminTeamSheet
          open={teamSheetOpen}
          initialTab={teamSheetTab}
          canManageTeam={isFullAdmin}
          hiddenEvents={hiddenEvents}
          onClose={() => setTeamSheetOpen(false)}
          onRestoreEvent={handleRestoreEvent}
          onEditEvent={handleOpenEdit}
        />
      )}

      {/* Analytics Dashboard Sheet (ONLY for full admins!) */}
      {isFullAdmin && (
        <AdminStatsSheet open={statsOpen} onClose={() => setStatsOpen(false)} />
      )}
    </div>
  );
}

export default App;
