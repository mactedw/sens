import { useEffect } from 'react';
import { ExternalLink, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { getTelegramWebApp, openTelegramUrl } from '../utils/telegram';

interface RulesSheetProps {
  open: boolean;
  onClose: () => void;
}

export function RulesSheet({ open, onClose }: RulesSheetProps) {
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
            <ShieldCheck size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Памятка гостя 18+
          </span>
        </div>

        <h2 className="sheet-title">Как попасть в SensCafe</h2>
        <p className="sheet-summary">
          Закрытый секс-позитивный клуб и тайм-кафе в Санкт-Петербурге (район Театральной площади). Вход строго по предварительной записи.
        </p>

        <ul className="rules-list">
          <li className="rules-item">
            <span className="rules-bullet">01</span>
            <span>
              <strong>Активное согласие — база.</strong> Любой контакт и взаимодействие возможны только при явном согласии; границы можно остановить в любой момент.
            </span>
          </li>
          <li className="rules-item">
            <span className="rules-bullet">02</span>
            <span>
              <strong>Конфиденциальность адреса.</strong> Точный адрес выдаётся после записи — его запрещено публиковать в открытых источниках.
            </span>
          </li>
          <li className="rules-item">
            <span className="rules-bullet">03</span>
            <span>
              <strong>Формат тайм-кафе.</strong> В будни обычно действует тариф тайм-кафе (чай и снеки включены) + донейшен ведущему. На ночные вечеринки — отдельный билет и дресс-код.
            </span>
          </li>
          <li className="rules-item">
            <span className="rules-bullet">04</span>
            <span>
              <strong>Без лишнего.</strong> Запрещены наркотики, сильное опьянение, коммерческие услуги и нежелательные сообщения подписчикам канала.
            </span>
          </li>
        </ul>

        <div className="sheet-actions">
          <button
            className="btn-primary"
            onClick={() => openTelegramUrl('https://t.me/SensCafe')}
          >
            <MessageCircle size={17} />
            Написать администратору @SensCafe
          </button>
          <button
            className="btn-secondary"
            onClick={() => openTelegramUrl('https://t.me/sensualcafe/763')}
          >
            <ExternalLink size={16} />
            Читать полные правила клуба
          </button>
        </div>
      </div>
    </div>
  );
}
