import { useEffect } from 'react';
import {
  Calendar,
  Clock,
  ExternalLink,
  MessageCircle,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import type { CalendarEvent } from '../types';
import { CATEGORIES } from '../utils/categories';
import { formatHumanDate } from '../utils/dates';
import { buildBookingUrl, getTelegramWebApp, openTelegramUrl } from '../utils/telegram';
import { EventCover } from './EventCover';

interface EventDetailSheetProps {
  event: CalendarEvent | null;
  isPastWeek: boolean;
  onClose: () => void;
}

export function EventDetailSheet({ event, isPastWeek, onClose }: EventDetailSheetProps) {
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

  const cat = CATEGORIES[event.category];
  const dateLabel = formatHumanDate(event.date, true);
  const bookingUrl = buildBookingUrl(event.managerHandle, event.title, dateLabel);

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <button className="sheet-close-btn" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>

        {/* Past weeks stay strictly text-only (no hero cover rendered) */}
        {!isPastWeek && event.coverUrl && (
          <div className="sheet-hero">
            <EventCover coverUrl={event.coverUrl} category={event.category} alt={event.title} iconSize={36} />
            <div className="sheet-hero-scrim" />
          </div>
        )}

        <div className="sheet-pills">
          <span
            className="category-pill"
            style={{ color: cat.color, background: cat.softBg }}
          >
            {cat.shortLabel}
          </span>
          {event.sourceChannel && (
            <span className="sheet-tag">{event.sourceChannel}</span>
          )}
          {isPastWeek && <span className="sheet-tag">Архив · прошло</span>}
        </div>

        <h2 className="sheet-title">{event.title}</h2>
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

        {event.tags.length > 0 && (
          <div className="sheet-tags">
            {event.tags.map((tag) => (
              <span key={tag} className="sheet-tag">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="sheet-actions">
          {!isPastWeek && (
            <button
              className="btn-primary"
              onClick={() => openTelegramUrl(bookingUrl)}
            >
              <MessageCircle size={17} />
              Записаться ({event.managerHandle})
            </button>
          )}

          <button
            className={isPastWeek ? 'btn-primary' : 'btn-secondary'}
            onClick={() => openTelegramUrl(event.postUrl)}
          >
            <ExternalLink size={16} />
            Открыть пост полностью
          </button>

          {isPastWeek && (
            <button
              className="btn-secondary"
              onClick={() => openTelegramUrl(`https://t.me/${event.managerHandle.replace(/^@/, '')}`)}
            >
              <Clock size={15} />
              Спросить о повторе ({event.managerHandle})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
