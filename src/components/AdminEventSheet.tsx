import { useEffect, useRef, useState } from 'react';
import { EyeOff, ImagePlus, Loader2, Save, Sparkles, Star, Trash2, X } from 'lucide-react';
import type { CalendarEvent, EventStatus, ThemeConfig } from '../types';
import { DEFAULT_THEMES, getEventThemeIds, resolveThemeMeta } from '../utils/categories';
import { compressCoverImage } from '../utils/imageCompress';
import { getTelegramWebApp, hapticLight, hapticSelection } from '../utils/telegram';

interface AdminEventSheetProps {
  open: boolean;
  initialEvent: CalendarEvent | null;
  themes?: ThemeConfig[];
  defaultDate: string;
  todayIso: string;
  onClose: () => void;
  onSave: (payload: Partial<CalendarEvent>) => Promise<void>;
  onHide: (id: string) => Promise<void>;
}

const STATUS_OPTIONS: Array<{ id: EventStatus; label: string }> = [
  { id: 'active', label: 'Активно' },
  { id: 'coming_soon', label: 'Анонс скоро' },
  { id: 'sold_out', label: 'Мест нет' },
  { id: 'cancelled', label: 'Отменено' },
  { id: 'hidden', label: 'Скрыто' },
];

const QUICK_TAGS = ['Дресс-код', 'Вайб-чек', 'Баланс М/Ж', 'Тайм-кафе', 'Для девушек', 'Ночная'];

