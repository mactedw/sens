import { useEffect, useState } from 'react';
import { Eye, Loader2, Pencil, RotateCcw, Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { AdminEntry, AdminRole, CalendarEvent } from '../types';
import { fetchAdminsList, removeAdminEntry, saveAdminEntry } from '../utils/api';
import { formatHumanDate } from '../utils/dates';
import { getTelegramWebApp, hapticLight, hapticSelection } from '../utils/telegram';

interface AdminTeamSheetProps {
  open: boolean;
  initialTab: 'hidden' | 'admins';
  canManageTeam: boolean;
  hiddenEvents: CalendarEvent[];
  onClose: () => void;
  onRestoreEvent: (ev: CalendarEvent) => Promise<void>;
  onEditEvent: (ev: CalendarEvent) => void;
}

export function AdminTeamSheet({
  open,
  initialTab,
  canManageTeam,
  hiddenEvents,
  onClose,
  onRestoreEvent,
  onEditEvent,
}: AdminTeamSheetProps) {
  const [tab, setTab] = useState<'hidden' | 'admins'>(canManageTeam ? initialTab : 'hidden');
  const [admins, setAdmins] = useState<AdminEntry[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newValue, setNewValue] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('moderator');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(canManageTeam ? initialTab : 'hidden');
    setError(null);
    if (!canManageTeam) return;
    setLoadingAdmins(true);
    fetchAdminsList()
      .then((list) => setAdmins(list))
      .catch((err) => setError(err instanceof Error ? err.message : 'Ошибка загрузки'))
      .finally(() => setLoadingAdmins(false));
  }, [open, initialTab, canManageTeam]);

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
      const next = await saveAdminEntry(newValue.trim(), newRole, newLabel.trim());
      setAdmins(next);
      setNewValue('');
      setNewLabel('');
      setNewRole('moderator');
      hapticLight();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить участника');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRole = async (entry: AdminEntry) => {
    const nextRole: AdminRole = entry.role === 'moderator' ? 'admin' : 'moderator';
    setError(null);
    setBusyId(`role-${entry.value}`);
    try {
      const next = await saveAdminEntry(entry.value, nextRole, entry.label);
      setAdmins(next);
      hapticSelection();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить роль');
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
      setError(err instanceof Error ? err.message : 'Не удалось удалить участника');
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
          {canManageTeam ? 'Управление календарём' : 'Скрытые события'}
        </h2>

        {canManageTeam && (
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
              Команда ({admins.length})
            </button>
          </div>
        )}

        {error && <div className="admin-error-box" style={{ marginBottom: 10 }}>{error}</div>}

        {tab === 'hidden' || !canManageTeam ? (
          hiddenEvents.length === 0 ? (
            <div className="admin-hint-box">
              Скрытых событий пока нет. Любой пост, скрытый через панель, попадает сюда — парсер его больше не вернёт, но вы всегда можете восстановить его в 1 клик.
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
                  <span>Имя (заметка)</span>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Даша"
                  />
                </label>
              </div>

              <div className="admin-field">
                <span>Уровень доступа</span>
                <div className="admin-pill-group">
                  <button
                    type="button"
                    className={`admin-choice-pill ${newRole === 'moderator' ? 'active' : ''}`}
                    onClick={() => {
                      hapticSelection();
                      setNewRole('moderator');
                    }}
                  >
                    Модератор · только события
                  </button>
                  <button
                    type="button"
                    className={`admin-choice-pill ${newRole === 'admin' ? 'active' : ''}`}
                    onClick={() => {
                      hapticSelection();
                      setNewRole('admin');
                    }}
                  >
                    Админ · полный доступ
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary" disabled={busyId === 'add-admin'}>
                {busyId === 'add-admin' ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
                Добавить в команду
              </button>
            </form>

            {loadingAdmins ? (
              <div className="admin-hint-box">Загружаем список команды…</div>
            ) : admins.length === 0 ? (
              <div className="admin-hint-box">
                Команда пока пуста — добавьте `@username` или Telegram ID админов и модераторов SensCafe.
              </div>
            ) : (
              <div className="admin-list">
                {admins.map((a) => {
                  const role = a.role === 'moderator' ? 'moderator' : 'admin';
                  return (
                    <div key={a.value} className="admin-list-item">
                      <div className="admin-list-main">
                        <div className="admin-list-title">{a.value}</div>
                        {a.label && <div className="admin-list-sub">{a.label}</div>}
                      </div>
                      <div className="admin-list-actions">
                        <button
                          type="button"
                          className={`role-switch-pill ${role}`}
                          disabled={busyId === `role-${a.value}`}
                          onClick={() => handleToggleRole(a)}
                          title="Нажмите, чтобы переключить роль"
                        >
                          {role === 'admin' ? 'Админ' : 'Модератор'}
                        </button>
                        <button
                          className="admin-icon-btn danger"
                          disabled={busyId === a.value}
                          onClick={() => handleRemoveAdmin(a.value)}
                          aria-label="Удалить участника"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
