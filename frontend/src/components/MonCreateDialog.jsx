import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';

export function StockInput({ label = 'Số lượng tồn (phần)', value, size }) {
  return <label className="kv-field">{label}{size && ' · ' + size}
    <input name="soLuongTon" type="number" min="0" max="2147483647" step="1" defaultValue={value ?? ''} placeholder="Tự tính" />
  </label>;
}

export default function MonCreateDialog({ types, statuses, categories, busy, error, onCancel, onSave }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [type, setType] = useState(Object.keys(types)[0]);

  useEffect(() => {
    const opener = document.activeElement;
    dialog.current.showModal();
    return () => opener?.focus();
  }, []);

  return (
    <dialog className="kv-dialog" ref={dialog} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        onSave(Object.fromEntries(new FormData(event.currentTarget)));
      }}>
        <header className="kv-dialog-head">
          <h2 id={titleId}>Món mới</h2>
          <button type="button" className="kv-btn kv-icon-button" aria-label="Đóng" onClick={onCancel} disabled={busy}><Icon name="close" /></button>
        </header>
        <fieldset className="kv-fields" disabled={busy}>
          <label className="kv-field">Mã món<input name="maMon" autoFocus required maxLength={30} /></label>
          <label className="kv-field">Tên món<input name="tenMon" required maxLength={200} /></label>
          <div className="mon-dialog-columns">
            <label className="kv-field">Loại món
              <select name="loaiMon" value={type} onChange={event => setType(event.target.value)}>{Object.entries(types).map(([code, text]) => <option key={code} value={code}>{text}</option>)}</select>
            </label>
            <label className="kv-field">Nhóm món
              <select name="maDanhMuc" required defaultValue="">
                <option value="" disabled>Chọn danh mục</option>
                {categories.map(row => <option key={row.maDanhMuc} value={row.maDanhMuc}>{row.tenDanhMuc}</option>)}
              </select>
            </label>
          </div>
          <StockInput label="Tồn ban đầu (phần)" size={type === 'Topping' ? 'TC' : 'S'} />
          <label className="kv-field">Trạng thái món
            <select name="trangThaiKinhDoanh" defaultValue="NgungBan">
              {Object.entries(statuses).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
            </select>
          </label>
        </fieldset>
        <p className="kv-muted">SQL Server tự tạo size TC cho topping và size S cho đồ ăn, đồ uống. Để trống số tồn để dùng ước tính từ nguyên liệu.</p>
        {!categories.length && <p className="kv-alert kv-error">Cần có danh mục để thêm món.</p>}
        {error && <p className="kv-alert kv-error" role="alert">{error.message}{error.code != null && ` (Mã lỗi ${error.code})`}</p>}
        <footer className="kv-dialog-footer">
          <button type="button" className="kv-btn" onClick={onCancel} disabled={busy}>Bỏ qua</button>
          <button type="submit" className="kv-btn kv-primary" disabled={busy || !categories.length}>{busy ? 'Đang lưu…' : 'Lưu món'}</button>
        </footer>
      </form>
    </dialog>
  );
}
