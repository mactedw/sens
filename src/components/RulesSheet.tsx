import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { RuleItem, RulesConfig } from '../types';
import { getTelegramWebApp, hapticLight, hapticSelection, openTelegramUrl } from '../utils/telegram';

export const FALLBACK_RULES: RulesConfig = {
  badge: 'Памятка гостя 18+',
  heading: 'Как попасть в SensCafe',
  intro:
    'Закрытый секс-позитивный клуб и тайм-кафе в Санкт-Петербурге (район Театральной площади). Вход строго по предварительной записи.',
  items: [
    {
      title: 'Активное согласие — база.',
      text: 'Любой контакт и взаимодействие возможны только при явном согласии; границы можно остановить в любой момент.',
    },
    {
      title: 'Конфиденциальность адреса.',
      text: 'Точный адрес выдаётся после записи — его запрещено публиковать в открытых источниках.',
    },
    {
      title: 'Формат тайм-кафе.',
      text: 'В будни обычно действует тариф тайм-кафе (чай и снеки включены) + донейшен ведущему. На ночные вечеринки — отдельный билет и дресс-код.',
    },
    {
      title: 'Без лишнего.',
      text: 'Запрещены наркотики, сильное опьянение, коммерческие услуги и нежелательные сообщения подписчикам канала.',
    },
  ],
  contactLabel: 'Написать администратору @SensCafe',
  contactHandle: '@SensCafe',
  fullRulesLabel: 'Читать полные правила клуба',
  fullRulesUrl: 'https://t.me/sensualcafe/763',
};

interface RulesSheetProps {
  open: boolean;
  rules: RulesConfig;
  isAdmin?: boolean;
  onSaveRules?: (next: RulesConfig) => Promise<void>;
  onClose: () => void;
}

