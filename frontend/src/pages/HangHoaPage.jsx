import { useEffect, useState } from 'react';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import StockDialog from '../components/StockDialog.jsx';
import { stock } from '../services/khoHang.js';
import './stock.css';

export const kinds = { NguyenLieu: 'Nguyên liệu', HangBanSan: 'Hàng bán sẵn', CongCu: 'Công cụ' };
export const availability = { DangSuDung: 'Đang sử dụng', NgungSuDung: 'Ngừng sử dụng' };
export const stockLevels = { Low: 'Dưới định mức', Normal: 'Bình thường', High: 'Vượt định mức', Unknown: 'Chưa xác định' };
export const voucherKinds = { NhapHang: 'Nhập hàng', XuatBan: 'Xuất bán', KiemKe: 'Kiểm kho', XuatHuy: 'Xuất hủy', XuatDungNoiBo: 'Xuất dùng nội bộ' };
export const showError = error => error.code == null ? error.message : `${error.message} (Mã lỗi ${error.code})`;
export const displayDateTime = value => value?.replace('T',' ') ?? '—';

export function Options({ values, first }) {
  return <>{first !== undefined && <option value="">{first}</option>}
    {Object.entries(values).map(([key, text]) => <option value={key} key={key}>{text}</option>)}</>;
}

function StockCard({ code, when }) {
  const [rows,setRows] = useState(null);
  const [error,setError] = useState(null);
  useEffect(() => {
    const ctrl = new AbortController();
    stock.ledger(code, when, ctrl.signal).then(setRows).catch(error => {
      if (!ctrl.signal.aborted) setError(showError(error));
    });
    return () => ctrl.abort();
  }, [code, when]);
  if (error) return <p role="alert" className="kv-alert kv-error">{error}</p>;
  if (!rows) return <p role="status">Đang tải thẻ kho…</p>;
  if (!rows.length) return <p>Chưa có chứng từ đã ghi sổ tại mốc này.</p>;
  return <div className="kv-scroll" tabIndex={0} role="region" aria-label="Thẻ kho">
    <table className="kv-table stock-subtable"><thead><tr>
      {['Chứng từ','Loại phiếu','Ghi sổ','Đơn giá nhập','Biến động','Tồn cuối'].map(text => <th scope="col" key={text}>{text}</th>)}
    </tr></thead><tbody>{rows.map(row => <tr key={row.MaPhieuKho}>
      <th scope="row">{row.MaPhieuKho}</th><td>{voucherKinds[row.LoaiPhieu]}</td><td>{displayDateTime(row.ThoiDiemGhiSo)}</td>
      <td>{row.DonGiaNhap ?? '—'}</td><td>{row.BienDongSoLuong}</td><td>{row.TonCuoi}</td>
    </tr>)}</tbody></table>
  </div>;
}

function GoodEditor({ row, onClose, onSaved }) {
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  async function save(form) {
    const fields = Object.fromEntries(new FormData(form));
    setSaving(true);setError('');
    try {
      await stock.saveGood({ ...fields, tonToiDa: fields.tonToiDa || null, viTri: fields.viTri || null }, row?.MaHangHoa);
      onSaved();
    } catch (error) { setError(showError(error)); }
    finally { setSaving(false); }
  }
  return <StockDialog title={row ? 'Sửa hàng hóa' : 'Thêm hàng hóa'} busy={saving} error={error} onClose={onClose} onSave={save}>
    <fieldset className="kv-fields stock-form" disabled={saving}>
      <label className="kv-field">Mã hàng<input name="maHangHoa" required maxLength={30} defaultValue={row?.MaHangHoa ?? ''} readOnly={!!row} /></label>
      <label className="kv-field">Tên hàng<input name="tenHangHoa" required maxLength={200} defaultValue={row?.TenHangHoa ?? ''} /></label>
      <label className="kv-field">Loại hàng<select name="loaiHang" defaultValue={row?.LoaiHang ?? 'NguyenLieu'}><Options values={kinds} /></select></label>
      <label className="kv-field">Đơn vị tính<input name="donViTinh" required maxLength={200} defaultValue={row?.DonViTinh ?? ''} /></label>
      <label className="kv-field">Trạng thái<select name="trangThaiSuDung" defaultValue={row?.TrangThaiSuDung ?? 'DangSuDung'}><Options values={availability} /></select></label>
      <label className="kv-field">Vị trí<input name="viTri" maxLength={200} defaultValue={row?.ViTri ?? ''} /></label>
      <label className="kv-field">Tồn tối thiểu<input name="tonToiThieu" type="number" min="0" step="0.000001" defaultValue={row?.TonToiThieu ?? '0'} required /></label>
      <label className="kv-field">Tồn tối đa<input name="tonToiDa" type="number" min="0" step="0.000001" defaultValue={row?.TonToiDa ?? ''} /></label>
    </fieldset>
  </StockDialog>;
}

