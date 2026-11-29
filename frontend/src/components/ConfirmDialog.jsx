import { useEffect, useId, useRef } from 'react';
import { Icon } from './Icons.jsx';

export default function ConfirmDialog({ title, confirmLabel = 'Xóa', children, busy, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current.showModal();
    return () => opener?.focus();
  }, []);
  return (
    <dialog ref={dialog} className="kv-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
      <form onSubmit={event => { event.preventDefault(); if (!busy) onConfirm(); }}>
        <header className="kv-dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="kv-btn kv-icon-button" aria-label="Đóng" disabled={busy} onClick={onCancel}><Icon name="close" /></button>
        </header>
        <p id={descriptionId}>{children}</p>
        {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
        <footer className="kv-dialog-footer">
          <button type="button" className="kv-btn" autoFocus disabled={busy} onClick={onCancel}>Bỏ qua</button>
          <button type="submit" className="kv-btn kv-danger-solid" disabled={busy}>{confirmLabel}</button>
        </footer>
      </form>
    </dialog>
  );
}
