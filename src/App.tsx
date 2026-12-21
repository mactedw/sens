import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { CalendarEvent, EventsPayload, RulesConfig, ThemeConfig } from './types';
import {
  DEFAULT_THEMES,
  eventMatchesTheme,
  getEventThemeIds,
  resolveThemeMeta,
} from './utils/categories';
import {
  fetchSchedule,
  hideAdminEvent,
  saveAdminEvent,
  saveAdminRules,
  saveAdminThemes,
  trackEvent,
  triggerChannelSync,
} from './utils/api';
import {
  addDays,
  formatHumanDate,
  formatUpdatedAt,
  formatWeekRange,
  getMoscowTodayIso,
  getWeekDays,
  parseIsoDate,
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
import { AdminThemesSheet } from './components/AdminThemesSheet';

function diffDaysIso(aIso: string, bIso: string): number {
  const ms = parseIsoDate(aIso).getTime() - parseIsoDate(bIso).getTime();
  return Math.round(ms / 86_400_000);
}

function pluralizeEventsRu(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} событие`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} события`;
  return `${n} событий`;
}

function buildEventCapsuleBackground(ev: CalendarEvent, themes: ThemeConfig[]): string {
  const tids = getEventThemeIds(ev, themes);
  const colors = tids.map((tid) => resolveThemeMeta(tid, themes).color);
  if (colors.length <= 1) {
    return colors[0] || '#e5b36b';
  }
  if (colors.length === 2) {
    return `linear-gradient(112deg, ${colors[0]} 0%, ${colors[0]} 47%, ${colors[1]} 53%, ${colors[1]} 100%)`;
  }
  return `linear-gradient(112deg, ${colors[0]} 0%, ${colors[0]} 31%, ${colors[1]} 35%, ${colors[1]} 65%, ${colors[2]} 69%, ${colors[2]} 100%)`;
}

