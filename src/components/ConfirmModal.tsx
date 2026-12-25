import { useEffect, useRef } from 'react';

type Props = {
  title: string;
  text?: string;
  confirmText?: string;
  cancelText?: string | null;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmModal({
  title,
  text = '',
  confirmText = 'ОК',
  cancelText = 'Отмена',
  danger = false,
  onConfirm,
  onCancel,
}: Props) {
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onConfirmRef = useRef(onConfirm);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
    onCancelRef.current = onCancel;
  }, [onConfirm, onCancel]);

  useEffect(() => {
    const lastFocused = document.activeElement as HTMLElement | null;
    const focusTarget = cancelText !== null && danger ? cancelRef.current : okRef.current;
    focusTarget?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancelRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const buttons = [cancelRef.current, okRef.current].filter(
          (button): button is HTMLButtonElement => button !== null && !button.hidden
        );
        if (buttons.length < 2) return;

        const first = buttons[0];
        const last = buttons[buttons.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      lastFocused?.focus?.();
    };
    // Фокус и обработчики клавиш настраиваются один раз при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="modal-overlay"
      onClick={event => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmTitle"
        aria-describedby="confirmText"
      >
        <h2 className="modal-title" id="confirmTitle">{title}</h2>
        <p className="modal-text" id="confirmText">{text}</p>
        <div className="modal-actions">
          {cancelText !== null && (
            <button
              ref={cancelRef}
              type="button"
              className="modal-btn modal-btn-secondary"
              onClick={onCancel}
            >
              {cancelText}
            </button>
          )}
          <button
            ref={okRef}
            type="button"
            className={`modal-btn ${danger ? 'modal-btn-danger' : 'modal-btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
