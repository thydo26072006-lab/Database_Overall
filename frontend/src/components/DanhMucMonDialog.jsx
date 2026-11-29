import { Icon } from './Icons.jsx';
import { useEffect, useId, useRef } from 'react';

export default function DanhMucMonDialog({ mode, row, categories, busy, error, onCancel, onSave }) {
  const dialog = useRef(null);
  const initialField = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const isDelete = mode === 'delete';
  const isEdit = mode === 'edit';
  const title = { create: 'Thêm danh mục', edit: 'Sửa danh mục', delete: 'Xoá danh mục' }[mode];
  const submitLabel = isDelete ? 'Xoá' : 'Lưu';

  useEffect(() => {
    const opener = document.activeElement;
    dialog.current.showModal();
    initialField.current?.focus();
    return () => opener?.focus();
  }, []);

  function submit(event) {
    event.preventDefault();
    if (isDelete) {
      onSave();
      return;
    }

    const form = new FormData(event.currentTarget);
    onSave({
      ...(isEdit ? {} : { maDanhMuc: form.get('maDanhMuc') }),
      tenDanhMuc: form.get('tenDanhMuc'),
      maDanhMucCha: form.get('maDanhMucCha') || null,
    });
  }

  return (
    <dialog
      className="kv-dialog dm-dialog"
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={isDelete ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <form onSubmit={submit}>
        <header className="kv-dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="kv-btn kv-icon-button"
            aria-label="Đóng"
            onClick={onCancel}
            disabled={busy}
          >
            <Icon name="close" />
          </button>
        </header>

        {isDelete ? (
          <p id={descriptionId} className="dm-confirm">
            Xoá danh mục <strong>{row.tenDanhMuc}</strong> ({row.maDanhMuc})?
          </p>
        ) : (
          <fieldset disabled={busy} className="kv-fields">
            <label className="kv-field">
              Mã danh mục
              <input
                name="maDanhMuc"
                autoComplete="off"
                defaultValue={row?.maDanhMuc ?? ''}
                readOnly={isEdit}
                ref={isEdit ? undefined : initialField}
                required
              />
            </label>
            <label className="kv-field">
              Tên danh mục
              <input
                name="tenDanhMuc"
                autoComplete="off"
                defaultValue={row?.tenDanhMuc ?? ''}
                ref={isEdit ? initialField : undefined}
                required
              />
            </label>
            <label className="kv-field">
              Danh mục cha
              <select name="maDanhMucCha" defaultValue={row?.maDanhMucCha ?? ''}>
                <option value="">Không có danh mục cha</option>
                {categories.map((category) => (
                  <option key={category.maDanhMuc} value={category.maDanhMuc}>
                    {category.tenDanhMuc} ({category.maDanhMuc})
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        )}

        {error && (
          <p className="kv-alert kv-error" role="alert">
            {error.message}
            {error.code != null && <span className="dm-error-code">Mã lỗi {error.code}</span>}
          </p>
        )}

        <footer className="kv-dialog-footer">
          <button type="button" className="kv-btn" onClick={onCancel} disabled={busy}>
            Bỏ qua
          </button>
          <button
            type="submit"
            className={isDelete ? 'kv-btn kv-danger-solid' : 'kv-btn kv-primary'}
            disabled={busy}
          >
            {busy ? 'Đang xử lý…' : submitLabel}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
