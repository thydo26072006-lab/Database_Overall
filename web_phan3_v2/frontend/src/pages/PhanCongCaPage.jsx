import { useCallback, useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { apiRequest } from '../services/api.js';

function formatDate(iso) {
  if (!iso) return '—';
  return iso.split('-').reverse().join('/');
}

export default function PhanCongCaPage() {
  const [tuNgay, setTuNgay] = useState('2026-11-13');
  const [denNgay, setDenNgay] = useState('2026-11-13');
  const [report, setReport] = useState(null); // { rows, message, from, to }
  const [loading, setLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [notice, setNotice] = useState('');

  // Chi tiết 1 ca làm đang chọn
  const [selectedShiftCode, setSelectedShiftCode] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [busy, setBusy] = useState(false);

  // Form phân công bàn (inline trong chi tiết ca)
  const [assignForm, setAssignForm] = useState({ maNV: '', maBan: '' });
  const [editingAssign, setEditingAssign] = useState(null); // { maNV, maBan }

  // Modal tạo ca làm mới
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [allStaff, setAllStaff] = useState([]);
  const [shiftForm, setShiftForm] = useState({ ngayLam: '2026-11-13', gioBatDau: '08:00', gioKetThuc: '12:00', maNV: '' });
  const [shiftModalError, setShiftModalError] = useState('');

  // Modal "+ Thêm nhân viên" (độc lập hoặc gán thẳng vào ca đang chọn)
  const [staffModal, setStaffModal] = useState(null); // { targetShift: string | null, tab: 'existing' | 'new' }
  const [pickedStaffCode, setPickedStaffCode] = useState('');
  const [newStaffForm, setNewStaffForm] = useState({
    maNV: '',
    hoTen: '',
    ngayVaoLam: '2026-11-01',
    loaiLienHe: 'SDT',
    giaTriLienHe: '',
    soBanToiDa: '',
  });
  const [staffModalError, setStaffModalError] = useState('');

  const loadReport = useCallback(async (from = tuNgay, to = denNgay) => {
    setLoading(true);
    setReportError('');
    try {
      const qs = new URLSearchParams({ tuNgay: from, denNgay: to }).toString();
      const res = await apiRequest(`/phan-cong-theo-ca?${qs}`);
      setReport({
        rows: res.data ?? [],
        message: res.message ?? '',
        from,
        to,
      });
    } catch (err) {
      setReport(null);
      setReportError(err.code ? `${err.message} (Mã lỗi: ${err.code})` : err.message);
    } finally {
      setLoading(false);
    }
  }, [tuNgay, denNgay]);

  const loadDetail = useCallback(async (maCa) => {
    if (!maCa) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await apiRequest(`/phan-cong-theo-ca/${encodeURIComponent(maCa)}/chi-tiet`);
      const next = res.data;
      setDetail(next);
      setAssignForm((prev) => ({
        maNV: next.staffInShift.some((s) => s.maNV === prev.maNV) ? prev.maNV : (next.staffInShift[0]?.maNV ?? ''),
        maBan: next.tables.some((t) => t.maBan === prev.maBan) ? prev.maBan : (next.tables[0]?.maBan ?? ''),
      }));
    } catch (err) {
      setDetailError(err.code ? `${err.message} (Mã lỗi: ${err.code})` : err.message);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport('2026-11-13', '2026-11-13');
  }, []);

  async function refreshCurrent(maCa = selectedShiftCode) {
    if (report) await loadReport(report.from, report.to);
    if (maCa) await loadDetail(maCa);
  }

  async function openCreateShiftModal() {
    setShiftModalError('');
    setShiftForm({ ngayLam: tuNgay || '2026-11-13', gioBatDau: '08:00', gioKetThuc: '12:00', maNV: '' });
    setShiftModalOpen(true);
    try {
      const res = await apiRequest('/phan-cong-theo-ca/nhan-vien-phuc-vu');
      setAllStaff(res.data ?? []);
    } catch (err) {
      setShiftModalError(err.message);
    }
  }

  async function submitCreateShift(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setShiftModalError('');
    setNotice('');
    try {
      const res = await apiRequest('/phan-cong-theo-ca/ca', {
        method: 'POST',
        body: {
          ngayLam: shiftForm.ngayLam,
          gioBatDau: shiftForm.gioBatDau,
          gioKetThuc: shiftForm.gioKetThuc,
          maNV: shiftForm.maNV || null,
        },
      });
      const createdShift = res.data;
      setShiftModalOpen(false);
      setNotice(`Đã tạo ca làm ${createdShift.MaCa} (${formatDate(createdShift.NgayLam)}).`);

      const nextFrom = tuNgay && tuNgay <= createdShift.NgayLam ? tuNgay : createdShift.NgayLam;
      const nextTo = denNgay && denNgay >= createdShift.NgayLam ? denNgay : createdShift.NgayLam;
      setTuNgay(nextFrom);
      setDenNgay(nextTo);
      await loadReport(nextFrom, nextTo);
      setSelectedShiftCode(createdShift.MaCa);
      await loadDetail(createdShift.MaCa);
    } catch (err) {
      setShiftModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  function openAddStaffModal(targetShift = null) {
    setStaffModalError('');
    const defaultHireDate = detail?.shift?.NgayLam || tuNgay || '2026-11-01';
    setNewStaffForm({
      maNV: '',
      hoTen: '',
      ngayVaoLam: defaultHireDate,
      loaiLienHe: 'SDT',
      giaTriLienHe: '',
      soBanToiDa: '',
    });
    const firstAvailable = targetShift ? (detail?.availableStaff?.[0]?.maNV ?? '') : '';
    setPickedStaffCode(firstAvailable);
    setStaffModal({
      targetShift,
      tab: targetShift && (detail?.availableStaff?.length ?? 0) > 0 ? 'existing' : 'new',
    });
  }

  async function submitAssignExistingStaff(event) {
    event.preventDefault();
    if (busy || !staffModal?.targetShift || !pickedStaffCode) return;
    setBusy(true);
    setStaffModalError('');
    setNotice('');
    try {
      await apiRequest(`/phan-cong-theo-ca/${encodeURIComponent(staffModal.targetShift)}/nhan-vien`, {
        method: 'POST',
        body: { maNV: pickedStaffCode },
      });
      setStaffModal(null);
      setNotice(`Đã xếp nhân viên ${pickedStaffCode} vào ca ${staffModal.targetShift}.`);
      await refreshCurrent(staffModal.targetShift);
    } catch (err) {
      setStaffModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCreateStaff(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setStaffModalError('');
    setNotice('');
    const targetShift = staffModal?.targetShift ?? null;
    try {
      const res = await apiRequest('/phan-cong-theo-ca/nhan-vien-phuc-vu', {
        method: 'POST',
        body: {
          maNV: newStaffForm.maNV,
          hoTen: newStaffForm.hoTen,
          ngayVaoLam: newStaffForm.ngayVaoLam,
          soBanToiDa: newStaffForm.soBanToiDa === '' ? null : Number(newStaffForm.soBanToiDa),
          lienHe: {
            loai: newStaffForm.loaiLienHe,
            giaTri: newStaffForm.giaTriLienHe,
          },
          maCa: targetShift,
        },
      });
      setStaffModal(null);
      setNotice(
        targetShift
          ? `Đã tạo nhân viên ${res.data.hoTen} (${res.data.maNV}) và xếp vào ca ${targetShift}.`
          : `Đã tạo nhân viên phục vụ ${res.data.hoTen} (${res.data.maNV}).`,
      );
      if (targetShift) await refreshCurrent(targetShift);
    } catch (err) {
      setStaffModalError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeStaffFromShift(maNV) {
    if (busy || !selectedShiftCode) return;
    if (!window.confirm(`Gỡ nhân viên ${maNV} khỏi ca ${selectedShiftCode}?`)) return;
    setBusy(true);
    setDetailError('');
    setNotice('');
    try {
      await apiRequest(
        `/phan-cong-theo-ca/${encodeURIComponent(selectedShiftCode)}/nhan-vien/${encodeURIComponent(maNV)}`,
        { method: 'DELETE' },
      );
      setNotice(`Đã gỡ nhân viên ${maNV} khỏi ca ${selectedShiftCode}.`);
      await refreshCurrent(selectedShiftCode);
    } catch (err) {
      setDetailError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAssignment(event) {
    event.preventDefault();
    if (busy || !selectedShiftCode || !assignForm.maNV || !assignForm.maBan) return;
    setBusy(true);
    setDetailError('');
    setNotice('');
    try {
      if (editingAssign) {
        await apiRequest(
          `/phan-cong-theo-ca/${encodeURIComponent(selectedShiftCode)}/phan-cong/${encodeURIComponent(editingAssign.maNV)}/${encodeURIComponent(editingAssign.maBan)}`,
          { method: 'PUT', body: assignForm },
        );
        setNotice(`Đã cập nhật phân công trong ca ${selectedShiftCode}.`);
        setEditingAssign(null);
      } else {
        await apiRequest(`/phan-cong-theo-ca/${encodeURIComponent(selectedShiftCode)}/phan-cong`, {
          method: 'POST',
          body: assignForm,
        });
        setNotice(`Đã phân công nhân viên ${assignForm.maNV} phụ trách bàn ${assignForm.maBan}.`);
      }
      await refreshCurrent(selectedShiftCode);
    } catch (err) {
      setDetailError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAssignment(row) {
    if (busy || !selectedShiftCode) return;
    if (!window.confirm(`Xóa phân công nhân viên ${row.hoTen} khỏi bàn ${row.tenBan}?`)) return;
    setBusy(true);
    setDetailError('');
    setNotice('');
    try {
      await apiRequest(
        `/phan-cong-theo-ca/${encodeURIComponent(selectedShiftCode)}/phan-cong/${encodeURIComponent(row.maNV)}/${encodeURIComponent(row.maBan)}`,
        { method: 'DELETE' },
      );
      setNotice(`Đã xóa phân công bàn ${row.maBan} của nhân viên ${row.maNV}.`);
      if (editingAssign?.maNV === row.maNV && editingAssign?.maBan === row.maBan) {
        setEditingAssign(null);
      }
      await refreshCurrent(selectedShiftCode);
    } catch (err) {
      setDetailError(err.code ? `${err.message} (Mã lỗi SQL: ${err.code})` : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Phân công theo ca</h1>
          <p>Yêu cầu 3: Tổng hợp phân công bằng <code>usp_N3_TongHopPhanCongTheoCa</code>, tạo ca, thêm nhân viên vào ca và phân công bàn.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-primary" onClick={() => openAddStaffModal(selectedShiftCode)}>
            + Thêm nhân viên
          </button>
          <button type="button" className="btn" onClick={openCreateShiftModal}>
            + Tạo ca làm
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {reportError && <div className="alert alert-error" role="alert">{reportError}</div>}

      {/* Bộ lọc khoảng ngày */}
      <div className="card">
        <form
          className="toolbar"
          style={{ marginBottom: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            setSelectedShiftCode(null);
            setDetail(null);
            loadReport(tuNgay, denNgay);
          }}
        >
          <label className="field">
            Từ ngày
            <input type="date" className="input" value={tuNgay} onChange={(e) => setTuNgay(e.target.value)} />
          </label>
          <label className="field">
            Đến ngày
            <input type="date" className="input" value={denNgay} onChange={(e) => setDenNgay(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ alignSelf: 'flex-end' }}>
            {loading ? 'Đang tải…' : 'Xem báo cáo'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={loading}
            style={{ alignSelf: 'flex-end' }}
            onClick={() => {
              setTuNgay('2026-11-13');
              setDenNgay('2026-11-13');
              loadReport('2026-11-13', '2026-11-13');
            }}
          >
            Ngày 13/11/2026
          </button>
          <button
            type="button"
            className="btn"
            disabled={loading}
            style={{ alignSelf: 'flex-end' }}
            onClick={() => {
              setTuNgay('2026-11-01');
              setDenNgay('2026-11-30');
              loadReport('2026-11-01', '2026-11-30');
            }}
          >
            Tháng 11/2026
          </button>
        </form>
      </div>

      {/* Bảng kết quả từ Thủ tục 1 */}
      <div className="card">
        <div className="sub-heading">
          <h2>
            Kết quả tổng hợp {report ? `(${formatDate(report.from)} – ${formatDate(report.to)})` : ''}
          </h2>
          <span className="field-hint">Bấm "Phân công" ở từng ca để thêm nhân viên vào ca và xếp bàn</span>
        </div>

        {loading ? (
          <div className="empty-box">Đang gọi thủ tục usp_N3_TongHopPhanCongTheoCa…</div>
        ) : !report ? (
          <div className="empty-box">Chọn khoảng ngày rồi bấm Xem báo cáo.</div>
        ) : report.rows.length === 0 ? (
          <div className="empty-box">{report.message || 'Không có ca làm trong khoảng ngày đã chọn.'}</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Mã ca</th>
                  <th>Ngày làm</th>
                  <th>Giờ bắt đầu</th>
                  <th>Giờ kết thúc</th>
                  <th>NV phục vụ</th>
                  <th>Số bàn</th>
                  <th>Lượt phân công</th>
                  <th>Tình trạng</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr
                    key={row.MaCa}
                    className={row.MaCa === selectedShiftCode ? 'row-selected' : undefined}
                  >
                    <td><code>{row.MaCa}</code></td>
                    <td>{formatDate(row.NgayLam)}</td>
                    <td>{row.GioBatDau.slice(0, 5)}</td>
                    <td>{row.GioKetThuc.slice(0, 5)}</td>
                    <td>{row.SoNhanVienPhucVu}</td>
                    <td>{row.SoBanDuocPhanCong}</td>
                    <td>{row.SoLuotPhanCong}</td>
                    <td>
                      <span className={`badge ${row.TinhTrang === 'Đã phân công' ? 'badge-ok' : 'badge-warn'}`}>
                        {row.TinhTrang}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setSelectedShiftCode(row.MaCa);
                          setEditingAssign(null);
                          loadDetail(row.MaCa);
                        }}
                      >
                        Phân công
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Panel chi tiết ca làm: Nhân viên trong ca (LAM_VIEC) + Phân công bàn (PHAN_CONG) */}
      {selectedShiftCode && (
        <div className="card">
          <div className="sub-heading">
            <div>
              <h2>
                Chi tiết ca <code>{selectedShiftCode}</code>
                {detail?.shift && ` · ${formatDate(detail.shift.NgayLam)} (${detail.shift.GioBatDau.slice(0, 5)} – ${detail.shift.GioKetThuc.slice(0, 5)})`}
              </h2>
            </div>
            <div className="head-actions">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={detailLoading || busy}
                onClick={() => openAddStaffModal(selectedShiftCode)}
              >
                + Thêm nhân viên vào ca
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setSelectedShiftCode(null);
                  setDetail(null);
                  setEditingAssign(null);
                }}
              >
                Đóng
              </button>
            </div>
          </div>

          {detailError && <div className="alert alert-error" role="alert">{detailError}</div>}

          {detailLoading || !detail ? (
            <div className="empty-box">Đang tải chi tiết nhân viên và phân công bàn…</div>
          ) : (
            <div className="two-col">
              {/* Khối 1: Nhân viên trong ca */}
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem' }}>
                  1. Nhân viên phục vụ trong ca ({detail.staffInShift.length})
                </h3>
                {detail.staffInShift.length === 0 ? (
                  <div className="alert">
                    Ca này chưa có nhân viên phục vụ nào. Bấm <strong>+ Thêm nhân viên vào ca</strong> để xếp nhân viên.
                  </div>
                ) : (
                  <div className="staff-chips">
                    {detail.staffInShift.map((person) => (
                      <div key={person.maNV} className="staff-chip">
                        <div>
                          <strong>{person.hoTen}</strong> (<code>{person.maNV}</code>)
                          <div className="field-hint">
                            Đang phụ trách: {person.soBanDangPhuTrach}
                            {person.soBanToiDa != null ? ` / ${person.soBanToiDa} bàn` : ' bàn (không giới hạn)'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="chip-remove"
                          title="Gỡ nhân viên khỏi ca"
                          aria-label={`Gỡ ${person.hoTen} khỏi ca`}
                          disabled={busy}
                          onClick={() => removeStaffFromShift(person.maNV)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="sql-footnote">
                  SQL Server kiểm tra nhân viên đã nghỉ hoặc ngày ca không hợp lệ (51401) và ca trùng giờ (51402).
                </p>
              </div>

              {/* Khối 2: Phân công bàn */}
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem' }}>
                  2. Phân công bàn trong ca ({detail.assignments.length})
                </h3>
                {detail.assignments.length === 0 ? (
                  <p className="field-hint" style={{ marginBottom: 10 }}>Chưa có phân công bàn nào trong ca này.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Nhân viên</th>
                          <th>Bàn</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.assignments.map((row) => (
                          <tr key={`${row.maNV}-${row.maBan}`}>
                            <td>{row.hoTen} (<code>{row.maNV}</code>)</td>
                            <td>
                              {row.tenBan} (<code>{row.maBan}</code>)
                              {row.trangThaiBan === 'TamNgung' && (
                                <> <span className="badge badge-danger">Tạm ngưng</span></>
                              )}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  disabled={busy}
                                  onClick={() => {
                                    setEditingAssign(row);
                                    setAssignForm({ maNV: row.maNV, maBan: row.maBan });
                                  }}
                                >
                                  Sửa
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  disabled={busy}
                                  onClick={() => deleteAssignment(row)}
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

                {detail.staffInShift.length > 0 && detail.tables.length > 0 && (
                  <form onSubmit={submitAssignment} className="inline-form">
                    <label className="field">
                      Nhân viên trong ca
                      <select
                        className="select"
                        required
                        disabled={busy}
                        value={assignForm.maNV}
                        onChange={(e) => setAssignForm((f) => ({ ...f, maNV: e.target.value }))}
                      >
                        <option value="" disabled>Chọn nhân viên</option>
                        {detail.staffInShift.map((p) => (
                          <option key={p.maNV} value={p.maNV}>
                            {p.hoTen} ({p.maNV})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      Bàn
                      <select
                        className="select"
                        required
                        disabled={busy}
                        value={assignForm.maBan}
                        onChange={(e) => setAssignForm((f) => ({ ...f, maBan: e.target.value }))}
                      >
                        <option value="" disabled>Chọn bàn</option>
                        {detail.tables.map((t) => (
                          <option key={t.maBan} value={t.maBan}>
                            {t.tenBan} ({t.maBan}){t.trangThaiHoatDong === 'TamNgung' ? ' — Tạm ngưng' : ''}
                          </option>
                        ))}
                      </select>
                    </label>

                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      {editingAssign ? 'Lưu sửa' : '+ Phân công bàn'}
                    </button>
                    {editingAssign && (
                      <button type="button" className="btn" disabled={busy} onClick={() => setEditingAssign(null)}>
                        Hủy
                      </button>
                    )}
                  </form>
                )}

                <p className="sql-footnote">
                  Trigger bảo vệ: <code>trg_N2_PhanCong_GioiHan</code> (vượt số bàn tối đa 51405) · <code>trg_PhanCong_BanHoatDong</code> (bàn tạm ngưng 51406).
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Tạo ca làm mới */}
      {shiftModalOpen && (
        <Modal title="Tạo ca làm mới" busy={busy} onClose={() => setShiftModalOpen(false)}>
          {shiftModalError && <div className="alert alert-error" role="alert">{shiftModalError}</div>}
          <form onSubmit={submitCreateShift} className="form-grid">
            <label className="field">
              Ngày làm
              <input
                type="date"
                required
                className="input"
                disabled={busy}
                value={shiftForm.ngayLam}
                onChange={(e) => setShiftForm((f) => ({ ...f, ngayLam: e.target.value }))}
              />
            </label>
            <div className="form-row-2">
              <label className="field">
                Giờ bắt đầu
                <input
                  type="time"
                  required
                  className="input"
                  disabled={busy}
                  value={shiftForm.gioBatDau}
                  onChange={(e) => setShiftForm((f) => ({ ...f, gioBatDau: e.target.value }))}
                />
              </label>
              <label className="field">
                Giờ kết thúc
                <input
                  type="time"
                  required
                  className="input"
                  disabled={busy}
                  value={shiftForm.gioKetThuc}
                  onChange={(e) => setShiftForm((f) => ({ ...f, gioKetThuc: e.target.value }))}
                />
              </label>
            </div>
            <label className="field">
              Xếp sẵn nhân viên phục vụ (tùy chọn)
              <select
                className="select"
                disabled={busy}
                value={shiftForm.maNV}
                onChange={(e) => setShiftForm((f) => ({ ...f, maNV: e.target.value }))}
              >
                <option value="">— Chưa xếp (thêm sau) —</option>
                {allStaff.map((p) => (
                  <option key={p.maNV} value={p.maNV}>
                    {p.hoTen} ({p.maNV})
                  </option>
                ))}
              </select>
            </label>
            <div className="modal-footer">
              <button type="button" className="btn" disabled={busy} onClick={() => setShiftModalOpen(false)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Đang tạo…' : 'Tạo ca làm'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal "+ Thêm nhân viên" / "+ Thêm nhân viên vào ca" */}
      {staffModal && (
        <Modal
          title={
            staffModal.targetShift
              ? `Thêm nhân viên vào ca ${staffModal.targetShift}`
              : 'Thêm nhân viên phục vụ mới'
          }
          busy={busy}
          onClose={() => setStaffModal(null)}
        >
          {staffModal.targetShift && (
            <div className="tab-bar" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={staffModal.tab === 'existing'}
                className={`tab-btn ${staffModal.tab === 'existing' ? 'active' : ''}`}
                onClick={() => {
                  setStaffModalError('');
                  setStaffModal((m) => ({ ...m, tab: 'existing' }));
                }}
              >
                Chọn nhân viên sẵn có ({detail?.availableStaff?.length ?? 0})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={staffModal.tab === 'new'}
                className={`tab-btn ${staffModal.tab === 'new' ? 'active' : ''}`}
                onClick={() => {
                  setStaffModalError('');
                  setStaffModal((m) => ({ ...m, tab: 'new' }));
                }}
              >
                Tạo nhân viên mới & xếp ca
              </button>
            </div>
          )}

          {staffModalError && <div className="alert alert-error" role="alert">{staffModalError}</div>}

          {staffModal.targetShift && staffModal.tab === 'existing' ? (
            <form onSubmit={submitAssignExistingStaff} className="form-grid">
              {(detail?.availableStaff?.length ?? 0) === 0 ? (
                <p style={{ margin: 0 }}>
                  Tất cả nhân viên phục vụ đang làm đều đã được xếp vào ca này. Bạn hãy chuyển sang tab <strong>Tạo nhân viên mới & xếp ca</strong>.
                </p>
              ) : (
                <label className="field">
                  Chọn nhân viên phục vụ
                  <select
                    className="select"
                    required
                    disabled={busy}
                    value={pickedStaffCode}
                    onChange={(e) => setPickedStaffCode(e.target.value)}
                  >
                    <option value="" disabled>Chọn nhân viên</option>
                    {detail.availableStaff.map((p) => (
                      <option key={p.maNV} value={p.maNV}>
                        {p.hoTen} ({p.maNV}) · Vào làm {formatDate(p.ngayVaoLam)}
                        {p.soBanToiDa != null ? ` · Tối đa ${p.soBanToiDa} bàn` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="modal-footer">
                <button type="button" className="btn" disabled={busy} onClick={() => setStaffModal(null)}>Hủy</button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !pickedStaffCode}
                >
                  {busy ? 'Đang xếp…' : 'Xếp vào ca'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={submitCreateStaff} className="form-grid">
              <div className="form-row-2">
                <label className="field">
                  Mã nhân viên
                  <input
                    className="input"
                    required
                    maxLength={30}
                    placeholder="VD: NV_PV09"
                    disabled={busy}
                    value={newStaffForm.maNV}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, maNV: e.target.value }))}
                  />
                </label>
                <label className="field">
                  Họ và tên
                  <input
                    className="input"
                    required
                    maxLength={200}
                    placeholder="VD: Trần Minh Quân"
                    disabled={busy}
                    value={newStaffForm.hoTen}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, hoTen: e.target.value }))}
                  />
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
                    value={newStaffForm.ngayVaoLam}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, ngayVaoLam: e.target.value }))}
                  />
                </label>
                <label className="field">
                  Số bàn tối đa / ca (tùy chọn)
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Để trống = không giới hạn"
                    className="input"
                    disabled={busy}
                    value={newStaffForm.soBanToiDa}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, soBanToiDa: e.target.value }))}
                  />
                  <span className="field-hint">Nhập số lớn hơn 0 hoặc để trống nếu không giới hạn.</span>
                </label>
              </div>

              <div className="form-row-2">
                <label className="field">
                  Loại liên hệ
                  <select
                    className="select"
                    disabled={busy}
                    value={newStaffForm.loaiLienHe}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, loaiLienHe: e.target.value, giaTriLienHe: '' }))}
                  >
                    <option value="SDT">Số điện thoại</option>
                    <option value="Email">Email</option>
                  </select>
                </label>
                <label className="field">
                  {newStaffForm.loaiLienHe === 'Email' ? 'Địa chỉ Email' : 'Số điện thoại'}
                  <input
                    type={newStaffForm.loaiLienHe === 'Email' ? 'email' : 'tel'}
                    required
                    className="input"
                    placeholder={newStaffForm.loaiLienHe === 'Email' ? 'vd@quancafe.vn' : '0901234567'}
                    disabled={busy}
                    value={newStaffForm.giaTriLienHe}
                    onChange={(e) => setNewStaffForm((f) => ({ ...f, giaTriLienHe: e.target.value }))}
                  />
                </label>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn" disabled={busy} onClick={() => setStaffModal(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy
                    ? 'Đang lưu…'
                    : staffModal.targetShift
                      ? 'Tạo & xếp vào ca'
                      : 'Tạo nhân viên'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
