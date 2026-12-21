import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  ExternalLink,
  Eye,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { AnalyticsSummary, ThemeConfig } from '../types';
import { fetchAdminStats } from '../utils/api';
import { DEFAULT_THEMES, resolveThemeMeta, VELVET_PALETTE } from '../utils/categories';
import { formatHumanDate } from '../utils/dates';
import { getTelegramWebApp, hapticLight, hapticSelection } from '../utils/telegram';

interface AdminStatsSheetProps {
  open: boolean;
  themes?: ThemeConfig[];
  onClose: () => void;
}

export function AdminStatsSheet({ open, themes = DEFAULT_THEMES, onClose }: AdminStatsSheetProps) {
  const [stats, setStats] = useState<AnalyticsSummary | null>(null);
  const [scope, setScope] = useState<'upcoming' | 'all'>('upcoming');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить статистику');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    loadStats();
  }, [open, loadStats]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    const tg = getTelegramWebApp();
    if (tg?.BackButton) {
      tg.BackButton.show();
      tg.BackButton.onClick(onClose);
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (tg?.BackButton) {
        tg.BackButton.offClick(onClose);
        tg.BackButton.hide();
      }
    };
  }, [open, onClose]);

  const filteredEvents = useMemo(() => {
    if (!stats) return [];
    if (scope === 'all') return stats.topEvents;
    return stats.topEvents.filter((e) => e.isUpcoming);
  }, [stats, scope]);

  if (!open) return null;

  const overallConv =
    stats && stats.totalViews > 0
      ? Math.min(100, Math.round((stats.totalBookings / stats.totalViews) * 100))
      : 0;

  const maxDailyUnique = stats
    ? Math.max(1, ...stats.dailyOpens.map((d) => d.unique || d.opens))
    : 1;

  const maxCatViews = stats
    ? Math.max(1, ...stats.categoryStats.map((c) => c.views))
    : 1;

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <button className="sheet-close-btn" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>

        <div className="sheet-pills">
          <span
            className="category-pill"
            style={{ color: '#e5be84', background: 'rgba(229, 190, 132, 0.14)' }}
          >
            <BarChart3 size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Только гости · без трафика команды
          </span>
        </div>

        <div className="stats-header-row">
          <h2 className="sheet-title" style={{ fontSize: 24, margin: 0 }}>
            Статистика афиши
          </h2>
          <button
            className="admin-icon-btn"
            onClick={() => {
              hapticLight();
              loadStats();
            }}
            disabled={loading}
            aria-label="Обновить статистику"
          >
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          </button>
        </div>

        {error && <div className="admin-error-box" style={{ marginBottom: 12 }}>{error}</div>}

        {loading && !stats ? (
          <div className="admin-hint-box">Собираем свежую статистику из Redis…</div>
        ) : stats ? (
          <div className="stats-body">
            {/* KPI Grid */}
            <div className="stats-kpi-grid">
              <div className="stats-kpi-card accent">
                <div className="stats-kpi-label">
                  <Users size={12} /> Уникальных гостей
                </div>
                <div className="stats-kpi-val">{stats.uniqueAll}</div>
                <div className="stats-kpi-sub">
                  сегодня {stats.uniqueToday} · 7 дн {stats.unique7d}
                </div>
              </div>

              <div className="stats-kpi-card">
                <div className="stats-kpi-label">
                  <MessageCircle size={12} /> Клики «Записаться»
                </div>
                <div className="stats-kpi-val">{stats.totalBookings}</div>
                <div className="stats-kpi-sub">конверсия {overallConv}%</div>
              </div>

              <div className="stats-kpi-card">
                <div className="stats-kpi-label">
                  <Eye size={12} /> Открытия карточек
                </div>
                <div className="stats-kpi-val">{stats.totalViews}</div>
                <div className="stats-kpi-sub">заходов всего {stats.opensAll}</div>
              </div>

              <div className="stats-kpi-card">
                <div className="stats-kpi-label">
                  <ExternalLink size={12} /> Переходы в пост
                </div>
                <div className="stats-kpi-val">{stats.totalPostClicks}</div>
                <div className="stats-kpi-sub">
                  заходов сегодня {stats.opensToday}
                </div>
              </div>
            </div>

            {/* 7-day unique guests mini bar chart */}
            <div className="stats-section">
              <div className="stats-section-title">Уникальные гости за 7 дней</div>
              <div className="stats-bars-7d">
                {stats.dailyOpens.map((day) => {
                  const val = day.unique;
                  const pct = val > 0 ? Math.max(12, Math.round((val / maxDailyUnique) * 100)) : 6;
                  return (
                    <div key={day.date} className="stats-bar-col">
                      <span className="stats-bar-num">{val}</span>
                      <div className="stats-bar-track">
                        <div className="stats-bar-fill" style={{ height: `${pct}%` }} />
                      </div>
                      <span className="stats-bar-day">
                        {day.date.slice(8, 10)}.{day.date.slice(5, 7)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Secondary signals */}
            <div className="stats-mini-row">
              <div className="stats-mini-pill">
                <ShieldCheck size={13} color="#e5be84" />
                Правила (новички): <strong>{stats.rulesOpens}</strong>
              </div>
              <div className="stats-mini-pill">
                <Archive size={13} color="#e5be84" />
                Архив дней: <strong>{stats.pastWeekViews}</strong>
              </div>
            </div>

            {/* Event funnel with Upcoming vs All-Time toggle */}
            <div className="stats-section">
              <div className="stats-section-head">
                <div className="stats-section-title">
                  Воронка по событиям ({filteredEvents.length})
                </div>
                <div className="stats-scope-toggle">
                  <button
                    className={`stats-scope-btn ${scope === 'upcoming' ? 'active' : ''}`}
                    onClick={() => {
                      hapticSelection();
                      setScope('upcoming');
                    }}
                  >
                    Актуальные
                  </button>
                  <button
                    className={`stats-scope-btn ${scope === 'all' ? 'active' : ''}`}
                    onClick={() => {
                      hapticSelection();
                      setScope('all');
                    }}
                  >
                    Всё время
                  </button>
                </div>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="admin-hint-box">
                  Пока нет кликов от гостей — данные появятся сразу после первых просмотров карточек (ваши собственные клики как админа не учитываются).
                </div>
              ) : (
                <div className="stats-events-list">
                  {filteredEvents.map((ev) => {
                    const meta = resolveThemeMeta(ev.category, themes);
                    return (
                      <div key={ev.eventId} className="stats-event-row">
                        <div className="stats-event-head">
                          <span
                            className="chip-dot"
                            style={{ background: meta.color, flexShrink: 0 }}
                          />
                          <span className="stats-event-title">{ev.title}</span>
                          {ev.date && (
                            <span className="stats-event-date">
                              {formatHumanDate(ev.date, false)}
                            </span>
                          )}
                        </div>
                        <div className="stats-event-metrics">
                          <span title="Просмотры карточки">
                            <Eye size={12} /> {ev.views}
                          </span>
                          <span className="metric-book" title="Клики Записаться">
                            <MessageCircle size={12} /> {ev.bookings}
                            {ev.views > 0 ? ` (${ev.conversionPct}%)` : ''}
                          </span>
                          <span title="Переходы в пост">
                            <ExternalLink size={12} /> {ev.postClicks}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Real theme popularity based on actual event views & bookings */}
            <div className="stats-section">
              <div className="stats-section-title">Интерес по тематикам (просмотры / запись)</div>
              <div className="stats-filters-list">
                {stats.categoryStats.map((item) => {
                  const meta = resolveThemeMeta(item.category, themes);
                  const barColor =
                    (item.colorKey && VELVET_PALETTE[item.colorKey]?.color) || meta.color;
                  const label = item.label || meta.label;
                  const pct =
                    item.views > 0 ? Math.max(6, Math.round((item.views / maxCatViews) * 100)) : 0;
                  return (
                    <div key={item.category} className="stats-filter-row wide">
                      <span className="stats-filter-name">{label}</span>
                      <div className="stats-filter-track">
                        <div
                          className="stats-filter-fill"
                          style={{ width: `${pct}%`, background: barColor }}
                        />
                      </div>
                      <span className="stats-filter-val">
                        {item.views} / <b>{item.bookings}</b>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
