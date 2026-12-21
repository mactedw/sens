import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { ThemeColorKey, ThemeConfig, ThemeIconKey } from '../types';
import {
  COLOR_PRESET_LIST,
  DEFAULT_THEMES,
  ICON_KEY_LIST,
  VELVET_PALETTE,
} from '../utils/categories';
import { getTelegramWebApp, hapticLight, hapticSelection } from '../utils/telegram';
import { ThemeGlyph } from './EventCover';

interface AdminThemesSheetProps {
  open: boolean;
  themes: ThemeConfig[];
  onSaveThemes: (
    nextThemes: ThemeConfig[],
    options?: { reclassify?: boolean }
  ) => Promise<void>;
  onClose: () => void;
}

function makeThemeId(label: string): string {
  const translitMap: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
    ы: 'y', э: 'e', ю: 'yu', я: 'ya',
  };
  const slug = label
    .toLowerCase()
    .split('')
    .map((c) => translitMap[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22);
  return slug || `theme-${Math.random().toString(36).slice(2, 7)}`;
}

export function AdminThemesSheet({
  open,
  themes,
  onSaveThemes,
  onClose,
}: AdminThemesSheetProps) {
  const [draftList, setDraftList] = useState<ThemeConfig[]>(themes);
  const [editingIdx, setEditingIdx] = useState<number | 'new' | null>(null);

  // Form fields for add / edit single theme
  const [label, setLabel] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [colorKey, setColorKey] = useState<ThemeColorKey>('crimson');
  const [iconKey, setIconKey] = useState<ThemeIconKey>('sparkles');
  const [keywordsText, setKeywordsText] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEditingIdx(null);
      setError(null);
      return;
    }
    setDraftList(
      (themes.length > 0 ? themes : DEFAULT_THEMES).map((t) => ({
        ...t,
        keywords: [...(t.keywords || [])],
      }))
    );
  }, [open, themes]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingIdx !== null) setEditingIdx(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const tg = getTelegramWebApp();
    const handleBack = () => {
      if (editingIdx !== null) setEditingIdx(null);
      else onClose();
    };
    if (tg?.BackButton) {
      tg.BackButton.show();
      tg.BackButton.onClick(handleBack);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (tg?.BackButton) {
        tg.BackButton.offClick(handleBack);
        tg.BackButton.hide();
      }
    };
  }, [open, editingIdx, onClose]);

  if (!open) return null;

  const openNewThemeForm = () => {
    hapticSelection();
    setLabel('');
    setShortLabel('');
    setColorKey('emerald');
    setIconKey('film');
    setKeywordsText('');
    setError(null);
    setEditingIdx('new');
  };

  const openEditThemeForm = (idx: number) => {
    hapticSelection();
    const t = draftList[idx];
    setLabel(t.label);
    setShortLabel(t.shortLabel);
    setColorKey(t.colorKey);
    setIconKey(t.iconKey);
    setKeywordsText((t.keywords || []).join(', '));
    setError(null);
    setEditingIdx(idx);
  };

  const handleApplyThemeForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError('Укажите название тематики');
      return;
    }
    const cleanShort = shortLabel.trim() || cleanLabel.slice(0, 18);
    const kws = keywordsText
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    setDraftList((prev) => {
      if (editingIdx === 'new') {
        let id = makeThemeId(cleanLabel);
        if (prev.some((x) => x.id === id)) {
          id = `${id}-${Math.random().toString(36).slice(2, 5)}`;
        }
        return [
          ...prev,
          {
            id,
            label: cleanLabel,
            shortLabel: cleanShort,
            colorKey,
            iconKey,
            keywords: kws,
          },
        ];
      }
      if (typeof editingIdx === 'number') {
        return prev.map((item, i) =>
          i === editingIdx
            ? {
                ...item,
                label: cleanLabel,
                shortLabel: cleanShort,
                colorKey,
                iconKey,
                keywords: kws,
              }
            : item
        );
      }
      return prev;
    });

    hapticLight();
    setEditingIdx(null);
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftList.length) return;
    hapticSelection();
    setDraftList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleDelete = (idx: number) => {
    if (draftList.length <= 1) {
      setError('Должна остаться хотя бы одна тематика');
      return;
    }
    hapticSelection();
    setDraftList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePersist = async (reclassify: boolean) => {
    setError(null);
    setSaving(true);
    try {
      await onSaveThemes(draftList, { reclassify });
      hapticLight();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения тематик');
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
            <Palette size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Конструктор тематик · только админы
          </span>
        </div>

        {editingIdx === null ? (
          <>
            <h2 className="sheet-title" style={{ fontSize: 23, marginBottom: 6 }}>
              Тематики клуба ({draftList.length})
            </h2>
            <p className="sheet-summary" style={{ fontSize: 12.5, marginBottom: 14 }}>
              Настройте рубрики фильтра и ключевые слова, по которым автопарсер сам размечает новые анонсы из канала.
            </p>

            {error && <div className="admin-error-box" style={{ marginBottom: 10 }}>{error}</div>}

            <div className="admin-list" style={{ marginBottom: 12 }}>
              {draftList.map((t, idx) => {
                const pal = VELVET_PALETTE[t.colorKey] ?? VELVET_PALETTE.amber;
                return (
                  <div key={t.id} className="admin-list-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div
                        className="theme-swatch-badge"
                        style={{ background: pal.gradient, borderColor: pal.softBg }}
                      >
                        <ThemeGlyph iconKey={t.iconKey} color={pal.color} size={16} />
                      </div>
                      <div className="admin-list-main">
                        <div className="admin-list-title">{t.label}</div>
                        <div className="admin-list-sub">
                          бейдж «{t.shortLabel}» · слов: {t.keywords?.length || 0}
                        </div>
                      </div>
                    </div>

                    <div className="admin-list-actions">
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Выше"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        disabled={idx === draftList.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Ниже"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-btn"
                        onClick={() => openEditThemeForm(idx)}
                        aria-label="Редактировать"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="admin-icon-btn danger"
                        onClick={() => handleDelete(idx)}
                        aria-label="Удалить"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="btn-secondary"
              style={{ marginBottom: 14, padding: '10px 14px', fontSize: 13 }}
              onClick={openNewThemeForm}
            >
              <Plus size={15} />
              Добавить новую тематику
            </button>

            <div className="sheet-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={() => handlePersist(true)}
              >
                {saving ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
                Сохранить и переразметить афишу
              </button>

              <button
                type="button"
                className="btn-secondary"
                disabled={saving}
                onClick={() => handlePersist(false)}
              >
                <Save size={15} />
                Сохранить без переразметки старых
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="sheet-title" style={{ fontSize: 23, marginBottom: 14 }}>
              {editingIdx === 'new' ? 'Новая тематика' : 'Редактировать тематику'}
            </h2>

            <form className="admin-form" onSubmit={handleApplyThemeForm}>
              <div className="admin-row-2">
                <label className="admin-field">
                  <span>Название в фильтре *</span>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Киноночи"
                    required
                  />
                </label>
                <label className="admin-field">
                  <span>Короткий бейдж</span>
                  <input
                    type="text"
                    value={shortLabel}
                    onChange={(e) => setShortLabel(e.target.value)}
                    placeholder="Кино"
                  />
                </label>
              </div>

              <div className="admin-field">
                <span>Оттенок из палитры SensCafe</span>
                <div className="theme-color-grid">
                  {COLOR_PRESET_LIST.map((preset) => {
                    const active = colorKey === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        className={`theme-color-swatch ${active ? 'active' : ''}`}
                        style={{ background: preset.gradient, borderColor: active ? preset.color : undefined }}
                        onClick={() => {
                          hapticSelection();
                          setColorKey(preset.key);
                        }}
                        title={preset.name}
                      >
                        <span className="swatch-dot" style={{ background: preset.color }}>
                          {active && <Check size={11} color="#12080c" strokeWidth={3} />}
                        </span>
                        <span className="swatch-name">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="admin-field">
                <span>Иконка заглушки</span>
                <div className="theme-icon-grid">
                  {ICON_KEY_LIST.map((ik) => {
                    const active = iconKey === ik;
                    const pal = VELVET_PALETTE[colorKey] ?? VELVET_PALETTE.amber;
                    return (
                      <button
                        key={ik}
                        type="button"
                        className={`theme-icon-cell ${active ? 'active' : ''}`}
                        onClick={() => {
                          hapticSelection();
                          setIconKey(ik);
                        }}
                      >
                        <ThemeGlyph iconKey={ik} color={active ? pal.color : '#ae9ca2'} size={18} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="admin-field">
                <span>Ключевые слова для автопарсера (через запятую)</span>
                <textarea
                  rows={3}
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="кино, фильм, просмотр, кино-ночь"
                />
              </label>

              {error && <div className="admin-error-box">{error}</div>}

              <div className="sheet-actions" style={{ marginTop: 4 }}>
                <button type="submit" className="btn-primary">
                  <Check size={16} />
                  Готово (в список тематик)
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditingIdx(null)}
                >
                  Назад к списку
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
