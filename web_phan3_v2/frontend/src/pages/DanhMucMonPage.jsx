import { useCallback, useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { apiRequest } from '../services/api.js';

export default function DanhMucMonPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('all');

  const [dialog, setDialog] = useState(null); // { mode: 'create' | 'edit' | 'delete', row? }
  const [form, setForm] = useState({ maDanhMuc: '', tenDanhMuc: '', maDanhMucCha: '' });
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/danh-muc-mon');
      setRows(res.data ?? []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setForm({ maDanhMuc: '', tenDanhMuc: '', maDanhMucCha: '' });
    setModalError('');
    setDialog({ mode: 'create' });
  }

  function openEdit(row) {
    setForm({
      maDanhMuc: row.maDanhMuc,
      tenDanhMuc: row.tenDanhMuc,
      maDanhMucCha: row.maDanhMucCha ?? '',
    });
    setModalError('');
    setDialog({ mode: 'edit', row });
  }

  function openDelete(row) {
    setModalError('');
    setDialog({ mode: 'delete', row });
  }

  async function submitDialog(event) {
    event.preventDefault();
    if (busy || !dialog) return;
    setBusy(true);
    setModalError('');
    setNotice('');

    try {
      if (dialog.mode === 'create') {
        const res = await apiRequest('/danh-muc-mon', {
          method: 'POST',
          body: {
            maDanhMuc: form.maDanhMuc,
            tenDanhMuc: form.tenDanhMuc,
            maDanhMucCha: form.maDanhMucCha || null,
          },
        });
        setNotice(`Đã thêm danh mục ${res.data.maDanhMuc} bằng usp_N1_ThemDanhMuc.`);
      } else if (dialog.mode === 'edit') {
        await apiRequest(`/danh-muc-mon/${encodeURIComponent(dialog.row.maDanhMuc)}`, {
          method: 'PUT',
          body: {
            tenDanhMuc: form.tenDanhMuc,
            maDanhMucCha: form.maDanhMucCha || null,
          },
        });
        setNotice(`Đã cập nhật danh mục ${dialog.row.maDanhMuc} bằng usp_N2_CapNhatDanhMuc.`);
      } else {
        await apiRequest(`/danh-muc-mon/${encodeURIComponent(dialog.row.maDanhMuc)}`, {
          method: 'DELETE',
        });
        setNotice(`Đã xóa danh mục ${dialog.row.maDanhMuc} bằng usp_N3_XoaDanhMuc.`);
      }
      setDialog(null);
      await load();
    } catch (err) {
      setModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  const nameByCode = new Map(rows.map((r) => [r.maDanhMuc, r.tenDanhMuc]));
  const keyword = search.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (level === 'root' && row.maDanhMucCha) return false;
    if (level === 'child' && !row.maDanhMucCha) return false;
    if (!keyword) return true;
    return `${row.maDanhMuc} ${row.tenDanhMuc}`.toLowerCase().includes(keyword);
  });

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Danh mục món</h1>
          <p>Yêu cầu 1: Hiển thị, thêm, sửa, xóa qua bộ thủ tục Phần 2.1 và Trigger chặn chu trình cha–con.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Thêm danh mục
          </button>
          <button type="button" className="btn" disabled={loading} onClick={load}>
            Tải lại
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {loadError && <div className="alert alert-error" role="alert">{loadError}</div>}

      <div className="card">
        <div className="toolbar">
          <input
            type="search"
            className="input"
            placeholder="Tìm theo mã hoặc tên danh mục…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 240 }}
          />
          <select className="select" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Lọc cấp danh mục">
            <option value="all">Tất cả cấp ({rows.length})</option>
            <option value="root">Chỉ danh mục gốc</option>
            <option value="child">Chỉ danh mục con</option>
          </select>
        </div>

        {loading ? (
          <div className="empty-box">Đang tải danh mục món…</div>
        ) : filtered.length === 0 ? (
          <div className="empty-box">Không có danh mục nào phù hợp.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Mã danh mục</th>
                  <th>Tên danh mục</th>
                  <th>Cấp</th>
                  <th>Danh mục cha</th>
                  <th title="Gồm danh mục này và các cấp con">Món–size đang bán</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.maDanhMuc}>
                    <td><code>{row.maDanhMuc}</code></td>
                    <td><strong>{row.tenDanhMuc}</strong></td>
                    <td>
                      <span className={`badge ${row.maDanhMucCha ? 'badge-neutral' : 'badge-ok'}`}>
                        {row.maDanhMucCha ? 'Danh mục con' : 'Danh mục gốc'}
                      </span>
                    </td>
                    <td>
                      {row.maDanhMucCha
                        ? `${nameByCode.get(row.maDanhMucCha) ?? row.maDanhMucCha} (${row.maDanhMucCha})`
                        : '—'}
                    </td>
                    <td>{row.soLuaChon ?? '—'}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-sm" onClick={() => openEdit(row)}>Sửa</button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => openDelete(row)}>Xóa</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="sql-footnote">
          Cột món–size đếm các lựa chọn đang bán trong danh mục và các cấp con.
        </p>
      </div>

      {dialog && (
        <Modal
          title={
            dialog.mode === 'create'
              ? 'Thêm danh mục món'
              : dialog.mode === 'edit'
                ? `Sửa danh mục ${dialog.row.maDanhMuc}`
                : `Xác nhận xóa ${dialog.row.maDanhMuc}`
          }
          busy={busy}
          onClose={() => setDialog(null)}
        >
          {modalError && <div className="alert alert-error" role="alert">{modalError}</div>}

          <form onSubmit={submitDialog} className="form-grid">
            {dialog.mode === 'delete' ? (
              <p style={{ margin: 0 }}>
                Bạn có chắc muốn xóa danh mục <strong>{dialog.row.tenDanhMuc}</strong> (<code>{dialog.row.maDanhMuc}</code>)?
              </p>
            ) : (
              <>
                <label className="field">
                  Mã danh mục
                  <input
                    className="input"
                    value={form.maDanhMuc}
                    disabled={busy || dialog.mode === 'edit'}
                    placeholder="VD: DM_SINHTO"
                    maxLength={30}
                    onChange={(e) => setForm((f) => ({ ...f, maDanhMuc: e.target.value }))}
                  />
                </label>

                <label className="field">
                  Tên danh mục
                  <input
                    className="input"
                    value={form.tenDanhMuc}
                    disabled={busy}
                    placeholder="VD: Sinh tố"
                    maxLength={200}
                    onChange={(e) => setForm((f) => ({ ...f, tenDanhMuc: e.target.value }))}
                  />
                </label>

                <label className="field">
                  Danh mục cha (tùy chọn)
                  <select
                    className="select"
                    value={form.maDanhMucCha}
                    disabled={busy}
                    onChange={(e) => setForm((f) => ({ ...f, maDanhMucCha: e.target.value }))}
                  >
                    <option value="">— Không có (Danh mục gốc) —</option>
                    {rows.map((r) => (
                      <option key={r.maDanhMuc} value={r.maDanhMuc}>
                        {r.tenDanhMuc} ({r.maDanhMuc})
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">
                    Chọn chính nó hoặc danh mục con sẽ kích hoạt lỗi SQL 51006 / 51010.
                  </span>
                </label>
              </>
            )}

            <div className="modal-footer">
              <button type="button" className="btn" disabled={busy} onClick={() => setDialog(null)}>Hủy</button>
              <button
                type="submit"
                className={`btn ${dialog.mode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                disabled={busy}
              >
                {busy
                  ? 'Đang xử lý…'
                  : dialog.mode === 'create'
                    ? 'Thêm mới'
                    : dialog.mode === 'edit'
                      ? 'Lưu thay đổi'
                      : 'Xóa danh mục'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