export function RulesSheet({
  open,
  rules,
  isAdmin = false,
  onSaveRules,
  onClose,
}: RulesSheetProps) {
  const [editing, setEditing] = useState(false);
  const [badge, setBadge] = useState(rules.badge);
  const [heading, setHeading] = useState(rules.heading);
  const [intro, setIntro] = useState(rules.intro);
  const [items, setItems] = useState<RuleItem[]>(rules.items);
  const [contactHandle, setContactHandle] = useState(rules.contactHandle);
  const [contactLabel, setContactLabel] = useState(rules.contactLabel);
  const [fullRulesUrl, setFullRulesUrl] = useState(rules.fullRulesUrl);
  const [fullRulesLabel, setFullRulesLabel] = useState(rules.fullRulesLabel);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEditing(false);
      setError(null);
      return;
    }
    setBadge(rules.badge);
    setHeading(rules.heading);
    setIntro(rules.intro);
    setItems(rules.items.map((it) => ({ ...it })));
    setContactHandle(rules.contactHandle);
    setContactLabel(rules.contactLabel);
    setFullRulesUrl(rules.fullRulesUrl);
    setFullRulesLabel(rules.fullRulesLabel);
  }, [open, rules]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editing) setEditing(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const tg = getTelegramWebApp();
    const handleBack = () => {
      if (editing) setEditing(false);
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
  }, [open, editing, onClose]);

  if (!open) return null;

  const handleItemChange = (index: number, field: 'title' | 'text', value: string) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  };

  const handleAddItem = () => {
    hapticSelection();
    setItems((prev) => [...prev, { title: '', text: '' }]);
  };

  const handleRemoveItem = (index: number) => {
    hapticSelection();
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveRules) return;
    if (!heading.trim()) {
      setError('Укажите заголовок');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSaveRules({
        badge: badge.trim() || FALLBACK_RULES.badge,
        heading: heading.trim(),
        intro: intro.trim(),
        items: items
          .map((it) => ({ title: it.title.trim(), text: it.text.trim() }))
          .filter((it) => it.title || it.text),
        contactHandle: contactHandle.trim(),
        contactLabel: contactLabel.trim(),
        fullRulesUrl: fullRulesUrl.trim(),
        fullRulesLabel: fullRulesLabel.trim(),
      });
      hapticLight();
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения правил');
    } finally {
      setSaving(false);
    }
  };

  const cleanContact = (rules.contactHandle || '').replace(/^@/, '').trim();

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <button className="sheet-close-btn" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>

        {!editing ? (
          <>
            <div className="sheet-pills">
              <span
                className="category-pill"
                style={{ color: '#e5be84', background: 'rgba(229, 190, 132, 0.14)' }}
              >
                <ShieldCheck size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                {rules.badge}
              </span>
            </div>

            <h2 className="sheet-title">{rules.heading}</h2>
            {rules.intro && <p className="sheet-summary">{rules.intro}</p>}

            <ul className="rules-list">
              {rules.items.map((item, idx) => (
                <li key={idx} className="rules-item">
                  <span className="rules-bullet">{String(idx + 1).padStart(2, '0')}</span>
                  <span>
                    {item.title && <strong>{item.title} </strong>}
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>

            <div className="sheet-actions">
              {cleanContact && (
                <button
                  className="btn-primary"
                  onClick={() => openTelegramUrl(`https://t.me/${cleanContact}`)}
                >
                  <MessageCircle size={17} />
                  {rules.contactLabel || `Написать ${rules.contactHandle}`}
                </button>
              )}

              {rules.fullRulesUrl && (
                <button
                  className="btn-secondary"
                  onClick={() => openTelegramUrl(rules.fullRulesUrl)}
                >
                  <ExternalLink size={16} />
                  {rules.fullRulesLabel || 'Читать полные правила клуба'}
                </button>
              )}

              {isAdmin && onSaveRules && (
                <button
                  className="btn-admin-edit"
                  onClick={() => {
                    hapticSelection();
                    setEditing(true);
                  }}
                >
                  <Pencil size={15} />
                  Редактировать правила
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="sheet-pills">
              <span
                className="category-pill"
                style={{ color: '#e5be84', background: 'rgba(229, 190, 132, 0.14)' }}
              >
                Редактор правил
              </span>
            </div>

            <h2 className="sheet-title" style={{ fontSize: 23, marginBottom: 14 }}>
              Правила и памятка
            </h2>

            <form className="admin-form" onSubmit={handleSubmit}>
              <div className="admin-row-2">
                <label className="admin-field">
                  <span>Заголовок *</span>
                  <input
                    type="text"
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    required
                  />
                </label>
                <label className="admin-field">
                  <span>Бейдж сверху</span>
                  <input
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                  />
                </label>
              </div>

              <label className="admin-field">
                <span>Вводный текст</span>
                <textarea
                  rows={2}
                  value={intro}
                  onChange={(e) => setIntro(e.target.value)}
                />
              </label>

              <div className="admin-field">
                <span>Пункты правил ({items.length})</span>
                <div className="admin-rules-editor-list">
                  {items.map((item, idx) => (
                    <div key={idx} className="admin-rule-card">
                      <div className="admin-rule-card-head">
                        <span className="rules-bullet">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => handleItemChange(idx, 'title', e.target.value)}
                          placeholder="Короткий жирный заголовок пункта"
                        />
                        <button
                          type="button"
                          className="admin-icon-btn danger"
                          onClick={() => handleRemoveItem(idx)}
                          aria-label="Удалить пункт"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={item.text}
                        onChange={(e) => handleItemChange(idx, 'text', e.target.value)}
                        placeholder="Текст правила..."
                      />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn-secondary"
                  style={{ marginTop: 6, padding: '9px 12px', fontSize: 13 }}
                  onClick={handleAddItem}
                >
                  <Plus size={15} />
                  Добавить пункт правила
                </button>
              </div>

              <div className="admin-row-2">
                <label className="admin-field">
                  <span>Контакт (@username)</span>
                  <input
                    type="text"
                    value={contactHandle}
                    onChange={(e) => setContactHandle(e.target.value)}
                    placeholder="@SensCafe"
                  />
                </label>
                <label className="admin-field">
                  <span>Текст кнопки контакта</span>
                  <input
                    type="text"
                    value={contactLabel}
                    onChange={(e) => setContactLabel(e.target.value)}
                    placeholder="Написать администратору"
                  />
                </label>
              </div>

              <div className="admin-row-2">
                <label className="admin-field">
                  <span>Ссылка на полные правила</span>
                  <input
                    type="url"
                    value={fullRulesUrl}
                    onChange={(e) => setFullRulesUrl(e.target.value)}
                    placeholder="https://t.me/sensualcafe/763"
                  />
                </label>
                <label className="admin-field">
                  <span>Текст кнопки правил</span>
                  <input
                    type="text"
                    value={fullRulesLabel}
                    onChange={(e) => setFullRulesLabel(e.target.value)}
                    placeholder="Читать полные правила"
                  />
                </label>
              </div>

              {error && <div className="admin-error-box">{error}</div>}

              <div className="sheet-actions" style={{ marginTop: 4 }}>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                  {saving ? 'Сохраняем…' : 'Сохранить правила'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                >
                  Отмена
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