export function App() {
  const [payload, setPayload] = useState<EventsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const localTodayIso = useMemo(() => getMoscowTodayIso(), []);
  const todayIso = payload?.todayIso || localTodayIso;

  // Rolling 7-day window anchored strictly at todayIso (Сегодня + 6 дней вперёд)
  const [windowStart, setWindowStart] = useState<string>(localTodayIso);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [activeTheme, setActiveTheme] = useState<string>('all');
  const [showThemeArchive, setShowThemeArchive] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  // Staff / Admin state
  const [adminMode, setAdminMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [teamSheetTab, setTeamSheetTab] = useState<'hidden' | 'admins'>('hidden');
  const [statsOpen, setStatsOpen] = useState(false);
  const [themesSheetOpen, setThemesSheetOpen] = useState(false);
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

  // Keep windowStart synced if server todayIso differs on initial load
  useEffect(() => {
    if (payload?.todayIso && windowStart === localTodayIso && payload.todayIso !== localTodayIso) {
      setWindowStart(payload.todayIso);
    }
  }, [payload?.todayIso, localTodayIso, windowStart]);

  const isStaff = Boolean(payload?.isAdmin);
  const userRole = payload?.role ?? (payload?.isAdmin ? 'admin' : null);
  const isFullAdmin = userRole === 'admin';
  const themes: ThemeConfig[] = useMemo(
    () => (payload?.themes && payload.themes.length > 0 ? payload.themes : DEFAULT_THEMES),
    [payload?.themes]
  );

  const allEvents = payload?.events ?? [];

  const hiddenEvents = useMemo(
    () => allEvents.filter((e) => e.status === 'hidden'),
    [allEvents]
  );

  const events = useMemo(
    () => allEvents.filter((e) => e.status !== 'hidden'),
    [allEvents]
  );

  const isPastWindow = windowStart < todayIso;
  const isCurrentWindow = windowStart === todayIso;

  // Step boundaries in exact 7-day multiples from todayIso so < and > always land cleanly back on todayIso
  const { minWindowStart, maxWindowStart } = useMemo(() => {
    if (events.length === 0) {
      return {
        minWindowStart: addDays(todayIso, -7),
        maxWindowStart: addDays(todayIso, 14),
      };
    }
    const earliest = events[0].date;
    const latest = events[events.length - 1].date;
    const daysBack = Math.max(7, diffDaysIso(todayIso, earliest));
    const stepsBack = Math.ceil(daysBack / 7);
    const daysForward = Math.max(14, diffDaysIso(latest, todayIso));
    const stepsForward = Math.max(1, Math.floor(daysForward / 7));

    return {
      minWindowStart: addDays(todayIso, -7 * stepsBack),
      maxWindowStart: addDays(todayIso, 7 * stepsForward),
    };
  }, [events, todayIso]);

  // Flagship upcoming events (today or future, excluding cancelled)
  const flagshipEvents = useMemo(
    () => events.filter((e) => e.isFlagship && e.date >= todayIso && e.status !== 'cancelled'),
    [events, todayIso]
  );

  // All upcoming events across the entire future schedule (for global theme filter view)
  const upcomingEventsAll = useMemo(
    () => events.filter((e) => e.date >= todayIso),
    [events, todayIso]
  );

  const pastEventsAll = useMemo(
    () => events.filter((e) => e.date < todayIso),
    [events, todayIso]
  );

  // Upcoming counts per theme + smart chip order (themes with upcoming > 0 first)
  const { orderedThemes, upcomingCountByTheme } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of themes) counts.set(t.id, 0);
    for (const ev of upcomingEventsAll) {
      for (const tid of getEventThemeIds(ev, themes)) {
        counts.set(tid, (counts.get(tid) ?? 0) + 1);
      }
    }
    const withUpcoming = themes.filter((t) => (counts.get(t.id) ?? 0) > 0);
    const withoutUpcoming = themes.filter((t) => (counts.get(t.id) ?? 0) === 0);
    return {
      orderedThemes: [...withUpcoming, ...withoutUpcoming],
      upcomingCountByTheme: counts,
    };
  }, [themes, upcomingEventsAll]);

  const windowDays = useMemo(() => getWeekDays(windowStart), [windowStart]);
  const windowEndIso = useMemo(() => addDays(windowStart, 6), [windowStart]);

  const windowEventsAll = useMemo(
    () => events.filter((e) => e.date >= windowStart && e.date <= windowEndIso),
    [events, windowStart, windowEndIso]
  );

  const eventsByDayInWindow = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of windowEventsAll) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [windowEventsAll]);

  // Global theme mode: clicking any theme chip shows ALL future events of that theme across all weeks!
  const isGlobalThemeMode = activeTheme !== 'all';

  const pastMatchingThemeEvents = useMemo(() => {
    if (!isGlobalThemeMode) return [];
    return [...pastEventsAll]
      .filter((e) => eventMatchesTheme(e, activeTheme, themes))
      .reverse();
  }, [isGlobalThemeMode, pastEventsAll, activeTheme, themes]);

  const visibleEvents = useMemo(() => {
    if (isGlobalThemeMode) {
      if (showThemeArchive) {
        return pastMatchingThemeEvents;
      }
      return upcomingEventsAll.filter((e) => eventMatchesTheme(e, activeTheme, themes));
    }
    if (selectedDay) {
      return windowEventsAll.filter((e) => e.date === selectedDay);
    }
    return windowEventsAll;
  }, [
    isGlobalThemeMode,
    showThemeArchive,
    pastMatchingThemeEvents,
    upcomingEventsAll,
    activeTheme,
    themes,
    selectedDay,
    windowEventsAll,
  ]);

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

  const handleShiftWindow = (deltaWeeks: number) => {
    hapticSelection();
    const next = addDays(windowStart, deltaWeeks * 7);
    if (next < todayIso) {
      trackEvent('past_week');
    }
    setWindowStart(next);
    setSelectedDay(null);
    setActiveTheme('all');
    setShowThemeArchive(false);
  };

  const handleJumpToday = () => {
    hapticLight();
    setWindowStart(todayIso);
    setSelectedDay(null);
    setActiveTheme('all');
    setShowThemeArchive(false);
  };

  const handleSelectDay = (dayIso: string) => {
    hapticSelection();
    setActiveTheme('all');
    setShowThemeArchive(false);
    setSelectedDay((prev) => (prev === dayIso ? null : dayIso));
  };

  const handleSelectTheme = (themeId: string) => {
    hapticSelection();
    setShowThemeArchive(false);
    if (themeId === 'all' || activeTheme === themeId) {
      setActiveTheme('all');
      return;
    }
    trackEvent('filter_click', { category: themeId });
    setSelectedDay(null);
    setActiveTheme(themeId);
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

  const handleSaveThemes = async (
    nextThemes: ThemeConfig[],
    options?: { reclassify?: boolean }
  ) => {
    await saveAdminThemes(nextThemes, options);
    await reloadSchedule();
    if (activeTheme !== 'all' && !nextThemes.some((t) => t.id === activeTheme)) {
      setActiveTheme('all');
    }
    showToast(
      options?.reclassify
        ? 'Тематики сохранены и афиша переразмечена'
        : 'Тематики клуба обновлены'
    );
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

  const windowStatusLabel = isCurrentWindow
    ? 'Ближайшие 7 дней'
    : isPastWindow
      ? 'Архив · прошлые дни'
      : 'Будущие даты';

  const activeThemeMeta =
    activeTheme !== 'all' ? resolveThemeMeta(activeTheme, themes) : null;

  const selectedEventIsPastDay = selectedEvent ? selectedEvent.date < todayIso : false;
  const defaultNewDate = selectedDay || (windowStart >= todayIso ? windowStart : todayIso);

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

      {/* Staff Action Bar (Moderator: events + sync + hidden; Full Admin: + Themes + Stats + Team) */}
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
                setThemesSheetOpen(true);
              }}
            >
              <Palette size={14} />
              Тематики
            </button>
          )}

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
            {flagshipEvents.map((ev) => {
              const primaryTid = getEventThemeIds(ev, themes)[0];
              return (
                <button
                  key={ev.id}
                  className="flagship-card"
                  onClick={() => handleOpenEvent(ev)}
                >
                  <div className="flagship-bg">
                    <EventCover
                      coverUrl={ev.coverUrl}
                      postUrl={ev.postUrl}
                      isRestrictedPreview={ev.isRestrictedPreview}
                      themeId={primaryTid}
                      themes={themes}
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
              );
            })}
          </div>
        </section>
      )}

      {/* Rolling 7-Day Navigator anchored at Today */}
      <section className="week-panel" aria-label="Календарь от текущего дня">
        <div className="week-nav-row">
          <button
            className="week-arrow"
            onClick={() => handleShiftWindow(-1)}
            disabled={windowStart <= minWindowStart}
            aria-label="Предыдущие 7 дней"
          >
            <ChevronLeft size={18} />
          </button>

          <div className="week-center">
            <div className="week-range-label">{formatWeekRange(windowStart)}</div>
            <div className="week-status-row">
              <span className={`week-badge ${isPastWindow ? 'archive' : ''}`}>
                {windowStatusLabel}
              </span>
              {!isCurrentWindow && (
                <button className="today-jump-btn" onClick={handleJumpToday}>
                  Сегодня
                </button>
              )}
            </div>
          </div>

          <button
            className="week-arrow"
            onClick={() => handleShiftWindow(1)}
            disabled={windowStart >= maxWindowStart}
            aria-label="Следующие 7 дней"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="day-strip">
          {windowDays.map((day) => {
            const dayEvents = eventsByDayInWindow.get(day.iso) ?? [];
            const isSelected = !isGlobalThemeMode && selectedDay === day.iso;
            const isToday = day.iso === todayIso;
            const shownCapsules = dayEvents.slice(0, 3);
            const extraCount = dayEvents.length - shownCapsules.length;
            const countClass =
              dayEvents.length === 1
                ? 'count-1'
                : dayEvents.length === 2
                  ? 'count-2'
                  : 'count-3plus';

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
                title={
                  dayEvents.length > 0
                    ? `${formatHumanDate(day.iso, true)} — ${pluralizeEventsRu(dayEvents.length)}`
                    : formatHumanDate(day.iso, true)
                }
              >
                <span className="day-weekday">{isToday ? 'Сег' : day.weekdayShort}</span>
                <span className="day-num">{day.dayNum}</span>
                <span className={`day-capsules ${countClass}`} aria-hidden="true">
                  {shownCapsules.map((ev) => (
                    <span
                      key={ev.id}
                      className="day-capsule"
                      style={{ background: buildEventCapsuleBackground(ev, themes) }}
                    />
                  ))}
                  {extraCount > 0 && <span className="day-capsule-more">+{extraCount}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Themes Filter Chips (clicking a theme lists ALL upcoming events of that theme!) */}
      <div className="filter-row" role="tablist" aria-label="Фильтр по тематикам">
        <button
          className={`filter-chip ${activeTheme === 'all' ? 'active' : ''}`}
          onClick={() => handleSelectTheme('all')}
          role="tab"
          aria-selected={activeTheme === 'all'}
        >
          7 дней ({windowEventsAll.length})
        </button>

        {orderedThemes.map((t) => {
          const meta = resolveThemeMeta(t.id, themes);
          const count = upcomingCountByTheme.get(t.id) ?? 0;
          const isSelected = activeTheme === t.id;
          return (
            <button
              key={t.id}
              className={[
                'filter-chip',
                isSelected ? 'active' : '',
                count === 0 && !isSelected ? 'muted-chip' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => handleSelectTheme(t.id)}
              role="tab"
              aria-selected={isSelected}
            >
              <span className="chip-dot" style={{ background: meta.color }} />
              {meta.label}
              {count > 0 ? ` · ${count}` : ''}
            </button>
          );
        })}
      </div>

      {/* View Mode Toolbar */}
      <div className="list-toolbar">
        <span className="list-heading">
          {isGlobalThemeMode && activeThemeMeta
            ? showThemeArchive
              ? `Архив · ${activeThemeMeta.label} (${visibleEvents.length})`
              : `Все будущие · ${activeThemeMeta.label} (${visibleEvents.length})`
            : selectedDay
              ? `${formatHumanDate(selectedDay, true)} · ${pluralizeEventsRu(visibleEvents.length)}`
              : isCurrentWindow
                ? `Ближайшие 7 дней (${visibleEvents.length})`
                : `События (${visibleEvents.length})`}
        </span>

        {isGlobalThemeMode ? (
          <button
            className="show-all-week-btn"
            onClick={() => {
              hapticSelection();
              setActiveTheme('all');
              setShowThemeArchive(false);
            }}
          >
            <X size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
            К 7 дням
          </button>
        ) : (
          selectedDay && (
            <button
              className="show-all-week-btn"
              onClick={() => {
                hapticSelection();
                setSelectedDay(null);
              }}
            >
              Показать все 7 дней
            </button>
          )
        )}
      </div>

      {/* Archive notice for past windows or theme archive (text-only mode) */}
      {(isPastWindow && !isGlobalThemeMode) || (isGlobalThemeMode && showThemeArchive) ? (
        <div className="archive-notice">
          <Archive size={15} color="#e5be84" style={{ flexShrink: 0 }} />
          <span>Прошедшие дни — текстовый архив без обложек, чтобы оценить форматы клуба.</span>
        </div>
      ) : null}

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
          <h3>
            {isGlobalThemeMode && activeThemeMeta
              ? `Пока нет будущих анонсов «${activeThemeMeta.shortLabel}»`
              : 'Событий не найдено'}
          </h3>
          <p>
            {isGlobalThemeMode
              ? 'На ближайшие даты анонсы этой тематики ещё не вышли в канале.'
              : selectedDay
                ? 'На выбранный день пока нет опубликованных мероприятий.'
                : 'Расписание на эти даты ещё не опубликовано в канале — обычно дайджест выходит в воскресенье вечером.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {isGlobalThemeMode && !showThemeArchive && pastMatchingThemeEvents.length > 0 && (
              <button
                className="empty-btn"
                onClick={() => {
                  hapticSelection();
                  setShowThemeArchive(true);
                }}
              >
                Посмотреть прошедшие ({pastMatchingThemeEvents.length})
              </button>
            )}
            {(selectedDay || isGlobalThemeMode) && (
              <button
                className="empty-btn"
                onClick={() => {
                  hapticSelection();
                  setSelectedDay(null);
                  setActiveTheme('all');
                  setShowThemeArchive(false);
                }}
              >
                Вернуться к ближайшим 7 дням
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="events-list">
            {groupedEvents.map((group) => {
              const isTodayGroup = group.date === todayIso;
              return (
                <div key={group.date} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {!selectedDay && (
                    <div className={`day-group-label ${isTodayGroup ? 'is-today' : ''}`}>
                      <span>
                        {formatHumanDate(group.date, true)}
                        {isTodayGroup ? ' · Сегодня' : ''}
                      </span>
                      {group.items.length > 1 && (
                        <span className="day-group-count">
                          {pluralizeEventsRu(group.items.length)}
                        </span>
                      )}
                    </div>
                  )}

                  {group.items.map((ev) => {
                    const evThemeIds = getEventThemeIds(ev, themes);
                    const primaryThemeId = evThemeIds[0];
                    const status = ev.status || 'active';
                    const isCancelled = status === 'cancelled';
                    const evIsPast = ev.date < todayIso;
                    const showThumb = !evIsPast;

                    return (
                      <div
                        key={ev.id}
                        className={`event-card-wrap ${isCancelled ? 'is-cancelled' : ''}`}
                      >
                        <button
                          className={`event-card ${evIsPast ? 'past-card' : ''}`}
                          onClick={() => handleOpenEvent(ev)}
                        >
                          {showThumb && (
                            <div className="event-thumb">
                              <EventCover
                                coverUrl={ev.coverUrl}
                                postUrl={ev.postUrl}
                                isRestrictedPreview={ev.isRestrictedPreview}
                                themeId={primaryThemeId}
                                themes={themes}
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
                                {evThemeIds.slice(0, 2).map((tid) => {
                                  const meta = resolveThemeMeta(tid, themes);
                                  return (
                                    <span
                                      key={tid}
                                      className="category-pill"
                                      style={{ color: meta.color, background: meta.softBg }}
                                    >
                                      {meta.shortLabel}
                                    </span>
                                  );
                                })}
                                {evThemeIds.length > 2 && (
                                  <span className="status-pill coming-soon">
                                    +{evThemeIds.length - 2}
                                  </span>
                                )}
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

                              <h3
                                className={`event-title ${isCancelled ? 'is-cancelled-title' : ''}`}
                              >
                                {ev.title}
                              </h3>
                              {evIsPast && (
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

          {/* Toggle between upcoming & archive inside a selected theme */}
          {isGlobalThemeMode && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
              {!showThemeArchive && pastMatchingThemeEvents.length > 0 ? (
                <button
                  className="show-all-week-btn"
                  onClick={() => {
                    hapticSelection();
                    setShowThemeArchive(true);
                  }}
                >
                  Показать прошедшие по этой теме ({pastMatchingThemeEvents.length})
                </button>
              ) : showThemeArchive ? (
                <button
                  className="show-all-week-btn"
                  onClick={() => {
                    hapticSelection();
                    setShowThemeArchive(false);
                  }}
                >
                  ← Вернуться к будущим событиям темы
                </button>
              ) : null}
            </div>
          )}
        </>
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
        themes={themes}
        isPastDay={selectedEventIsPastDay}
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
          themes={themes}
          defaultDate={defaultNewDate}
          todayIso={todayIso}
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

      {/* Theme Constructor Sheet (ONLY for full admins!) */}
      {isFullAdmin && (
        <AdminThemesSheet
          open={themesSheetOpen}
          themes={themes}
          onSaveThemes={handleSaveThemes}
          onClose={() => setThemesSheetOpen(false)}
        />
      )}

      {/* Analytics Dashboard Sheet (ONLY for full admins!) */}
      {isFullAdmin && (
        <AdminStatsSheet
          open={statsOpen}
          themes={themes}
          onClose={() => setStatsOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
