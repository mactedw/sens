import { useEffect, useState } from 'react';
import { Eye, Loader2, Pencil, RotateCcw, Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { AdminEntry, CalendarEvent } from '../types';
import { addAdminEntry, fetchAdminsList, removeAdminEntry } from '../utils/api';
import { formatHumanDate } from '../utils/dates';
import { getTelegramWebApp, hapticLight, hapticSelection } from '../utils/telegram';

interface AdminTeamSheetProps {
  open: boolean;
  initialTab: 'hidden' | 'admins';
  hiddenEvents: CalendarEvent[];
  onClose: () => void;
  onRestoreEvent: (ev: CalendarEvent) => Promise<void>;
  onEditEvent: (ev: CalendarEvent) => void;
}

export function AdminTeamSheet({
  open,
  initialTab,
  hiddenEvents,
  onClose,
  onRestoreEvent,
  onEditEvent,
}: AdminTeamSheetProps) {
  const [tab, setTab] = useState<'hidden' | 'admins'>(initialTab);
  const [admins, setAdmins] = useState<AdminEntry[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newValue, setNewValue] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError(null);
    setLoadingAdmins(true);
    fetchAdminsList()
      .then((list) => setAdmins(list))
      .catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
      .finally(() => setLoadingAdmins(false));
  }, [open, initialTab]);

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

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    setError(null);
    setBusyId('add-admin');
    try {
      const next = await addAdminEntry(newValue.trim(), newLabel.trim());
      setAdmins(next);
      setNewValue('');
      setNewLabel('');
      hapticLight();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить админа');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveAdmin = async (val: string) => {
    setError(null);
    setBusyId(val);
    try {
      const next = await removeAdminEntry(val);
      setAdmins(next);
      hapticLight();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить админа');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (ev: CalendarEvent) => {
    setError(null);
    setBusyId(ev.id);
    try {
      await onRestoreEvent(ev);
      hapticLight();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось восстановить');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <button className="sheet-close-btn" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>

        <h2 className="sheet-title" style={{ fontSize: 23, marginBottom: 12 }}>
          Управление календарём
        </h2>

        <div className="admin-tabs">
          <button
            className={`admin-tab ${tab === 'hidden' ? 'active' : ''}`}
            onClick={() => {
              hapticSelection();
              setTab('hidden');
            }}
          >
            <Eye size={14} />
            Скрытые ({hiddenEvents.length})
          </button>
          <button
            className={`admin-tab ${tab === 'admins' ? 'active' : ''}`}
            onClick={() => {
              hapticSelection();
              setTab('admins');
            }}
          >
            <Shield size={14} />
            Админы ({admins.length})
          </button>
        </div>

        {error && <div className="admin-error-box">{error}</div>}

        {tab === 'hidden' ? (
          hiddenEvents.length === 0 ? (
            <div className="admin-hint-box">
              Скрытых событий пока нет. Любой пост, скрытый через админку, попадает сюда — парсер его больше не вернёт, но вы всегда можете восстановить его в 1 клик.
            </div>
          ) : (
            <div className="admin-list">
              {hiddenEvents.map((ev) => (
                <div key={ev.id} className="admin-list-item">
                  <div className="admin-list-main">
                    <div className="admin-list-sub">{formatHumanDate(ev.date, true)}</div>
                    <div className="admin-list-title">{ev.title}</div>
                  </div>
                  <div className="admin-list-actions">
                    <button
                      className="admin-icon-btn"
                      onClick={() => {
                        onClose();
                        onEditEvent(ev);
                      }}
                      title="Редактировать"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="admin-restore-btn"
                      disabled={busyId === ev.id}
                      onClick={() => handleRestore(ev)}
                    >
                      {busyId === ev.id ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <RotateCcw size={13} />
                      )}
                      Вернуть
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div>
            <form className="admin-form" onSubmit={handleAddAdmin} style={{ marginBottom: 14 }}>
              <div className="admin-row-2">
                <label className="admin-field">
                  <span>@username или Telegram ID</span>
                  <input
                    type="text"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    placeholder="@senscafe или 123456789"
                    required
                  />
                </label>
                <label className="admin-field">
                  <span>Имя (для заметки)</span>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Даша"
                  />
                </label>
              </div>
              <button type="submit" className="btn-primary" disabled={busyId === 'add-admin'}>
                {busyId === 'add-admin' ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
                Добавить администратора
              </button>
            </form>

            {loadingAdmins ? (
              <div className="admin-hint-box">Загружаем список админов…</div>
            ) : admins.length === 0 ? (
              <div className="admin-hint-box">
                Команда администраторов пока пуста — добавьте `@username` или Telegram ID участников, которым нужен доступ к редактированию расписания.
              </div>
            ) : (
              <div className="admin-list">
                {admins.map((a) => (
                  <div key={a.value} className="admin-list-item">
                    <div className="admin-list-main">
                      <div className="admin-list-title">{a.value}</div>
                      {a.label && <div className="admin-list-sub">{a.label}</div>}
                    </div>
                    {a.fromEnv ? (
                      <span className="sheet-tag">Владелец</span>
                    ) : (
                      <button
                        className="admin-icon-btn danger"
                        disabled={busyId === a.value}
                        onClick={() => handleRemoveAdmin(a.value)}
                        aria-label="Удалить админа"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
