import { useEffect, useRef, useState } from 'react';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import StockDialog from '../components/StockDialog.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatVnd } from '../utils/formatMoney.js';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import { stock } from '../services/khoHang.js';
import { Options, displayDateTime, showError, voucherKinds } from './HangHoaPage.jsx';
import './stock.css';

const { XuatBan, ...manualKinds } = voucherKinds;
const states = { Nhap: 'Nháp', DaGhiSo: 'Đã ghi sổ', DaHuy: 'Đã hủy' };
const abs = value => value?.replace(/^-/, '') ?? '';

function VoucherEditor({ row, original, staff, goods, actor, onClose, onSaved }) {
  const [kind,setKind] = useState(row?.LoaiPhieu ?? 'NhapHang');
  const nextId = useRef(row?.lines.length ?? 1);
  const [lines,setLines] = useState(() => row?.lines.map((line,id) => ({...line,id})) ?? [{ id:0 }]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function save(form) {
    const fields = new FormData(form);
    const data = Object.fromEntries(fields);
    const payload = {
      maPhieuKho: data.maPhieuKho,
      loaiPhieu: kind,
      nguoiLap: data.nguoiLap,
      maPhieuGoc: data.maPhieuGoc.trim() || null,
      lyDo: data.lyDo.trim() || null,
      doiTac: data.doiTac.trim() || null,
      lines: lines.map(({id}) => ({
        maHangHoa: fields.get('maHangHoa-' + id), soLuong: fields.get('soLuong-' + id), donGiaNhap: fields.get('donGia-' + id),
      })),
    };
    setBusy(true);setError('');
    try { await stock.saveVoucher(payload, row?.MaPhieuKho); onSaved(); }
    catch (error) { setError(showError(error)); }
    finally { setBusy(false); }
  }
  const creators = staff.filter(person => person.duocLapPhieuKho);
  return <StockDialog title={row ? 'Sửa phiếu nháp' : 'Lập phiếu kho'} busy={busy} error={error} onClose={onClose} onSave={save}>
    <fieldset className="kv-fields stock-form" disabled={busy}>
      <label className="kv-field">Mã phiếu<input name="maPhieuKho" required maxLength={30} readOnly={!!row} defaultValue={row?.MaPhieuKho} /></label>
      <label className="kv-field">Loại phiếu<select value={kind} onChange={e => setKind(e.target.value)}><Options values={manualKinds} /></select></label>
      <label className="kv-field">Người lập<select name="nguoiLap" required defaultValue={row?.NguoiLap ?? (actor?.duocLapPhieuKho ? actor.maNV : '')}>
        <option value="" disabled>Chọn người lập</option>{creators.map(person => <option value={person.maNV} key={person.maNV}>{person.hoTen}</option>)}
      </select></label>
      <label className="kv-field">Phiếu gốc<input name="maPhieuGoc" maxLength={30} defaultValue={row?.MaPhieuGoc ?? original ?? ''} /></label>
      <label className="kv-field">Đối tác giao nhận<input name="doiTac" maxLength={200} defaultValue={row?.DoiTacGiaoNhan ?? ''} /></label>
      <label className="kv-field">Lý do<input name="lyDo" maxLength={2000} defaultValue={row?.LyDo ?? ''} /></label>
    </fieldset>
    <fieldset className="kv-fields" disabled={busy}>
      <legend>Chi tiết hàng hóa</legend>
      {lines.map((line,index) => <div className="stock-line" key={line.id}>
        <h3>Dòng {index+1}</h3>
        <div className="stock-form">
          <label className="kv-field">Hàng hóa<select name={'maHangHoa-'+line.id} required defaultValue={line.MaHangHoa ?? ''}>
            <option value="" disabled>Chọn hàng hóa</option>{goods.map(row => <option value={row.MaHangHoa} key={row.MaHangHoa}>{row.TenHangHoa} ({row.DonViTinh})</option>)}
          </select></label>
          <label className="kv-field">{kind === 'KiemKe' ? 'Số lượng đếm thực tế' : 'Số lượng'}
            <input name={'soLuong-'+line.id} type="number" required min={kind === 'KiemKe' ? '0' : '0.000001'} step="0.000001"
              defaultValue={abs(line.SoLuongThucTe ?? line.BienDongSoLuong)} />
          </label>
          {kind === 'NhapHang' && <label className="kv-field">Đơn giá nhập<input name={'donGia-'+line.id} type="number" required min="0" step="0.01" defaultValue={line.DonGiaNhap ?? ''} /></label>}
        </div>
        <div><ActionButton disabled={lines.length === 1} onClick={() => setLines(values => values.filter(row => row.id !== line.id))}>Bỏ dòng {index+1}</ActionButton></div>
      </div>)}
      <div><ActionButton icon="plus" disabled={lines.length >= 300} onClick={() => {
        const id = nextId.current++;
        setLines(values => [...values,{id}]);
      }}>Thêm dòng</ActionButton></div>
    </fieldset>
  </StockDialog>;
}

function VoucherDetail({ row, staff, actor, onEdit, onChanged, onReconcile }) {
  const [data,setData] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [cancel,setCancel] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    stock.detail(row.MaPhieuKho,ctrl.signal).then(setData).catch(error => {
      if (!ctrl.signal.aborted) setError(showError(error));
    });
    return () => ctrl.abort();
  }, [row.MaPhieuKho]);

  async function run(task) {
    setBusy(true);setError('');
    try { await task();setCancel(false);onChanged(); }
    catch (error) { setError(showError(error)); }
    finally { setBusy(false); }
  }

  const approvers = staff.filter(person => person.duocDuyetKho && person.maNV !== row.NguoiLap);
  return <section className="kv-card stock-detail" aria-label={'Phiếu ' + row.MaPhieuKho}>
    <h2>{row.MaPhieuKho} · {voucherKinds[row.LoaiPhieu]}</h2>
    {error && !cancel && <p className="kv-alert kv-error" role="alert">{error}</p>}
    {data ? <>
      <p>{states[row.TrangThaiPhieu]} · Người lập {data.NguoiLap ?? 'Hệ thống'}{data.NguoiDuyet && ' · Người duyệt ' + data.NguoiDuyet}</p>
      {data.MaPhieuGoc && <p>Phiếu gốc {data.MaPhieuGoc}</p>}
      {data.LyDo && <p>{data.LyDo}</p>}
      {data.DoiTacGiaoNhan && <p>Đối tác giao nhận {data.DoiTacGiaoNhan}</p>}
      <div className="kv-scroll"><table className="kv-table stock-subtable">
        <thead><tr><th>Hàng hóa</th><th>Biến động</th><th>Tồn trước kiểm kê</th><th>Đếm thực tế</th><th>Đơn giá nhập</th></tr></thead>
        <tbody>{data.lines.map(line => <tr key={line.MaHangHoa}><th scope="row">{line.TenHangHoa}</th>
          <td>{line.BienDongSoLuong} {line.DonViTinh}</td><td>{line.TonTruocGhiSo ?? '—'}</td><td>{line.SoLuongThucTe ?? '—'}</td><td>{formatVnd(line.DonGiaNhap)}</td></tr>)}</tbody>
      </table></div>
      {data.TrangThaiPhieu === 'DaGhiSo' && data.LoaiPhieu !== 'XuatBan' && staff.some(person=>person.duocLapPhieuKho) &&
        <ActionButton onClick={()=>onReconcile(data.MaPhieuKho)}>Lập phiếu đối chiếu</ActionButton>}
      {data.TrangThaiPhieu === 'Nhap' && <div className="kv-toolbar">
        <ActionButton icon="edit" disabled={busy} onClick={() => onEdit(data)}>Sửa phiếu</ActionButton>
        <ActionButton disabled={busy} onClick={() => {setError('');setCancel(true);}}>Hủy phiếu</ActionButton>
        {approvers.length > 0 && <form className="kv-toolbar" onSubmit={event => {
          event.preventDefault(); const by = new FormData(event.currentTarget).get('nguoiDuyet');
          run(() => stock.post(row.MaPhieuKho,by));
        }}>
          <label className="kv-field">Người duyệt<select name="nguoiDuyet" required
            defaultValue={approvers.some(p => p.maNV === actor?.maNV) ? actor.maNV : ''} disabled={busy}>
            <option value="" disabled>Chọn quản lý khác người lập</option>{approvers.map(p => <option key={p.maNV} value={p.maNV}>{p.hoTen}</option>)}
          </select></label>
          <button className="kv-btn kv-primary" type="submit" disabled={busy}>Duyệt &amp; Ghi sổ</button>
        </form>}
      </div>}
    </> : !error && <p role="status">Đang tải phiếu…</p>}
    {cancel && <ConfirmDialog title="Hủy phiếu kho" confirmLabel="Hủy phiếu" busy={busy} error={error}
      onConfirm={() => run(() => stock.cancel(row.MaPhieuKho))} onCancel={() => {setCancel(false);setError('');}}>
      Hủy phiếu nháp {row.MaPhieuKho}?
    </ConfirmDialog>}
  </section>;
}

