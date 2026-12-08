import { useCallback, useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import RecipePanel from '../components/RecipePanel.jsx';
import { apiRequest } from '../services/api.js';

const TYPE_LABELS = { DoUong: 'Đồ uống', DoAn: 'Đồ ăn', Topping: 'Topping' };
const STATUS_LABELS = { DangBan: 'Đang bán', NgungBan: 'Ngừng bán' };
const ALL_SIZES = ['S', 'M', 'L', 'TC'];
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

function usesSingleSize(item) {
  return item.loaiMon === 'Topping' ||
    (item.loaiMon === 'DoAn' && item.maMon.trim().toUpperCase() === 'BANH_QUY');
}

function formatPriceRange(sizes) {
  if (!sizes.length) return '—';
  const prices = sizes.map((s) => s.giaBan);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? vnd.format(min) : `${vnd.format(min)} – ${vnd.format(max)}`;
}

export default function MonVaSizePage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [panelError, setPanelError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);
  const [busy, setBusy] = useState(false);

  // Modal tạo / sửa món
  const [itemModal, setItemModal] = useState(null); // { mode: 'create' | 'edit' | 'delete', item? }
  const [itemForm, setItemForm] = useState({
    maMon: '',
    tenMon: '',
    loaiMon: 'DoUong',
    maDanhMuc: '',
    trangThaiKinhDoanh: 'NgungBan',
  });
  const [modalError, setModalError] = useState('');

  // Form thêm / sửa size
  const [newSize, setNewSize] = useState({ maSize: 'M', giaBan: '30000', trangThaiSize: 'DangBan' });
  const [editSizeModal, setEditSizeModal] = useState(null); // { maSize, giaBan, trangThaiSize }
  const [sizeModalError, setSizeModalError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/mon-va-size');
      const nextItems = res.data?.items ?? [];
      const nextCats = res.data?.categories ?? [];
      setItems(nextItems);
      setCategories(nextCats);
      setSelectedCode((prev) => {
        if (prev && nextItems.some((m) => m.maMon === prev)) return prev;
        return nextItems[0]?.maMon ?? null;
      });
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = items.find((m) => m.maMon === selectedCode) ?? null;

  useEffect(() => {
    if (!selected) return;
    const preferred = usesSingleSize(selected) ? 'TC' : ALL_SIZES.find((s) => s !== 'TC' && !selected.sizes.some((x) => x.maSize === s)) || 'M';
    setNewSize((prev) => ({ ...prev, maSize: preferred }));
  }, [selected?.maMon, selected?.loaiMon, selected?.sizes.length]);

  function openCreateItem() {
    setItemForm({
      maMon: '',
      tenMon: '',
      loaiMon: 'DoUong',
      maDanhMuc: categories[0]?.maDanhMuc ?? '',
      trangThaiKinhDoanh: 'NgungBan',
    });
    setModalError('');
    setItemModal({ mode: 'create' });
  }

  function openEditItem(item) {
    setItemForm({
      maMon: item.maMon,
      tenMon: item.tenMon,
      loaiMon: item.loaiMon,
      maDanhMuc: item.maDanhMuc,
      trangThaiKinhDoanh: item.trangThaiKinhDoanh,
    });
    setModalError('');
    setItemModal({ mode: 'edit', item });
  }

  async function submitItemModal(event) {
    event.preventDefault();
    if (busy || !itemModal) return;
    setBusy(true);
    setModalError('');
    setNotice('');
    setPanelError('');

    try {
      if (itemModal.mode === 'create') {
        const res = await apiRequest('/mon-va-size/mon', {
          method: 'POST',
          body: itemForm,
        });
        const defaultSize = usesSingleSize(itemForm) ? 'TC' : 'S';
        setNotice(`Đã thêm món ${res.data.maMon}. Trigger trg_N2_Mon_TaoSizeMacDinh đã tự tạo size ${defaultSize} (giá 0 ₫, Ngừng bán).`);
        setSelectedCode(res.data.maMon);
      } else if (itemModal.mode === 'edit') {
        await apiRequest(`/mon-va-size/mon/${encodeURIComponent(itemModal.item.maMon)}`, {
          method: 'PUT',
          body: {
            tenMon: itemForm.tenMon,
            loaiMon: itemForm.loaiMon,
            maDanhMuc: itemForm.maDanhMuc,
          },
        });
        setNotice(`Đã cập nhật thông tin món ${itemModal.item.maMon}.`);
      } else {
        await apiRequest(`/mon-va-size/mon/${encodeURIComponent(itemModal.item.maMon)}`, {
          method: 'DELETE',
        });
        setNotice(`Đã xóa món ${itemModal.item.maMon}.`);
      }
      setItemModal(null);
      await load();
    } catch (err) {
      setModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleItemStatus(item) {
    if (busy) return;
    const nextStatus = item.trangThaiKinhDoanh === 'DangBan' ? 'NgungBan' : 'DangBan';
    setBusy(true);
    setNotice('');
    setPanelError('');
    try {
      await apiRequest(`/mon-va-size/mon/${encodeURIComponent(item.maMon)}/trang-thai`, {
        method: 'PATCH',
        body: { trangThaiKinhDoanh: nextStatus },
      });
      setNotice(`Đã chuyển món ${item.maMon} sang trạng thái ${STATUS_LABELS[nextStatus]}.`);
      await load();
    } catch (err) {
      setPanelError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function addSize(event) {
    event.preventDefault();
    if (busy || !selected) return;
    setBusy(true);
    setNotice('');
    setPanelError('');
    try {
      await apiRequest(`/mon-va-size/mon/${encodeURIComponent(selected.maMon)}/size`, {
        method: 'POST',
        body: {
          maSize: newSize.maSize,
          giaBan: Number(newSize.giaBan),
          trangThaiSize: newSize.trangThaiSize,
        },
      });
      setNotice(`Đã thêm size ${newSize.maSize} cho món ${selected.maMon}.`);
      await load();
    } catch (err) {
      setPanelError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEditSize(event) {
    event.preventDefault();
    if (busy || !selected || !editSizeModal) return;
    setBusy(true);
    setSizeModalError('');
    setNotice('');
    try {
      await apiRequest(
        `/mon-va-size/mon/${encodeURIComponent(selected.maMon)}/size/${encodeURIComponent(editSizeModal.maSize)}`,
        {
          method: 'PUT',
          body: {
            giaBan: Number(editSizeModal.giaBan),
            trangThaiSize: editSizeModal.trangThaiSize,
          },
        },
      );
      setNotice(`Đã cập nhật size ${editSizeModal.maSize} của món ${selected.maMon}.`);
      setEditSizeModal(null);
      await load();
    } catch (err) {
      setSizeModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteSize(maSize) {
    if (busy || !selected) return;
    if (!window.confirm(`Xóa size ${maSize} khỏi món ${selected.tenMon}?`)) return;
    setBusy(true);
    setNotice('');
    setPanelError('');
    try {
      await apiRequest(
        `/mon-va-size/mon/${encodeURIComponent(selected.maMon)}/size/${encodeURIComponent(maSize)}`,
        { method: 'DELETE' },
      );
      setNotice(`Đã xóa size ${maSize} khỏi món ${selected.maMon}.`);
      await load();
    } catch (err) {
      setPanelError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  const keyword = search.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (typeFilter && item.loaiMon !== typeFilter) return false;
    if (statusFilter && item.trangThaiKinhDoanh !== statusFilter) return false;
    if (!keyword) return true;
    return `${item.maMon} ${item.tenMon} ${item.tenDanhMuc}`.toLowerCase().includes(keyword);
  });

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Món và size</h1>
          <p>Yêu cầu 2: Quản lý món và cấu hình size, kích hoạt trực tiếp Nhóm Trigger 2 trên SQL Server.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" disabled={categories.length === 0} onClick={openCreateItem}>
            + Thêm món
          </button>
          <button type="button" className="btn" disabled={loading} onClick={load}>
            Tải lại
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {loadError && <div className="alert alert-error" role="alert">{loadError}</div>}

      <div className="two-col">
        {/* Cột trái: Danh sách món */}
        <div className="card">
          <div className="toolbar">
            <input
              type="search"
              className="input"
              placeholder="Tìm mã hoặc tên món…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 160 }}
            />
            <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Lọc loại món">
              <option value="">Tất cả loại</option>
              <option value="DoUong">Đồ uống</option>
              <option value="DoAn">Đồ ăn</option>
              <option value="Topping">Topping</option>
            </select>
            <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Lọc trạng thái">
              <option value="">Tất cả trạng thái</option>
              <option value="DangBan">Đang bán</option>
              <option value="NgungBan">Ngừng bán</option>
            </select>
          </div>

          {loading ? (
            <div className="empty-box">Đang tải danh sách món…</div>
          ) : filtered.length === 0 ? (
            <div className="empty-box">Không có món nào phù hợp.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Mã món</th>
                    <th>Tên món</th>
                    <th>Loại</th>
                    <th>Giá bán</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr
                      key={item.maMon}
                      className={item.maMon === selected?.maMon ? 'row-selected' : undefined}
                      onClick={() => {
                        setSelectedCode(item.maMon);
                        setPanelError('');
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <td><code>{item.maMon}</code></td>
                      <td>
                        <strong>{item.tenMon}</strong>
                        <div className="field-hint">{item.tenDanhMuc} · {item.sizes.length} size</div>
                      </td>
                      <td><span className="badge badge-neutral">{TYPE_LABELS[item.loaiMon]}</span></td>
                      <td>{formatPriceRange(item.sizes)}</td>
                      <td>
                        <span className={`badge ${item.trangThaiKinhDoanh === 'DangBan' ? 'badge-ok' : 'badge-warn'}`}>
                          {STATUS_LABELS[item.trangThaiKinhDoanh]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cột phải: Chi tiết & Cấu hình size */}
        <div className="card">
          {!selected ? (
            <div className="empty-box">Chọn một món ở bảng bên trái để xem và cấu hình size.</div>
          ) : (
            <>
              <div className="sub-heading">
                <div>
                  <h2>{selected.tenMon} <code>{selected.maMon}</code></h2>
                  <div className="field-hint">
                    {TYPE_LABELS[selected.loaiMon]} · Nhóm: {selected.tenDanhMuc}
                  </div>
                </div>
                <span className={`badge ${selected.trangThaiKinhDoanh === 'DangBan' ? 'badge-ok' : 'badge-warn'}`}>
                  {STATUS_LABELS[selected.trangThaiKinhDoanh]}
                </span>
              </div>

              <div className="toolbar" style={{ marginBottom: 14 }}>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => openEditItem(selected)}>
                  Sửa thông tin
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${selected.trangThaiKinhDoanh === 'DangBan' ? '' : 'btn-primary'}`}
                  disabled={busy}
                  onClick={() => toggleItemStatus(selected)}
                >
                  {selected.trangThaiKinhDoanh === 'DangBan' ? 'Ngừng bán món' : 'Bật bán món'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={busy}
                  onClick={() => {
                    setModalError('');
                    setItemModal({ mode: 'delete', item: selected });
                  }}
                >
                  Xóa món
                </button>
              </div>

              {panelError && <div className="alert alert-error" role="alert">{panelError}</div>}

              <h3 style={{ margin: '0 0 8px', fontSize: '0.96rem' }}>Bảng quy cách / Size</h3>
              {selected.sizes.length === 0 ? (
                <div className="empty-box">Món chưa có size nào.</div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Size</th>
                        <th>Giá bán</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.sizes.map((s) => (
                        <tr key={s.maSize}>
                          <td><strong>{s.maSize}</strong></td>
                          <td>{vnd.format(s.giaBan)}</td>
                          <td>
                            <span className={`badge ${s.trangThaiSize === 'DangBan' ? 'badge-ok' : 'badge-warn'}`}>
                              {STATUS_LABELS[s.trangThaiSize]}
                            </span>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={busy}
                                onClick={() => {
                                  setSizeModalError('');
                                  setEditSizeModal({
                                    maSize: s.maSize,
                                    giaBan: String(s.giaBan),
                                    trangThaiSize: s.trangThaiSize,
                                  });
                                }}
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                disabled={busy}
                                onClick={() => deleteSize(s.maSize)}
                              >
                                Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <form onSubmit={addSize} className="inline-form">
                <label className="field" style={{ maxWidth: 110 }}>
                  Thêm size
                  <select
                    className="select"
                    value={newSize.maSize}
                    disabled={busy}
                    onChange={(e) => setNewSize((s) => ({ ...s, maSize: e.target.value }))}
                  >
                    {ALL_SIZES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  Giá bán (VND)
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    className="input"
                    value={newSize.giaBan}
                    disabled={busy}
                    onChange={(e) => setNewSize((s) => ({ ...s, giaBan: e.target.value }))}
                  />
                </label>

                <label className="field">
                  Trạng thái
                  <select
                    className="select"
                    value={newSize.trangThaiSize}
                    disabled={busy}
                    onChange={(e) => setNewSize((s) => ({ ...s, trangThaiSize: e.target.value }))}
                  >
                    <option value="DangBan">Đang bán</option>
                    <option value="NgungBan">Ngừng bán</option>
                  </select>
                </label>

                <button type="submit" className="btn btn-primary" disabled={busy}>
                  + Thêm size
                </button>
              </form>

              <p className="sql-footnote">
                Gợi ý: {usesSingleSize(selected) ? 'Topping/bánh quy chỉ dùng TC' : 'Món khác dùng S, M, L'} (chọn sai loại sẽ kích hoạt Trigger <code>51213</code>). Trigger đang dùng: <code>trg_N2_Mon_TaoSizeMacDinh</code> · <code>trg_N2_Size_DungLoai</code>.
              </p>
              <RecipePanel key={selected.maMon} item={selected} disabled={busy} />
            </>
          )}
        </div>
      </div>

      {/* Modal Thêm / Sửa / Xóa món */}
      {itemModal && (
        <Modal
          title={
            itemModal.mode === 'create'
              ? 'Thêm món mới'
              : itemModal.mode === 'edit'
                ? `Sửa món ${itemModal.item.maMon}`
                : `Xóa món ${itemModal.item.maMon}`
          }
          busy={busy}
          onClose={() => setItemModal(null)}
        >
          {modalError && <div className="alert alert-error" role="alert">{modalError}</div>}

          <form onSubmit={submitItemModal} className="form-grid">
            {itemModal.mode === 'delete' ? (
              <p style={{ margin: 0 }}>
                Xác nhận xóa món <strong>{itemModal.item.tenMon}</strong> (<code>{itemModal.item.maMon}</code>) cùng các size nháp của món này?
              </p>
            ) : (
              <>
                <label className="field">
                  Mã món
                  <input
                    className="input"
                    required
                    maxLength={30}
                    disabled={busy || itemModal.mode === 'edit'}
                    placeholder="VD: TRA_DAO"
                    value={itemForm.maMon}
                    onChange={(e) => setItemForm((f) => ({ ...f, maMon: e.target.value }))}
                  />
                </label>

                <label className="field">
                  Tên món
                  <input
                    className="input"
                    required
                    maxLength={200}
                    disabled={busy}
                    placeholder="VD: Trà đào cam sả"
                    value={itemForm.tenMon}
                    onChange={(e) => setItemForm((f) => ({ ...f, tenMon: e.target.value }))}
                  />
                </label>

                <div className="form-row-2">
                  <label className="field">
                    Loại món
                    <select
                      className="select"
                      disabled={busy}
                      value={itemForm.loaiMon}
                      onChange={(e) => setItemForm((f) => ({ ...f, loaiMon: e.target.value }))}
                    >
                      <option value="DoUong">Đồ uống</option>
                      <option value="DoAn">Đồ ăn</option>
                      <option value="Topping">Topping</option>
                    </select>
                  </label>

                  <label className="field">
                    Danh mục món
                    <select
                      className="select"
                      required
                      disabled={busy}
                      value={itemForm.maDanhMuc}
                      onChange={(e) => setItemForm((f) => ({ ...f, maDanhMuc: e.target.value }))}
                    >
                      {categories.map((c) => (
                        <option key={c.maDanhMuc} value={c.maDanhMuc}>
                          {c.tenDanhMuc} ({c.maDanhMuc})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {itemModal.mode === 'create' && (
                  <label className="field">
                    Trạng thái ban đầu
                    <select
                      className="select"
                      disabled={busy}
                      value={itemForm.trangThaiKinhDoanh}
                      onChange={(e) => setItemForm((f) => ({ ...f, trangThaiKinhDoanh: e.target.value }))}
                    >
                      <option value="NgungBan">Ngừng bán (Hợp lệ — Trigger tự tạo size mặc định)</option>
                      <option value="DangBan">Đang bán (Dùng để thử Trigger chặn mã 51210)</option>
                    </select>
                  </label>
                )}
              </>
            )}

            <div className="modal-footer">
              <button type="button" className="btn" disabled={busy} onClick={() => setItemModal(null)}>Hủy</button>
              <button
                type="submit"
                className={`btn ${itemModal.mode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                disabled={busy}
              >
                {busy
                  ? 'Đang xử lý…'
                  : itemModal.mode === 'create'
                    ? 'Thêm món'
                    : itemModal.mode === 'edit'
                      ? 'Lưu thay đổi'
                      : 'Xác nhận xóa'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal Sửa size */}
      {editSizeModal && (
        <Modal
          title={`Sửa size ${editSizeModal.maSize} · ${selected?.tenMon}`}
          busy={busy}
          onClose={() => setEditSizeModal(null)}
        >
          {sizeModalError && <div className="alert alert-error" role="alert">{sizeModalError}</div>}
          <form onSubmit={saveEditSize} className="form-grid">
            <label className="field">
              Giá bán (VND)
              <input
                type="number"
                min="0"
                step="1000"
                required
                className="input"
                disabled={busy}
                value={editSizeModal.giaBan}
                onChange={(e) => setEditSizeModal((s) => ({ ...s, giaBan: e.target.value }))}
              />
            </label>
            <label className="field">
              Trạng thái size
              <select
                className="select"
                disabled={busy}
                value={editSizeModal.trangThaiSize}
                onChange={(e) => setEditSizeModal((s) => ({ ...s, trangThaiSize: e.target.value }))}
              >
                <option value="DangBan">Đang bán</option>
                <option value="NgungBan">Ngừng bán</option>
              </select>
            </label>
            <div className="modal-footer">
              <button type="button" className="btn" disabled={busy} onClick={() => setEditSizeModal(null)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Đang lưu…' : 'Lưu size'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
