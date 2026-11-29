import { useEffect, useRef, useState } from 'react';
import { createShift, createShiftStaff, fetchShiftAssignments, fetchShiftReport, fetchShiftStaff, saveShiftAssignment } from '../services/shiftReport.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { ActionButton, FilterSidebar, KpiGrid, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import { Icon } from '../components/Icons.jsx';
import { exportCsv } from '../utils/exportCsv.js';
import './shiftReport.css';

const columns = [
  ['MaCa', 'Mã ca'],
  ['NgayLam', 'Ngày làm'],
  ['GioBatDau', 'Bắt đầu'],
  ['GioKetThuc', 'Kết thúc'],
  ['SoNhanVienPhucVu', 'Nhân viên phục vụ'],
  ['SoBanDuocPhanCong', 'Bàn được phân công'],
  ['SoLuotPhanCong', 'Lượt phân công'],
  ['TinhTrang', 'Tình trạng'],
];

const statuses = ['', 'Đã phân công', 'Chưa phân công'];
const count = new Intl.NumberFormat('vi-VN');

function formatDate(isoDate) {
  return isoDate.split('-').reverse().join('/');
}


function AssignmentPanel({ row, details, busy, error, message, onSave, onClose, quick = false }) {
  const [editing, setEditing] = useState(null);
  const heading = useRef(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const values = { maNV: fields.get('maNV'), maBan: fields.get('maBan') };
    if (await onSave(row.MaCa, values, editing)) {
      setEditing(null);
      form.reset();
    }
  }

  const staffOptions = details && editing && !details.staff.some(person => person.MaNV === editing.MaNV)
    ? [...details.staff, editing]
    : details?.staff ?? [];

  return (
    <section className={quick ? 'report-assignment-fields' : 'kv-card report-assignments'} aria-label={`Phân công ca ${row.MaCa}`} aria-busy={busy}>
      {!quick && (
        <div className="report-assignment-heading">
          <h2 ref={heading} tabIndex={-1}>Phân công ca {row.MaCa} · {formatDate(row.NgayLam)}</h2>
          <button type="button" className="kv-btn" disabled={busy} onClick={onClose}>Đóng chi tiết</button>
        </div>
      )}
      {busy && !details && <p className="kv-alert" role="status">Đang tải phân công…</p>}
      {message && <p className="kv-alert" role="status">{message}</p>}
      {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
      {details && (
        <>
          {!quick && (details.assignments.length ? (
            <div className="report-table" role="region" aria-label="Chi tiết phân công" tabIndex={0}>
              <table className="kv-table">
                <thead><tr><th scope="col">Nhân viên</th><th scope="col">Bàn</th><th scope="col">Thao tác</th></tr></thead>
                <tbody>
                  {details.assignments.map((assignment) => (
                    <tr key={JSON.stringify([assignment.MaNV, assignment.MaBan])}>
                      <td>{assignment.HoTen} ({assignment.MaNV})</td>
                      <td>{assignment.TenBan} ({assignment.MaBan})</td>
                      <td>
                        <button type="button" className="kv-btn" disabled={busy}
                          aria-label={`Sửa phân công ${assignment.MaNV} bàn ${assignment.MaBan}`}
                          onClick={() => setEditing(assignment)}>Sửa</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="kv-alert">Ca này chưa có phân công.</p>)}

          {staffOptions.length > 0 && details.tables.length > 0 ? (
            <form key={JSON.stringify(editing && [editing.MaNV, editing.MaBan])} onSubmit={save}
              aria-label={editing ? 'Sửa phân công' : 'Thêm phân công'}>
              <label className="kv-field">Nhân viên phục vụ
                <select name="maNV" defaultValue={editing?.MaNV ?? ''} required disabled={busy}>
                  <option value="" disabled>Chọn nhân viên</option>
                  {staffOptions.map(person => <option key={person.MaNV} value={person.MaNV}>{person.HoTen} ({person.MaNV})</option>)}
                </select>
              </label>
              <label className="kv-field">Bàn
                <select name="maBan" key={editing?.MaBan ?? 'new'} defaultValue={editing?.TrangThaiHoatDong === 'TamNgung' ? '' : editing?.MaBan ?? ''} required disabled={busy}>
                  <option value="" disabled>Chọn bàn</option>
                  {details.tables.map(table => <option key={table.MaBan} value={table.MaBan}>{table.TenBan} ({table.MaBan})</option>)}
                </select>
              </label>
              <button type="submit" className="kv-btn kv-primary" disabled={busy}>{editing ? 'Lưu phân công' : 'Thêm phân công'}</button>
              {editing && <button type="button" className="kv-btn" disabled={busy} onClick={() => setEditing(null)}>Hủy</button>}
            </form>
          ) : <p className="kv-alert">Cần có nhân viên phục vụ đã xếp lịch trong ca và bàn để thêm phân công.</p>}
        </>
      )}
    </section>
  );
}


function NewShiftPanel({ staff, error, busy, date, onSave, onAddStaff, onClose }) {
  const heading = useRef(null);
  const shiftForm = useRef(null);
  const [selectedStaff, setSelectedStaff] = useState('');
  const [hireDate, setHireDate] = useState(null);
  const [contactType, setContactType] = useState('SDT');
  const [addedStaff, setAddedStaff] = useState(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function addStaff(event) {
    event.preventDefault();
    const { giaTri, soBanToiDa, ...values } = Object.fromEntries(new FormData(event.currentTarget));
    const person = await onAddStaff({ ...values, soBanToiDa: soBanToiDa === '' ? null : Number(soBanToiDa),
      lienHe: { loai: contactType, giaTri: contactType === 'Email' ? giaTri.trim().toLowerCase() : giaTri.trim() } });
    if (person) {
      setSelectedStaff(person.MaNV);
      setAddedStaff(person);
      setHireDate(null);
    }
  }

  return (
    <section className="kv-card report-assignments" aria-labelledby="new-shift-title" aria-busy={busy}>
      <div className="report-assignment-heading">
        <h2 id="new-shift-title" ref={heading} tabIndex={-1}>Tạo ca làm</h2>
        <button type="button" className="kv-btn" disabled={busy} onClick={onClose}>Đóng</button>
      </div>
      {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
      {busy && !staff && <p className="kv-alert" role="status">Đang tải nhân viên phục vụ…</p>}
      {staff && (
        <form ref={shiftForm} aria-label="Tạo ca làm" onSubmit={(event) => {
          event.preventDefault();
          onSave(Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <label className="kv-field">Ngày làm<input name="ngayLam" type="date" defaultValue={date} required disabled={busy} /></label>
          <label className="kv-field">Giờ bắt đầu<input name="gioBatDau" type="time" required disabled={busy} /></label>
          <label className="kv-field">Giờ kết thúc<input name="gioKetThuc" type="time" required disabled={busy} /></label>
          <label className="kv-field">Nhân viên phục vụ
            <select name="maNV" value={selectedStaff} onChange={(event) => setSelectedStaff(event.target.value)}
              required disabled={busy || staff.length === 0}>
              <option value="" disabled>Chọn nhân viên</option>
              {staff.map(person => <option key={person.MaNV} value={person.MaNV}>{person.HoTen} ({person.MaNV})</option>)}
            </select>
          </label>
          <button type="submit" className="kv-btn kv-primary" disabled={busy || staff.length === 0 || hireDate !== null}>Tạo ca và phân công</button>
          <button type="button" className="kv-btn" disabled={busy} aria-expanded={hireDate !== null}
            onClick={() => { setAddedStaff(null); setContactType('SDT'); setHireDate(shiftForm.current.elements.ngayLam.value); }}>Thêm nhân viên</button>
        </form>
      )}
      {staff?.length === 0 && <p className="kv-alert">Chưa có nhân viên phục vụ. Hãy thêm nhân viên để xếp ca.</p>}
      {addedStaff && <p className="kv-alert" role="status">Đã thêm {addedStaff.HoTen} ({addedStaff.MaNV}).</p>}
      {hireDate !== null && (
        <form aria-label="Thêm nhân viên phục vụ" onSubmit={addStaff}>
          <label className="kv-field">Mã nhân viên<input name="maNV" placeholder="NV03" maxLength={30} required disabled={busy} /></label>
          <label className="kv-field">Họ và tên<input name="hoTen" maxLength={200} required disabled={busy} /></label>
          <label className="kv-field">Ngày vào làm<input name="ngayVaoLam" type="date" defaultValue={hireDate} required disabled={busy} /></label>
          <label className="kv-field">Loại liên hệ<select value={contactType} onChange={event => setContactType(event.target.value)} disabled={busy}>
            <option value="SDT">Số điện thoại</option><option value="Email">Email</option>
          </select></label>
          <label className="kv-field">{contactType === 'Email' ? 'Email' : 'Số điện thoại'}
            <input key={contactType} name="giaTri" type={contactType === 'Email' ? 'email' : 'tel'}
              maxLength={contactType === 'Email' ? 254 : 20} pattern={contactType === 'SDT' ? '\\+?[0-9]{8,19}' : undefined}
              required disabled={busy} />
          </label>
          <label className="kv-field">Số bàn tối đa mỗi ca
            <input name="soBanToiDa" type="number" min="0" max="2147483647" step="1" placeholder="Không giới hạn" disabled={busy} />
          </label>
          <button type="submit" className="kv-btn kv-primary" disabled={busy}>Lưu nhân viên</button>
          <button type="button" className="kv-btn" disabled={busy} onClick={() => setHireDate(null)}>Hủy</button>
        </form>
      )}
    </section>
  );
}

export default function ShiftReportPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [quickShifts, setQuickShifts] = useState(null);
  const [newShift, setNewShift] = useState(false);
  const [shiftStaff, setShiftStaff] = useState(null);
  const quickHeading = useRef(null);


  const [selected, setSelected] = useState(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [details, setDetails] = useState(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailMessage, setDetailMessage] = useState('');

  useEffect(() => {
    if (quickShifts) quickHeading.current?.focus();
  }, [quickShifts]);

  async function openShift(row, quick = false, message = '') {
    setNewShift(false);
    if (!quick) setQuickShifts(null);
    setSelected(row);
    setDetailVersion(version => version + 1);
    setDetails(null);
    setDetailError('');
    setDetailMessage(message);
    setDetailBusy(true);
    try {
      setDetails(await fetchShiftAssignments(row.MaCa));
    } catch (requestError) {
      setDetailError(requestError.message);
    } finally {
      setDetailBusy(false);
    }
  }


  async function openNewShift() {
    setSelected(null);
    setQuickShifts(null);
    setError(null);
    setNewShift(true);
    setShiftStaff(null);
    setDetailError('');
    setDetailBusy(true);
    try {
      setShiftStaff(await fetchShiftStaff());
    } catch (requestError) {
      setDetailError(requestError.message);
    } finally {
      setDetailBusy(false);
    }
  }

  async function addNewShiftStaff(values) {
    setDetailError('');
    setDetailBusy(true);
    try {
      const person = await createShiftStaff(values);
      setShiftStaff(current => [...current, person].sort((a, b) =>
        a.HoTen.localeCompare(b.HoTen, 'vi') || a.MaNV.localeCompare(b.MaNV, 'vi')));
      return person;
    } catch (requestError) {
      setDetailError(requestError.message);
      return null;
    } finally {
      setDetailBusy(false);
    }
  }

  async function saveNewShift(values) {
    setDetailError('');
    setDetailBusy(true);
    let row;
    try {
      row = await createShift(values);
    } catch (requestError) {
      setDetailError(requestError.message);
      setDetailBusy(false);
      return;
    }

    const inRange = from && to && from <= row.NgayLam && row.NgayLam <= to;
    const rangeFrom = inRange ? from : row.NgayLam;
    const rangeTo = inRange ? to : row.NgayLam;
    setFrom(rangeFrom);
    setTo(rangeTo);
    setError(null);
    try {
      const report = await fetchShiftReport(rangeFrom, rangeTo);
      setResult({ ...report, from: rangeFrom, to: rangeTo });
    } catch (requestError) {
      setResult(null);
      setError(requestError);
    }
    await openShift(row, false, 'Đã tạo ca làm. Chọn bàn để thêm phân công.');
  }

  async function saveAssignment(shift, values, editing) {
    setDetailBusy(true);
    setDetailError('');
    setDetailMessage('');
    let saved = false;
    try {
      await saveShiftAssignment(shift, values, editing);
      saved = true;
      setDetailMessage(editing ? 'Đã lưu phân công.' : 'Đã thêm phân công.');

      setDetails(await fetchShiftAssignments(shift));
      if (result) {
        const report = await fetchShiftReport(result.from, result.to);
        setResult({ ...result, ...report });
      }
    } catch (requestError) {
      setDetailError(saved ? 'Hãy mở lại chi tiết hoặc xem lại báo cáo để tải dữ liệu mới.' : requestError.message);
    } finally {
      setDetailBusy(false);
    }
    return saved;
  }

  async function loadRange(quick = false, start = from, end = to) {
    setFrom(start);
    setTo(end);
    setNewShift(false);
    if (!quick) setResult(null);
    setQuickShifts(null);
    setSelected(null);
    setError(null);
    setLoading(true);
    try {
      const report = await fetchShiftReport(start, end);
      if (quick) setQuickShifts(report);
      else setResult({ ...report, from: start, to: end });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  function clearDates() {
    setFrom(''); setTo(''); setResult(null); setError(null);
    setQuickShifts(null); setSelected(null);
  }

  const rows = result?.data ?? [];
  const sum = key => rows.reduce((total, row) => total + Number(row[key]), 0);
  const assigned = rows.filter(row => row.TinhTrang === 'Đã phân công').length;
  const filtered = rows.filter(row => (!status || row.TinhTrang === status) && normalizeSearch(row.MaCa).includes(normalizeSearch(search)));
  const metrics = [
    { label: 'Tổng số ca', value: count.format(rows.length), icon: 'report' },
    { label: 'Ca đã phân công', value: count.format(assigned), icon: 'filter' },
    { label: 'Tổng lượt NV phục vụ', value: count.format(sum('SoNhanVienPhucVu')), icon: 'layers' },
    { label: 'Tổng lượt phân công bàn', value: count.format(sum('SoLuotPhanCong')), icon: 'menu' },
  ];

  return (
    <section className="kv-shell shift-report" aria-labelledby="shift-report-title">
      <header className="kv-page-head">
        <h1 id="shift-report-title">Tổng hợp phân công theo ca</h1>
        <p>Tra cứu nhân viên phục vụ và số bàn được phân công theo khoảng ngày.</p>
      </header>
      <div className="kv-split">
        <FilterSidebar label="Bộ lọc báo cáo" mobileLabel="Khoảng ngày và bộ lọc" defaultOpen>
          <form className="kv-fields" aria-label="Khoảng ngày báo cáo" onSubmit={event => { event.preventDefault(); loadRange(); }}>
            <h3>Khoảng ngày</h3>
            <label className="kv-field">Từ ngày<input type="date" value={from} disabled={loading || detailBusy} onChange={event => setFrom(event.target.value)} /></label>
            <label className="kv-field">Đến ngày<input type="date" value={to} disabled={loading || detailBusy} onChange={event => setTo(event.target.value)} /></label>
            <button className="kv-btn kv-primary" type="submit" disabled={loading || detailBusy}><Icon name="report" />Xem báo cáo</button>
          </form>
          <div className="kv-fields">
            <h3>Chọn nhanh</h3>
            <ActionButton disabled={loading || detailBusy} onClick={() => loadRange(false, '2026-11-13', '2026-11-13')}>Ngày mẫu 13/11/2026</ActionButton>
            <ActionButton disabled={loading || detailBusy} onClick={() => loadRange(false, '2026-11-01', '2026-11-30')}>Tháng 11/2026</ActionButton>
            <ActionButton disabled={loading || detailBusy || (!from && !to && !result && !error)} icon="close" onClick={clearDates}>Xóa khoảng ngày</ActionButton>
          </div>
          <fieldset>
            <legend>Lọc tình trạng</legend>
            {statuses.map(value => <label key={value} className="kv-check">
              <input type="radio" name="shift-status" checked={status === value} onChange={() => setStatus(value)} />{value || 'Tất cả'}
            </label>)}
          </fieldset>
          <div className="kv-fields">
            <h3>Phân công</h3>
            <ActionButton icon="plus" disabled={loading || detailBusy} aria-expanded={Boolean(quickShifts)}
              onClick={() => loadRange(true)}>Thêm phân công</ActionButton>
            <ActionButton icon="menu" disabled={loading || detailBusy} aria-expanded={newShift} onClick={openNewShift}>Tạo ca làm</ActionButton>
          </div>
        </FilterSidebar>

        <div className="kv-main">
      {newShift && (
        <NewShiftPanel staff={shiftStaff} busy={detailBusy} error={detailError} date={from}
          onSave={saveNewShift} onAddStaff={addNewShiftStaff} onClose={() => setNewShift(false)} />
      )}

      {quickShifts && (
        <section className="kv-card report-assignments" aria-labelledby="quick-assignment-title">
          <div className="report-assignment-heading">
            <h2 id="quick-assignment-title" ref={quickHeading} tabIndex={-1}>Thêm phân công</h2>
            <button type="button" className="kv-btn" disabled={detailBusy}
              onClick={() => { setQuickShifts(null); setSelected(null); }}>Đóng</button>
          </div>
          {quickShifts.data.length ? (
            <label className="kv-field report-shift-picker">Ca làm
              <select name="caPhanCong" value={selected?.MaCa ?? ''} disabled={detailBusy} onChange={(event) => {
                const row = quickShifts.data.find(shift => shift.MaCa === event.target.value);
                if (row) openShift(row, true);
              }}>
                <option value="" disabled>Chọn ca làm</option>
                {quickShifts.data.map(row => (
                  <option value={row.MaCa} key={row.MaCa}>
                    {formatDate(row.NgayLam)} · {row.GioBatDau.slice(0, 5)}–{row.GioKetThuc.slice(0, 5)} · {row.MaCa}
                  </option>
                ))}
              </select>
            </label>
          ) : <p className="kv-alert">{quickShifts.message ?? 'Không có ca làm trong khoảng ngày đã chọn.'}</p>}
          {selected && (
            <AssignmentPanel key={detailVersion} row={selected} details={details} busy={detailBusy}
              error={detailError} message={detailMessage} onSave={saveAssignment} quick />
          )}
        </section>
      )}



        <section className="kv-main" aria-label="Kết quả báo cáo" aria-busy={loading}>
          {loading && <div className="kv-card kv-empty" role="status">Đang tải báo cáo…</div>}
          {error && <p className="kv-alert kv-error" role="alert">{error.message}{error.code != null && ` (Mã lỗi ${error.code})`}</p>}
          {!loading && !error && !result && (
            <div className="kv-card kv-empty"><Icon name="report" /><strong>Chưa có báo cáo</strong><p>Chọn khoảng ngày hoặc dùng ngày mẫu để xem các ca làm.</p></div>
          )}
          {result && (
            <>
              <KpiGrid items={metrics} />
              <div className="kv-card kv-table-card">
                <div className="kv-toolbar">
                  <h2>{formatDate(result.from)} – {formatDate(result.to)}</h2>
                  <SearchField label="Theo mã ca…" value={search} onChange={setSearch} />
                  <ActionButton icon="download" disabled={!filtered.length} onClick={() => exportCsv('phan-cong-theo-ca.csv', columns, filtered)}>Xuất CSV</ActionButton>
                </div>
                {filtered.length > 0 ? (
                  <div className="kv-scroll" tabIndex={0} role="region" aria-label="Bảng phân công theo ca">
                    <table className="kv-table shift-report-table" aria-label="Kết quả phân công">
                      <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}<th scope="col">Thao tác</th></tr></thead>
                      <tbody>
                        {filtered.map(row => (
                          <tr key={row.MaCa}>
                            <th scope="row"><code className="kv-code">{row.MaCa}</code></th>
                            {columns.slice(1).map(([key]) => (
                              <td key={key}>{key === 'NgayLam' ? formatDate(row[key]) : key === 'TinhTrang'
                                ? <StatusBadge active={row[key] === 'Đã phân công'}>{row[key]}</StatusBadge> : row[key]}</td>
                            ))}
                            <td><ActionButton icon="edit" disabled={loading || detailBusy} aria-label={`Chỉnh phân công ca ${row.MaCa}`}
                              aria-expanded={!quickShifts && selected?.MaCa === row.MaCa} onClick={() => openShift(row)}>Chỉnh phân công</ActionButton></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="kv-empty" role="status">{rows.length ? 'Không có ca phù hợp với bộ lọc.' : result.message ?? 'Không có ca làm trong khoảng ngày đã chọn.'}</p>}
              </div>
            </>
          )}
        </section>

      {selected && !quickShifts && (
        <AssignmentPanel key={detailVersion} row={selected} details={details} busy={detailBusy}
          error={detailError} message={detailMessage} onSave={saveAssignment} onClose={() => setSelected(null)} />
      )}

        </div>
      </div>
    </section>
  );
}