export default function HangHoaPage() {
  const [rows,setRows] = useState([]);
  const [search,setSearch] = useState('');
  const [kind,setKind] = useState('');
  const [state,setState] = useState('');
  const [level,setLevel] = useState('');
  const [at,setAt] = useState('');
  const [when,setWhen] = useState('');
  const [revision,reload] = useState(0);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [selected,setSelected] = useState('');
  const [tab,setTab] = useState('info');
  const [editor,setEditor] = useState(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);setError('');
    stock.goods(when,ctrl.signal).then(setRows).catch(error => {
      if (!ctrl.signal.aborted) setError(showError(error));
    }).finally(() => { if (!ctrl.signal.aborted) setBusy(false); });
    return () => ctrl.abort();
  }, [when,revision]);

  const filtered = rows.filter(row => (!kind || row.LoaiHang === kind) && (!state || row.TrangThaiSuDung === state) &&
    (!level || row.MucTon === level) && normalizeSearch(row.MaHangHoa + ' ' + row.TenHangHoa).includes(normalizeSearch(search)));
  const { visible,bar } = usePagination(filtered, JSON.stringify([search,kind,state,level]));
  const active = visible.find(row => row.MaHangHoa === selected);

  return <section className="kv-shell">
    <header className="kv-page-head"><h1>Hàng hóa và tồn kho</h1></header>
    <div className="kv-split">
      <FilterSidebar label="Bộ lọc kho">
        <label className="kv-field">Loại hàng<select value={kind} onChange={event => setKind(event.target.value)}><Options values={kinds} first="Tất cả" /></select></label>
        <label className="kv-field">Trạng thái<select value={state} onChange={event => setState(event.target.value)}><Options values={availability} first="Tất cả" /></select></label>
        <label className="kv-field">Mức tồn<select value={level} onChange={event => setLevel(event.target.value)}><Options values={stockLevels} first="Tất cả" /></select></label>
        <form className="kv-fields" onSubmit={event => { event.preventDefault(); setWhen(at); reload(value => value + 1); }}>
          <label className="kv-field">Tồn đến thời điểm<input type="datetime-local" value={at} onChange={event => setAt(event.target.value)} /></label>
          <button className="kv-btn" type="submit" disabled={busy}>Xem tồn</button>
        </form>
      </FilterSidebar>
      <div className="kv-main">
        {error && <p role="alert" className="kv-alert kv-error">{error}</p>}
        <div className="kv-card kv-table-card" aria-busy={busy}>
          <div className="kv-toolbar">
            <SearchField label="Theo mã hoặc tên hàng…" value={search} onChange={setSearch} />
            <ActionButton icon="plus" primary onClick={() => setEditor({})}>Thêm hàng hóa</ActionButton>
            <ActionButton icon="reload" disabled={busy} onClick={() => reload(value => value + 1)}>Tải lại</ActionButton>
          </div>
          <div className="kv-scroll" tabIndex={0} role="region" aria-label="Bảng hàng hóa"><table className="kv-table stock-table">
            <thead><tr>{['Mã hàng','Tên hàng','Loại','Đơn vị','Tồn kho','Mức tồn','Thao tác'].map(text => <th key={text} scope="col">{text}</th>)}</tr></thead>
            <tbody>{visible.map(row => <tr key={row.MaHangHoa}>
              <td>{row.MaHangHoa}</td><th scope="row">{row.TenHangHoa}</th><td>{kinds[row.LoaiHang]}</td>
              <td>{row.DonViTinh}</td><td>{row.Ton ?? '—'}</td><td>{stockLevels[row.MucTon]}</td>
              <td><div className="kv-row-actions">
                <ActionButton aria-expanded={selected === row.MaHangHoa} onClick={() => { setSelected(selected === row.MaHangHoa ? '' : row.MaHangHoa);setTab('info'); }}>Chi tiết</ActionButton>
                <ActionButton icon="edit" onClick={() => setEditor({ row })}>Sửa</ActionButton>
              </div></td>
            </tr>)}</tbody>
          </table></div>
          {!visible.length && <p className="kv-empty" role="status">{busy ? 'Đang tải…' : 'Không có hàng hóa phù hợp.'}</p>}
          <PaginationBar {...bar} />
        </div>
        {active && <section className="kv-card stock-detail" aria-label={active.TenHangHoa}>
          <h2>{active.TenHangHoa}</h2>
          <div className="mon-tab-strip" role="group" aria-label="Thông tin hàng hóa">
            {[['info','Thông tin'],['card','Thẻ kho'],['stock','Tồn kho']].map(([id,label]) => <button key={id}
              type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          {tab === 'card' ? <StockCard key={selected + when + revision} code={selected} when={when} /> :
            tab === 'stock' ? <p>{active.Ton ?? 'Chưa xác định'} {active.DonViTinh} · {stockLevels[active.MucTon]} · {displayDateTime(active.DenThoiDiem)}</p> :
              <p>{availability[active.TrangThaiSuDung]} · Vị trí {active.ViTri || '—'} · Tối thiểu {active.TonToiThieu} · Tối đa {active.TonToiDa ?? '—'}</p>}
        </section>}
      </div>
    </div>
    {editor && <GoodEditor row={editor.row} onClose={() => setEditor(null)} onSaved={() => {setEditor(null);reload(value => value + 1);}} />}
  </section>;
}
