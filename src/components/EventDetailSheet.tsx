import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  ExternalLink,
  MessageCircle,
  Pencil,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import type { CalendarEvent, ThemeConfig } from '../types';
import {
  DEFAULT_THEMES,
  extractTelegramPostRef,
  getEventThemeIds,
  resolveThemeMeta,
} from '../utils/categories';
import { formatHumanDate } from '../utils/dates';
import { buildBookingUrl, getTelegramWebApp, openTelegramUrl } from '../utils/telegram';
import { trackEventBeforeRedirect } from '../utils/api';
import { EventCover } from './EventCover';

interface EventDetailSheetProps {
  event: CalendarEvent | null;
  themes?: ThemeConfig[];
  isPastDay: boolean;
  adminMode?: boolean;
  onEdit?: (ev: CalendarEvent) => void;
  onClose: () => void;
}

export function EventDetailSheet({
  event,
  themes = DEFAULT_THEMES,
  isPastDay,
  adminMode = false,
  onEdit,
  onClose,
}: EventDetailSheetProps) {
  const [heroHidden, setHeroHidden] = useState(false);

  useEffect(() => {
    setHeroHidden(false);
  }, [event?.id, event?.coverUrl, event?.postUrl]);

  useEffect(() => {
    if (!event) return;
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
  }, [event, onClose]);

  if (!event) return null;

  const themeIds = getEventThemeIds(event, themes);
  const primaryThemeId = themeIds[0];
  const status = event.status || 'active';
  const dateLabel = formatHumanDate(event.date, true);

  const isComingSoon = status === 'coming_soon';
  const isSoldOut = status === 'sold_out';
  const isCancelled = status === 'cancelled';

  const cleanHandle = event.managerHandle.replace(/^@/, '').trim() || 'senscafe';
  const bookingUrl = isSoldOut
    ? `https://t.me/${cleanHandle}?text=${encodeURIComponent(
        `Привет! Хочу попасть в лист ожидания на «${event.title}» (${dateLabel}).`
      )}`
    : buildBookingUrl(event.managerHandle, event.title, dateLabel);

  const hasPotentialCover =
    Boolean(event.coverUrl) ||
    (!event.isRestrictedPreview && Boolean(extractTelegramPostRef(event.postUrl)));

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <button className="sheet-close-btn" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>

        {/* Past days stay strictly text-only; text-only posts collapse hero cleanly */}
        {!isPastDay && hasPotentialCover && !heroHidden && (
          <div className="sheet-hero">
            <EventCover
              coverUrl={event.coverUrl}
              postUrl={event.postUrl}
              isRestrictedPreview={event.isRestrictedPreview}
              themeId={primaryThemeId}
              themes={themes}
              alt={event.title}
              iconSize={36}
              onAllFailed={() => setHeroHidden(true)}
            />
            <div className="sheet-hero-scrim" />
          </div>
        )}

        <div className="sheet-pills">
          {themeIds.map((tid) => {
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
          {isComingSoon && <span className="status-pill coming-soon">Анонс скоро</span>}
          {isSoldOut && <span className="status-pill sold-out">Мест нет</span>}
          {isCancelled && <span className="status-pill cancelled">Отменено</span>}
          {event.sourceChannel && <span className="sheet-tag">{event.sourceChannel}</span>}
          {isPastDay && <span className="sheet-tag">Архив · прошло</span>}
        </div>

        <h2 className={`sheet-title ${isCancelled ? 'is-cancelled-title' : ''}`}>{event.title}</h2>
        <p className="sheet-summary">{event.summary}</p>

        <div className="sheet-info-grid">
          <div className="sheet-info-row">
            <Calendar size={16} className="sheet-info-icon" />
            <div>
              <div className="sheet-info-label">Дата и время</div>
              <div className="sheet-info-val">
                {dateLabel} · {event.timeDisplay}
              </div>
            </div>
          </div>

          <div className="sheet-info-row">
            <Tag size={16} className="sheet-info-icon" />
            <div>
              <div className="sheet-info-label">Стоимость</div>
              <div className="sheet-info-val">{event.price}</div>
            </div>
          </div>

          <div className="sheet-info-row">
            <UserCheck size={16} className="sheet-info-icon" />
            <div>
              <div className="sheet-info-label">Менеджер записи</div>
              <div className="sheet-info-val">{event.managerHandle}</div>
            </div>
          </div>
        </div>

        {Array.isArray(event.tags) && event.tags.length > 0 && (
          <div className="sheet-tags">
            {event.tags.map((tag) => (
              <span key={tag} className="sheet-tag">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="sheet-actions">
          {!isPastDay && !isCancelled && (
            <button
              className="btn-primary"
              onClick={async () => {
                await trackEventBeforeRedirect('event_book', { eventId: event.id });
                openTelegramUrl(bookingUrl);
              }}
            >
              <MessageCircle size={17} />
              {isSoldOut
                ? `В лист ожидания (${event.managerHandle})`
                : isComingSoon
                  ? `Уточнить / Записаться (${event.managerHandle})`
                  : `Записаться (${event.managerHandle})`}
            </button>
          )}

          {isCancelled && (
            <div className="admin-hint-box" style={{ textAlign: 'center' }}>
              Мероприятие отменено — запись закрыта.
            </div>
          )}

          {event.postUrl && (
            <button
              className={isPastDay || isCancelled ? 'btn-primary' : 'btn-secondary'}
              onClick={async () => {
                await trackEventBeforeRedirect('event_post', { eventId: event.id });
                openTelegramUrl(event.postUrl!);
              }}
            >
              <ExternalLink size={16} />
              Открыть пост полностью
            </button>
          )}

          {isPastDay && (
            <button
              className="btn-secondary"
              onClick={() => openTelegramUrl(`https://t.me/${cleanHandle}`)}
            >
              <Clock size={15} />
              Спросить о повторе ({event.managerHandle})
            </button>
          )}

          {adminMode && onEdit && (
            <button
              className="btn-admin-edit"
              onClick={() => {
                onClose();
                onEdit(event);
              }}
            >
              <Pencil size={15} />
              Редактировать в админке
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