export default function PhieuKhoPage({ actor }) {
  const [rows,setRows] = useState([]);
  const [goods,setGoods] = useState([]);
  const [staff,setStaff] = useState([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(true);
  const [revision,reload] = useState(0);
  const [kind,setKind] = useState('');
  const [state,setState] = useState('');
  const [search,setSearch] = useState('');
  const [selected,setSelected] = useState('');
  const [editor,setEditor] = useState(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);setError('');
    Promise.all([stock.vouchers(ctrl.signal),stock.goods('',ctrl.signal),stock.staff(ctrl.signal)]).then(([rows,goods,staff]) => {
      if (!ctrl.signal.aborted) {setRows(rows);setGoods(goods);setStaff(staff);}
    }).catch(error => {
      if (!ctrl.signal.aborted) setError(showError(error));
    }).finally(() => {if (!ctrl.signal.aborted) setBusy(false);});
    return () => ctrl.abort();
  }, [revision]);

  const filtered = rows.filter(row => (!kind || row.LoaiPhieu === kind) && (!state || row.TrangThaiPhieu === state) &&
    normalizeSearch([row.MaPhieuKho,row.DoiTacGiaoNhan].filter(Boolean).join(' ')).includes(normalizeSearch(search)));
  const { visible,bar } = usePagination(filtered,JSON.stringify([search,kind,state]));
  const active = visible.find(row => row.MaPhieuKho === selected);
  return <section className="kv-shell">
    <header className="kv-page-head"><h1>Phiếu kho</h1></header>
    <div className="kv-split">
      <FilterSidebar label="Bộ lọc phiếu kho">
        <label className="kv-field">Loại phiếu<select value={kind} onChange={e => setKind(e.target.value)}><Options values={voucherKinds} first="Tất cả" /></select></label>
        <label className="kv-field">Trạng thái<select value={state} onChange={e => setState(e.target.value)}><Options values={states} first="Tất cả" /></select></label>
      </FilterSidebar>
      <div className="kv-main">
        {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
        <div className="kv-card kv-table-card" aria-busy={busy}>
          <div className="kv-toolbar">
            <SearchField label="Theo mã phiếu hoặc đối tác…" value={search} onChange={setSearch} />
            <ActionButton primary icon="plus" disabled={busy || !staff.some(person => person.duocLapPhieuKho)} onClick={() => setEditor({})}>Lập phiếu kho</ActionButton>
            <ActionButton icon="reload" disabled={busy} onClick={() => reload(value=>value+1)}>Tải lại</ActionButton>
          </div>
          <div className="kv-scroll" tabIndex={0} role="region" aria-label="Danh sách phiếu kho"><table className="kv-table stock-table">
            <thead><tr>{['Mã phiếu','Loại phiếu','Trạng thái','Ngày lập','Ghi sổ','Thao tác'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{visible.map(row => <tr key={row.MaPhieuKho}><th scope="row">{row.MaPhieuKho}</th><td>{voucherKinds[row.LoaiPhieu]}</td>
              <td><StatusBadge active={row.TrangThaiPhieu==='DaGhiSo'} inactiveWarning={row.TrangThaiPhieu==='Nhap'} danger={row.TrangThaiPhieu==='DaHuy'}>{states[row.TrangThaiPhieu]}</StatusBadge></td><td>{displayDateTime(row.ThoiDiemLap)}</td><td>{displayDateTime(row.ThoiDiemGhiSo)}</td>
              <td><ActionButton aria-expanded={selected===row.MaPhieuKho} onClick={() => setSelected(selected===row.MaPhieuKho ? '' : row.MaPhieuKho)}>Chi tiết</ActionButton></td>
            </tr>)}</tbody>
          </table></div>
          {!visible.length && <p className="kv-empty" role="status">{busy ? 'Đang tải…' : 'Không có phiếu phù hợp.'}</p>}
          <PaginationBar {...bar} />
        </div>
        {active && !busy && <VoucherDetail key={active.MaPhieuKho + revision} row={active} staff={staff} actor={actor}
          onEdit={row=>setEditor({ row })} onReconcile={original=>setEditor({ original })} onChanged={()=>reload(value=>value+1)} />}
      </div>
    </div>
    {editor && <VoucherEditor row={editor.row} original={editor.original} staff={staff} goods={goods} actor={actor}
      onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);reload(value=>value+1);}} />}
  </section>;
}