export function AdminEventSheet({
  open,
  initialEvent,
  themes = DEFAULT_THEMES,
  defaultDate,
  todayIso,
  onClose,
  onSave,
  onHide,
}: AdminEventSheetProps) {
  const activeThemes = themes.length > 0 ? themes : DEFAULT_THEMES;
  const fallbackThemeId = activeThemes[0]?.id || 'party';

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [timeStart, setTimeStart] = useState('19:00');
  const [timeEnd, setTimeEnd] = useState('22:30');
  const [selectedThemes, setSelectedThemes] = useState<string[]>([fallbackThemeId]);
  const [status, setStatus] = useState<EventStatus>('coming_soon');
  const [isFlagship, setIsFlagship] = useState(false);
  const [price, setPrice] = useState('Тайм-кафе + донейшен');
  const [managerHandle, setManagerHandle] = useState('@senscafe');
  const [summary, setSummary] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialEvent) {
      setTitle(initialEvent.title);
      setDate(initialEvent.date);
      setTimeStart(initialEvent.timeStart || '');
      setTimeEnd(initialEvent.timeEnd || '');
      setSelectedThemes(getEventThemeIds(initialEvent, activeThemes));
      setStatus(initialEvent.status || 'active');
      setIsFlagship(Boolean(initialEvent.isFlagship));
      setPrice(initialEvent.price);
      setManagerHandle(initialEvent.managerHandle);
      setSummary(initialEvent.summary);
      setTagsText((initialEvent.tags || []).join(', '));
      setPostUrl(initialEvent.postUrl || '');
      setCoverUrl(initialEvent.coverUrl || null);
    } else {
      setTitle('');
      setDate(defaultDate);
      setTimeStart('19:00');
      setTimeEnd('22:30');
      setSelectedThemes([activeThemes.find((t) => t.id === 'games')?.id || fallbackThemeId]);
      setStatus('coming_soon');
      setIsFlagship(false);
      setPrice('Тайм-кафе + донейшен');
      setManagerHandle('@senscafe');
      setSummary('');
      setTagsText('');
      setPostUrl('');
      setCoverUrl(null);
    }
  }, [open, initialEvent, defaultDate, activeThemes, fallbackThemeId]);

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

  if (!open) return null;

  const isPastDate = date < todayIso;

  const handleToggleTheme = (themeId: string) => {
    hapticSelection();
    setSelectedThemes((prev) => {
      if (prev.includes(themeId)) {
        if (prev.length === 1) return prev; // keep at least 1 theme
        return prev.filter((id) => id !== themeId);
      }
      if (prev.length >= 3) {
        // Replace the 3rd theme
        return [...prev.slice(0, 2), themeId];
      }
      return [...prev, themeId];
    });
  };

  const handleToggleQuickTag = (tag: string) => {
    hapticSelection();
    const list = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (list.includes(tag)) {
      setTagsText(list.filter((t) => t !== tag).join(', '));
    } else {
      setTagsText([...list, tag].join(', '));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressCoverImage(file);
      setCoverUrl(compressed);
      hapticLight();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обработать фото');
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Введите название события');
      return;
    }
    if (!date) {
      setError('Выберите дату');
      return;
    }
    setError(null);
    setSaving(true);
    const finalThemes = selectedThemes.length > 0 ? selectedThemes.slice(0, 3) : [fallbackThemeId];
    try {
      await onSave({
        id: initialEvent?.id,
        title: title.trim(),
        date,
        timeStart: timeStart.trim() || null,
        timeEnd: timeEnd.trim() || null,
        themes: finalThemes,
        category: finalThemes[0],
        status,
        isFlagship,
        price: price.trim() || 'Уточняйте при записи',
        managerHandle: managerHandle.trim() || '@senscafe',
        summary: summary.trim(),
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        postUrl: postUrl.trim() || null,
        coverUrl: isPastDate ? null : coverUrl,
      });
      hapticLight();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleHideClick = async () => {
    if (!initialEvent) return;
    setSaving(true);
    setError(null);
    try {
      await onHide(initialEvent.id);
      hapticLight();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка скрытия');
    } finally {
      setSaving(false);
    }
  };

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
            {initialEvent ? 'Редактирование события' : 'Новое событие'}
          </span>
        </div>

        <h2 className="sheet-title" style={{ fontSize: 23, marginBottom: 14 }}>
          {initialEvent ? initialEvent.title : 'Добавить в афишу'}
        </h2>

        <form className="admin-form" onSubmit={handleSubmit}>
          <label className="admin-field">
            <span>Название *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Вечер настольных игр"
              required
            />
          </label>

          <div className="admin-row-3">
            <label className="admin-field">
              <span>Дата *</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
            <label className="admin-field">
              <span>Начало</span>
              <input
                type="time"
                value={timeStart}
                onChange={(e) => setTimeStart(e.target.value)}
              />
            </label>
            <label className="admin-field">
              <span>Конец</span>
              <input
                type="time"
                value={timeEnd}
                onChange={(e) => setTimeEnd(e.target.value)}
              />
            </label>
          </div>

          <div className="admin-field">
            <span>Тематики (от 1 до 3, первая ★ — основная)</span>
            <div className="admin-pill-group">
              {activeThemes.map((t) => {
                const meta = resolveThemeMeta(t.id, activeThemes);
                const idx = selectedThemes.indexOf(t.id);
                const isSelected = idx !== -1;
                const isPrimary = idx === 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`admin-choice-pill ${isSelected ? 'active' : ''}`}
                    onClick={() => handleToggleTheme(t.id)}
                  >
                    <span className="chip-dot" style={{ background: meta.color }} />
                    {meta.shortLabel}
                    {isPrimary && <Star size={11} fill="#e5be84" color="#e5be84" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="admin-field">
            <span>Статус</span>
            <div className="admin-pill-group">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`admin-choice-pill ${status === opt.id ? 'active' : ''}`}
                  onClick={() => {
                    hapticSelection();
                    setStatus(opt.id);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`admin-toggle-row ${isFlagship ? 'active' : ''}`}
            onClick={() => {
              hapticSelection();
              setIsFlagship((v) => !v);
            }}
          >
            <span className="admin-toggle-label">
              <Sparkles size={15} color="#e5be84" />
              Крупное событие (показать в карусели «Скоро»)
            </span>
            <span className={`admin-switch ${isFlagship ? 'on' : ''}`} />
          </button>

          <div className="admin-row-2">
            <label className="admin-field">
              <span>Стоимость</span>
              <input
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Тайм-кафе + донейшен"
              />
            </label>
            <label className="admin-field">
              <span>Менеджер</span>
              <input
                type="text"
                value={managerHandle}
                onChange={(e) => setManagerHandle(e.target.value)}
                placeholder="@senscafe"
              />
            </label>
          </div>

          <label className="admin-field">
            <span>Краткое описание</span>
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="2–3 предложения о формате вечера..."
            />
          </label>

          <div className="admin-field">
            <span>Теги условий (через запятую)</span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Дресс-код, До 20 мест, Вайб-чек"
            />
            <div className="admin-quick-tags">
              {QUICK_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="admin-quick-tag"
                  onClick={() => handleToggleQuickTag(t)}
                >
                  + {t}
                </button>
              ))}
            </div>
          </div>

          <label className="admin-field">
            <span>Ссылка на пост в Telegram (необязательно для «Анонс скоро»)</span>
            <input
              type="url"
              value={postUrl}
              onChange={(e) => setPostUrl(e.target.value)}
              placeholder="https://t.me/sensualcafe/..."
            />
          </label>

          {/* Single cover image upload (automatically disabled for past dates) */}
          <div className="admin-field">
            <span>Обложка (строго 1 фото; из поста Telegram тянется автоматически)</span>
            {isPastDate ? (
              <div className="admin-hint-box">
                Для прошедших дней обложки отключены — хранится только текстовый архив.
              </div>
            ) : (
              <div className="admin-cover-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                {coverUrl ? (
                  <div className="admin-cover-preview">
                    <img src={coverUrl} alt="Обложка" />
                    <button
                      type="button"
                      className="admin-cover-remove"
                      onClick={() => setCoverUrl(null)}
                      aria-label="Убрать обложку"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  disabled={compressing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {compressing ? <Loader2 size={15} className="spin" /> : <ImagePlus size={15} />}
                  {coverUrl ? 'Заменить фото' : 'Загрузить 1 фото (~40 КБ)'}
                </button>
              </div>
            )}
          </div>

          {error && <div className="admin-error-box">{error}</div>}

          <div className="sheet-actions" style={{ marginTop: 6 }}>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
              {saving ? 'Сохраняем…' : 'Сохранить в календарь'}
            </button>

            {initialEvent && initialEvent.status !== 'hidden' && (
              <button
                type="button"
                className="btn-danger-soft"
                disabled={saving}
                onClick={handleHideClick}
              >
                <EyeOff size={15} />
                Скрыть из афиши (парсер не вернёт)
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
