import { useCallback, useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { apiRequest } from '../services/api.js';

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const GENDER_LABELS = { Nam: 'Nam', Nu: 'Nữ', Khac: 'Khác' };

function formatDate(iso) {
  if (!iso) return '—';
  return iso.split('-').reverse().join('/');
}

function formatAddress(emp) {
  const parts = [emp.diaChiChiTiet, emp.diaChiPhuongXa, emp.diaChiQuanHuyen, emp.diaChiTinhThanh].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
}

function emptyForm() {
  return {
    maNV: '',
    hoTen: '',
    trangThaiLamViec: 'DangLam',
    ngaySinh: '',
    gioiTinh: '',
    ngayVaoLam: '2026-11-01',
    ngayNghiViec: '',
    soGiayToTuyThan: '',
    diaChiChiTiet: '',
    diaChiPhuongXa: '',
    diaChiQuanHuyen: '',
    diaChiTinhThanh: '',
    tenNganHang: '',
    soTaiKhoan: '',
    chuTaiKhoan: '',
    soGioLam: '0',
    luongCoSo: '0',
    heSoLuong: '1',
    duocLapPhieuKho: false,
    phucVu: true,
    soBanPhuTrachToiDa: '',
    thuNgan: false,
    duocHuyHoaDon: false,
    quanLy: false,
    duocDuyetKho: false,
    lienHe: [{ loai: 'SDT', giaTri: '' }],
  };
}

function employeeToForm(emp) {
  return {
    maNV: emp.maNV,
    hoTen: emp.hoTen,
    trangThaiLamViec: emp.trangThaiLamViec,
    ngaySinh: emp.ngaySinh ?? '',
    gioiTinh: emp.gioiTinh ?? '',
    ngayVaoLam: emp.ngayVaoLam ?? '',
    ngayNghiViec: emp.ngayNghiViec ?? '',
    soGiayToTuyThan: emp.soGiayToTuyThan ?? '',
    diaChiChiTiet: emp.diaChiChiTiet ?? '',
    diaChiPhuongXa: emp.diaChiPhuongXa ?? '',
    diaChiQuanHuyen: emp.diaChiQuanHuyen ?? '',
    diaChiTinhThanh: emp.diaChiTinhThanh ?? '',
    tenNganHang: emp.tenNganHang ?? '',
    soTaiKhoan: emp.soTaiKhoan ?? '',
    chuTaiKhoan: emp.chuTaiKhoan ?? '',
    soGioLam: String(emp.soGioLam ?? 0),
    luongCoSo: String(emp.luongCoSo ?? 0),
    heSoLuong: String(emp.heSoLuong ?? 1),
    duocLapPhieuKho: Boolean(emp.duocLapPhieuKho),
    phucVu: Boolean(emp.phucVu),
    soBanPhuTrachToiDa: emp.soBanPhuTrachToiDa == null ? '' : String(emp.soBanPhuTrachToiDa),
    thuNgan: Boolean(emp.thuNgan),
    duocHuyHoaDon: Boolean(emp.duocHuyHoaDon),
    quanLy: Boolean(emp.quanLy),
    duocDuyetKho: Boolean(emp.duocDuyetKho),
    lienHe: emp.lienHe?.length ? emp.lienHe.map((c) => ({ ...c })) : [{ loai: 'SDT', giaTri: '' }],
  };
}

export default function NhanVienPage() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [panelError, setPanelError] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);

  const [modal, setModal] = useState(null); // { mode: 'create' | 'edit' | 'delete', emp? }
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/nhan-vien');
      const list = res.data ?? [];
      setEmployees(list);
      setSelectedCode((prev) => {
        if (prev && list.some((e) => e.maNV === prev)) return prev;
        return list[0]?.maNV ?? null;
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

  const selected = employees.find((e) => e.maNV === selectedCode) ?? null;

  function openCreate() {
    setForm(emptyForm());
    setModalError('');
    setModal({ mode: 'create' });
  }

  function openEdit(emp) {
    setForm(employeeToForm(emp));
    setModalError('');
    setModal({ mode: 'edit', emp });
  }

  function openDelete(emp) {
    setModalError('');
    setModal({ mode: 'delete', emp });
  }

  function updateContact(index, field, value) {
    setForm((current) => ({
      ...current,
      lienHe: current.lienHe.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  }

  function addContactRow() {
    setForm((current) => ({
      ...current,
      lienHe: [...current.lienHe, { loai: 'Email', giaTri: '' }],
    }));
  }

  function removeContactRow(index) {
    setForm((current) => ({
      ...current,
      lienHe: current.lienHe.filter((_, i) => i !== index),
    }));
  }

  async function submitModal(event) {
    event.preventDefault();
    if (busy || !modal) return;
    setBusy(true);
    setModalError('');
    setNotice('');
    setPanelError('');

    try {
      if (modal.mode === 'delete') {
        await apiRequest(`/nhan-vien/${encodeURIComponent(modal.emp.maNV)}`, { method: 'DELETE' });
        setNotice(`Đã xóa hồ sơ nhân viên ${modal.emp.hoTen} (${modal.emp.maNV}).`);
      } else {
        const payload = {
          ...form,
          ngaySinh: form.ngaySinh || null,
          gioiTinh: form.gioiTinh || null,
          ngayNghiViec: form.trangThaiLamViec === 'DaNghi' ? form.ngayNghiViec || null : null,
          soGioLam: Number(form.soGioLam || 0),
          luongCoSo: Number(form.luongCoSo || 0),
          heSoLuong: Number(form.heSoLuong || 1),
          soBanPhuTrachToiDa: form.phucVu && form.soBanPhuTrachToiDa !== '' ? Number(form.soBanPhuTrachToiDa) : null,
        };

        if (modal.mode === 'create') {
          const res = await apiRequest('/nhan-vien', { method: 'POST', body: payload });
          setNotice(`Đã thêm nhân viên ${form.hoTen.trim()} (${res.data.maNV}).`);
          setSelectedCode(res.data.maNV);
        } else {
          await apiRequest(`/nhan-vien/${encodeURIComponent(modal.emp.maNV)}`, { method: 'PUT', body: payload });
          setNotice(`Đã cập nhật thông tin nhân viên ${modal.emp.maNV}.`);
        }
      }
      setModal(null);
      await load();
    } catch (err) {
      setModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  const keyword = search.trim().toLowerCase();
  const filtered = employees.filter((emp) => {
    if (statusFilter && emp.trangThaiLamViec !== statusFilter) return false;
    if (roleFilter === 'phucVu' && !emp.phucVu) return false;
    if (roleFilter === 'thuNgan' && !emp.thuNgan) return false;
    if (roleFilter === 'quanLy' && !emp.quanLy) return false;
    if (!keyword) return true;
    const contacts = emp.lienHe.map((c) => c.giaTri).join(' ');
    return `${emp.maNV} ${emp.hoTen} ${contacts} ${emp.soGiayToTuyThan ?? ''}`.toLowerCase().includes(keyword);
  });

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Thông tin nhân viên</h1>
          <p>Quản lý toàn bộ hồ sơ nhân viên, vai trò (Phục vụ / Thu ngân / Quản lý), liên hệ và mức lương.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + Thêm nhân viên
          </button>
          <button type="button" className="btn" disabled={loading} onClick={load}>
            Tải lại
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {loadError && <div className="alert alert-error" role="alert">{loadError}</div>}

      <div className="two-col">
        {/* Cột trái: Danh sách tất cả nhân viên */}
        <div className="card">
          <div className="toolbar">
            <input
              type="search"
              className="input"
              placeholder="Tìm mã NV, họ tên, SĐT, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <select className="select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Lọc vai trò">
              <option value="">Tất cả vai trò</option>
              <option value="phucVu">Phục vụ</option>
              <option value="thuNgan">Thu ngân</option>
              <option value="quanLy">Quản lý</option>
            </select>
            <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Lọc trạng thái">
              <option value="">Tất cả trạng thái</option>
              <option value="DangLam">Đang làm</option>
              <option value="DaNghi">Đã nghỉ</option>
            </select>
          </div>

          {loading ? (
            <div className="empty-box">Đang tải danh sách nhân viên…</div>
          ) : filtered.length === 0 ? (
            <div className="empty-box">Không có nhân viên nào phù hợp.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Mã NV</th>
                    <th>Họ tên & Liên hệ</th>
                    <th>Vai trò</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((emp) => (
                    <tr
                      key={emp.maNV}
                      className={emp.maNV === selected?.maNV ? 'row-selected' : undefined}
                      onClick={() => {
                        setSelectedCode(emp.maNV);
                        setPanelError('');
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <td><code>{emp.maNV}</code></td>
                      <td>
                        <strong>{emp.hoTen}</strong>
                        <div className="field-hint">
                          {emp.lienHe[0] ? `${emp.lienHe[0].loai}: ${emp.lienHe[0].giaTri}` : 'Chưa có liên hệ'}
                          {emp.lienHe.length > 1 ? ` (+${emp.lienHe.length - 1})` : ''}
                        </div>
                      </td>
                      <td>
                        <div className="badge-group">
                          {emp.phucVu && <span className="badge badge-neutral">Phục vụ</span>}
                          {emp.thuNgan && <span className="badge badge-neutral">Thu ngân</span>}
                          {emp.quanLy && <span className="badge badge-neutral">Quản lý</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${emp.trangThaiLamViec === 'DangLam' ? 'badge-ok' : 'badge-danger'}`}>
                          {emp.trangThaiLamViec === 'DangLam' ? 'Đang làm' : 'Đã nghỉ'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cột phải: Chi tiết hồ sơ nhân viên đang chọn */}
        <div className="card">
          {!selected ? (
            <div className="empty-box">Chọn một nhân viên bên trái để xem đầy đủ thông tin hồ sơ.</div>
          ) : (
            <>
              <div className="sub-heading">
                <div>
                  <h2>{selected.hoTen} <code>{selected.maNV}</code></h2>
                  <div className="field-hint">
                    Vào làm: {formatDate(selected.ngayVaoLam)}
                    {selected.ngayNghiViec ? ` · Nghỉ việc: ${formatDate(selected.ngayNghiViec)}` : ''}
                    {` · Đã xếp ${selected.soCaLam} ca`}
                  </div>
                </div>
                <span className={`badge ${selected.trangThaiLamViec === 'DangLam' ? 'badge-ok' : 'badge-danger'}`}>
                  {selected.trangThaiLamViec === 'DangLam' ? 'Đang làm' : 'Đã nghỉ'}
                </span>
              </div>

              <div className="toolbar" style={{ marginBottom: 14 }}>
                <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => openEdit(selected)}>
                  Sửa thông tin
                </button>
                <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => openDelete(selected)}>
                  Xóa nhân viên
                </button>
              </div>

              {panelError && <div className="alert alert-error" role="alert">{panelError}</div>}

              <div className="detail-section">
                <h3>1. Thông tin cá nhân</h3>
                <dl className="detail-grid">
                  <div><dt>Ngày sinh</dt><dd>{formatDate(selected.ngaySinh)}</dd></div>
                  <div><dt>Giới tính</dt><dd>{GENDER_LABELS[selected.gioiTinh] ?? '—'}</dd></div>
                  <div><dt>Số giấy tờ</dt><dd>{selected.soGiayToTuyThan ?? '—'}</dd></div>
                  <div><dt>Quyền lập phiếu kho</dt><dd>{selected.duocLapPhieuKho ? 'Có' : 'Không'}</dd></div>
                  <div className="detail-full"><dt>Địa chỉ</dt><dd>{formatAddress(selected)}</dd></div>
                </dl>
              </div>

              <div className="detail-section">
                <h3>2. Thông tin liên hệ ({selected.lienHe.length})</h3>
                {selected.lienHe.length === 0 ? (
                  <p className="field-hint">Chưa có thông tin liên hệ.</p>
                ) : (
                  <div className="badge-group">
                    {selected.lienHe.map((c) => (
                      <span key={`${c.loai}-${c.giaTri}`} className="badge badge-neutral">
                        {c.loai}: {c.giaTri}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="detail-section">
                <h3>3. Vai trò & Phân quyền</h3>
                <dl className="detail-grid">
                  <div>
                    <dt>Phục vụ</dt>
                    <dd>
                      {selected.phucVu
                        ? (selected.soBanPhuTrachToiDa != null ? `Có (tối đa ${selected.soBanPhuTrachToiDa} bàn/ca)` : 'Có (không giới hạn bàn)')
                        : 'Không'}
                    </dd>
                  </div>
                  <div>
                    <dt>Thu ngân</dt>
                    <dd>{selected.thuNgan ? (selected.duocHuyHoaDon ? 'Có (được hủy hóa đơn)' : 'Có') : 'Không'}</dd>
                  </div>
                  <div>
                    <dt>Quản lý</dt>
                    <dd>{selected.quanLy ? (selected.duocDuyetKho ? 'Có (được duyệt kho)' : 'Có') : 'Không'}</dd>
                  </div>
                </dl>
              </div>

              <div className="detail-section">
                <h3>4. Lương & Tài khoản ngân hàng</h3>
                <dl className="detail-grid">
                  <div><dt>Số giờ làm</dt><dd>{selected.soGioLam}</dd></div>
                  <div><dt>Lương cơ sở / giờ</dt><dd>{vnd.format(selected.luongCoSo)}</dd></div>
                  <div><dt>Hệ số lương</dt><dd>{selected.heSoLuong}</dd></div>
                  <div><dt>Lương ước tính</dt><dd><strong>{selected.luong != null ? vnd.format(selected.luong) : '—'}</strong></dd></div>
                  <div><dt>Ngân hàng</dt><dd>{selected.tenNganHang ?? '—'}</dd></div>
                  <div><dt>Số tài khoản</dt><dd>{selected.soTaiKhoan ?? '—'}</dd></div>
                  <div className="detail-full"><dt>Chủ tài khoản</dt><dd>{selected.chuTaiKhoan ?? '—'}</dd></div>
                </dl>
              </div>

              <p className="sql-footnote">
                Lương hiển thị theo giờ làm, lương cơ sở và hệ số lương từ <code>v_N2_LuongNhanVien</code>.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Modal Thêm / Sửa / Xóa nhân viên */}
      {modal && (
        <Modal
          title={
            modal.mode === 'create'
              ? 'Thêm nhân viên mới'
              : modal.mode === 'edit'
                ? `Sửa thông tin nhân viên ${modal.emp.maNV}`
                : `Xác nhận xóa nhân viên ${modal.emp.maNV}`
          }
          busy={busy}
          onClose={() => setModal(null)}
        >
          {modalError && <div className="alert alert-error" role="alert">{modalError}</div>}

          <form onSubmit={submitModal} className="form-grid">
            {modal.mode === 'delete' ? (
              <p style={{ margin: 0 }}>
                Xác nhận xóa hồ sơ nhân viên <strong>{modal.emp.hoTen}</strong> (<code>{modal.emp.maNV}</code>)?
                Hồ sơ đã có lịch ca hoặc phân công sẽ bị chặn xóa với mã <code>51410</code>.
              </p>
            ) : (
              <>
                <div className="form-row-2">
                  <label className="field">
                    Mã nhân viên
                    <input
                      className="input"
                      required
                      maxLength={30}
                      disabled={busy || modal.mode === 'edit'}
                      placeholder="VD: NV10"
                      value={form.maNV}
                      onChange={(e) => setForm((f) => ({ ...f, maNV: e.target.value }))}
                    />
                  </label>
                  <label className="field">
                    Họ và tên
                    <input
                      className="input"
                      required
                      maxLength={200}
                      placeholder="VD: Nguyễn Minh Anh"
                      disabled={busy}
                      value={form.hoTen}
                      onChange={(e) => setForm((f) => ({ ...f, hoTen: e.target.value }))}
                    />
                  </label>
                </div>

                <div className="form-row-2">
                  <label className="field">
                    Trạng thái làm việc
                    <select
                      className="select"
                      disabled={busy}
                      value={form.trangThaiLamViec}
                      onChange={(e) => setForm((f) => ({ ...f, trangThaiLamViec: e.target.value }))}
                    >
                      <option value="DangLam">Đang làm</option>
                      <option value="DaNghi">Đã nghỉ</option>
                    </select>
                  </label>
                  <label className="field">
                    Giới tính
                    <select
                      className="select"
                      disabled={busy}
                      value={form.gioiTinh}
                      onChange={(e) => setForm((f) => ({ ...f, gioiTinh: e.target.value }))}
                    >
                      <option value="">— Không chọn —</option>
                      <option value="Nam">Nam</option>
                      <option value="Nu">Nữ</option>
                      <option value="Khac">Khác</option>
                    </select>
                  </label>
                </div>

                <div className="form-row-2">
                  <label className="field">
                    Ngày vào làm
                    <input
                      type="date"
                      required
                      className="input"
                      disabled={busy}
                      value={form.ngayVaoLam}
                      onChange={(e) => setForm((f) => ({ ...f, ngayVaoLam: e.target.value }))}
                    />
                  </label>
                  {form.trangThaiLamViec === 'DaNghi' ? (
                    <label className="field">
                      Ngày nghỉ việc
                      <input
                        type="date"
                        required
                        className="input"
                        disabled={busy}
                        value={form.ngayNghiViec}
                        onChange={(e) => setForm((f) => ({ ...f, ngayNghiViec: e.target.value }))}
                      />
                    </label>
                  ) : (
                    <label className="field">
                      Ngày sinh
                      <input
                        type="date"
                        className="input"
                        disabled={busy}
                        value={form.ngaySinh}
                        onChange={(e) => setForm((f) => ({ ...f, ngaySinh: e.target.value }))}
                      />
                    </label>
                  )}
                </div>

                <div className="form-row-2">
                  <label className="field">
                    Số giấy tờ (CCCD)
                    <input
                      className="input"
                      maxLength={200}
                      disabled={busy}
                      value={form.soGiayToTuyThan}
                      onChange={(e) => setForm((f) => ({ ...f, soGiayToTuyThan: e.target.value }))}
                    />
                  </label>
                  <label className="field">
                    Địa chỉ chi tiết
                    <input
                      className="input"
                      maxLength={200}
                      disabled={busy}
                      placeholder="Số nhà, tên đường"
                      value={form.diaChiChiTiet}
                      onChange={(e) => setForm((f) => ({ ...f, diaChiChiTiet: e.target.value }))}
                    />
                  </label>
                </div>

                <div className="form-row-3">
                  <label className="field">
                    Phường / Xã
                    <input className="input" maxLength={200} disabled={busy} value={form.diaChiPhuongXa} onChange={(e) => setForm((f) => ({ ...f, diaChiPhuongXa: e.target.value }))} />
                  </label>
                  <label className="field">
                    Quận / Huyện
                    <input className="input" maxLength={200} disabled={busy} value={form.diaChiQuanHuyen} onChange={(e) => setForm((f) => ({ ...f, diaChiQuanHuyen: e.target.value }))} />
                  </label>
                  <label className="field">
                    Tỉnh / Thành
                    <input className="input" maxLength={200} disabled={busy} value={form.diaChiTinhThanh} onChange={(e) => setForm((f) => ({ ...f, diaChiTinhThanh: e.target.value }))} />
                  </label>
                </div>

                {/* Vai trò & Phân quyền */}
                <fieldset className="form-group-box">
                  <legend>Vai trò & Phân quyền (chọn ít nhất 1 vai trò)</legend>
                  <div className="check-row">
                    <label className="check-label">
                      <input type="checkbox" checked={form.phucVu} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, phucVu: e.target.checked }))} />
                      Phục vụ
                    </label>
                    <label className="check-label">
                      <input type="checkbox" checked={form.thuNgan} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, thuNgan: e.target.checked }))} />
                      Thu ngân
                    </label>
                    <label className="check-label">
                      <input type="checkbox" checked={form.quanLy} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, quanLy: e.target.checked }))} />
                      Quản lý
                    </label>
                  </div>
                  {form.phucVu && (
                    <label className="field" style={{ marginTop: 8 }}>
                      Số bàn tối đa mỗi ca (để trống = không giới hạn)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="input"
                        disabled={busy}
                        value={form.soBanPhuTrachToiDa}
                        onChange={(e) => setForm((f) => ({ ...f, soBanPhuTrachToiDa: e.target.value }))}
                      />
                    </label>
                  )}
                  <div className="check-row" style={{ marginTop: 8 }}>
                    <label className="check-label">
                      <input type="checkbox" checked={form.duocLapPhieuKho} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, duocLapPhieuKho: e.target.checked }))} />
                      Lập phiếu kho
                    </label>
                    {form.thuNgan && (
                      <label className="check-label">
                        <input type="checkbox" checked={form.duocHuyHoaDon} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, duocHuyHoaDon: e.target.checked }))} />
                        Hủy hóa đơn
                      </label>
                    )}
                    {form.quanLy && (
                      <label className="check-label">
                        <input type="checkbox" checked={form.duocDuyetKho} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, duocDuyetKho: e.target.checked }))} />
                        Duyệt kho
                      </label>
                    )}
                  </div>
                </fieldset>

                {/* Liên hệ */}
                <fieldset className="form-group-box">
                  <legend>Thông tin liên hệ (ít nhất 1 mục)</legend>
                  <div className="form-grid">
                    {form.lienHe.map((contact, idx) => (
                      <div key={idx} className="contact-row">
                        <select
                          className="select"
                          disabled={busy}
                          value={contact.loai}
                          onChange={(e) => updateContact(idx, 'loai', e.target.value)}
                          style={{ width: 120 }}
                        >
                          <option value="SDT">SĐT</option>
                          <option value="Email">Email</option>
                        </select>
                        <input
                          className="input"
                          required
                          disabled={busy}
                          type={contact.loai === 'Email' ? 'email' : 'tel'}
                          placeholder={contact.loai === 'Email' ? 'email@quancafe.vn' : '0901234567'}
                          value={contact.giaTri}
                          onChange={(e) => updateContact(idx, 'giaTri', e.target.value)}
                          style={{ flex: 1 }}
                        />
                        {form.lienHe.length > 1 && (
                          <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => removeContactRow(idx)}>
                            Xóa
                          </button>
                        )}
                      </div>
                    ))}
                    <div>
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={addContactRow}>
                        + Thêm liên hệ
                      </button>
                    </div>
                  </div>
                </fieldset>

                {/* Lương & Ngân hàng */}
                <div className="form-row-3">
                  <label className="field">
                    Số giờ làm
                    <input type="number" min="0" step="0.5" className="input" disabled={busy} value={form.soGioLam} onChange={(e) => setForm((f) => ({ ...f, soGioLam: e.target.value }))} />
                  </label>
                  <label className="field">
                    Lương cơ sở (VND)
                    <input type="number" min="0" step="1000" className="input" disabled={busy} value={form.luongCoSo} onChange={(e) => setForm((f) => ({ ...f, luongCoSo: e.target.value }))} />
                  </label>
                  <label className="field">
                    Hệ số lương
                    <input type="number" min="0.01" step="0.05" className="input" disabled={busy} value={form.heSoLuong} onChange={(e) => setForm((f) => ({ ...f, heSoLuong: e.target.value }))} />
                  </label>
                </div>

                <div className="form-row-3">
                  <label className="field">
                    Ngân hàng
                    <input className="input" maxLength={200} disabled={busy} value={form.tenNganHang} onChange={(e) => setForm((f) => ({ ...f, tenNganHang: e.target.value }))} />
                  </label>
                  <label className="field">
                    Số tài khoản
                    <input className="input" maxLength={200} disabled={busy} value={form.soTaiKhoan} onChange={(e) => setForm((f) => ({ ...f, soTaiKhoan: e.target.value }))} />
                  </label>
                  <label className="field">
                    Chủ tài khoản
                    <input className="input" maxLength={200} disabled={busy} value={form.chuTaiKhoan} onChange={(e) => setForm((f) => ({ ...f, chuTaiKhoan: e.target.value }))} />
                  </label>
                </div>
              </>
            )}

            <div className="modal-footer">
              <button type="button" className="btn" disabled={busy} onClick={() => setModal(null)}>Hủy</button>
              <button
                type="submit"
                className={`btn ${modal.mode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                disabled={busy}
              >
                {busy
                  ? 'Đang xử lý…'
                  : modal.mode === 'create'
                    ? 'Thêm nhân viên'
                    : modal.mode === 'edit'
                      ? 'Lưu thay đổi'
                      : 'Xóa nhân viên'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
