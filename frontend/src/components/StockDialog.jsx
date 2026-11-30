import { useEffect, useId, useRef } from 'react';
import { Icon } from './Icons.jsx';

export default function StockDialog({ title, children, busy, error, onClose, onSave, submitLabel = 'Lưu' }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const opener = document.activeElement;
    ref.current.showModal();
    return () => opener?.focus();
  }, []);
  return <dialog ref={ref} className="kv-dialog stock-dialog" aria-labelledby={id} onCancel={event => {
    event.preventDefault(); if (!busy) onClose();
  }}>
    <form onSubmit={event => { event.preventDefault(); if (!busy) onSave(event.currentTarget); }}>
      <header className="kv-dialog-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="kv-btn kv-icon-button" aria-label="Đóng" disabled={busy} onClick={onClose}><Icon name="close" /></button>
      </header>
      {children}
      {error && <p role="alert" className="kv-alert kv-error">{error}</p>}
      <footer className="kv-dialog-footer">
        <button type="button" className="kv-btn" disabled={busy} onClick={onClose}>Bỏ qua</button>
        <button type="submit" className="kv-btn kv-primary" disabled={busy}>{submitLabel}</button>
      </footer>
    </form>
  </dialog>;
}
