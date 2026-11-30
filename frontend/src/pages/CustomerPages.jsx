import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient.js';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import { formatVnd } from '../utils/formatMoney.js';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import StockDialog from '../components/StockDialog.jsx';
import { Options, showError, displayDateTime } from './HangHoaPage.jsx';

const customersPath = '/khach-hang';
const pointsPath = '/chinh-sach-diem';
const gender = { Nam: 'Nam', Nu: 'Nữ', Khac: 'Khác' };
const status = { Nhap: 'Nháp', KichHoat: 'Kích hoạt', Ngung: 'Ngừng' };

function Records({ title, path, primary, columns, identifier, searchText, Editor, History, commands, customerFilters = false }) {
  const [rows,setRows] = useState([]);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [revision,reload] = useState(0);
  const [search,setSearch] = useState('');
  const [month,setMonth] = useState('');
  const [sex,setSex] = useState('');
  const [minPoints,setMinPoints] = useState('');
  const [editor,setEditor] = useState(null);
  const [selected,setSelected] = useState(null);
  const changed = () => reload(value => value + 1);

  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);setError('');
    apiClient(path+(month?'?thang='+month:''),{ signal:ctrl.signal }).then(setRows).catch(error => {
      if(!ctrl.signal.aborted) setError(showError(error));
    }).finally(() => {if(!ctrl.signal.aborted) setBusy(false);});
    return () => ctrl.abort();
  }, [path,revision,month]);

  const filtered = rows.filter(row => normalizeSearch(searchText(row)).includes(normalizeSearch(search)) &&
    (!sex || row.GioiTinh===sex) && (!minPoints || row.DiemHienCo>=Number(minPoints)));
  const { visible,bar } = usePagination(filtered,JSON.stringify([search,month,sex,minPoints]));
  async function run(task) {
    setBusy(true);setError('');
    try { await task();changed(); }
    catch(error) {setError(showError(error));}
    finally {setBusy(false);}
  }

  const filterPanel = customerFilters && <FilterSidebar label="Bộ lọc khách hàng" defaultOpen><div className="filter-form">
          <label>Tháng sinh nhật<select value={month} onChange={e=>setMonth(e.target.value)}><option value="">Tất cả</option>
            {Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>Tháng {i+1}</option>)}</select></label>
          <label>Giới tính<select value={sex} onChange={e=>setSex(e.target.value)}><option value="">Tất cả</option>
            {Object.entries(gender).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <label>Điểm tối thiểu<input type="number" min="0" step="1" value={minPoints} onChange={e=>setMinPoints(e.target.value)} /></label>
        </div></FilterSidebar>;
  return <section className="kv-shell">
    <header className="kv-page-head"><h1>{title}</h1></header>
    <div className={customerFilters ? "kv-split" : undefined}>
      {filterPanel}
    <div className="kv-main">
      {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
      <div className="kv-card kv-table-card" aria-busy={busy}>
        <div className="kv-toolbar">
          <SearchField label="Tìm trong danh sách…" value={search} onChange={setSearch} />
          <ActionButton icon="plus" primary disabled={busy} onClick={()=>setEditor({})}>{primary}</ActionButton>
          <ActionButton icon="reload" disabled={busy} onClick={changed}>Tải lại</ActionButton>
        </div>

        <div className="kv-scroll" tabIndex={0} role="region" aria-label={title}><table className="kv-table stock-table">
          <thead><tr>{columns.map(([label])=><th scope="col" key={label}>{label}</th>)}<th scope="col">Thao tác</th></tr></thead>
          <tbody>{visible.map(row=><tr key={row[identifier]}>{columns.map(([label,value])=><td key={label}>{value(row)}</td>)}
            <td><div className="kv-row-actions">
              <ActionButton icon="edit" disabled={busy} onClick={()=>setEditor({row})}>Sửa</ActionButton>
              {History && <ActionButton onClick={()=>setSelected(selected===row[identifier]?null:row[identifier])}>Lịch sử</ActionButton>}
              {commands?.(row,run,busy)}
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {!visible.length && <p className="kv-empty">{busy?'Đang tải…':'Không có dữ liệu phù hợp.'}</p>}
        <PaginationBar {...bar} />
      </div>
      {History && selected && <History key={selected} code={selected} />}
    </div>
    </div>
    {editor && <Editor row={editor.row} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);changed();}} />}
  </section>;
}

function useFormSave(path, code, onSaved) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return { busy,error, save: async body => {
    if(busy) return;
    setBusy(true);setError('');
    try { await apiClient(code?path+'/'+encodeURIComponent(code):path,{ method:code?'PUT':'POST',body });onSaved(); }
    catch(error){setError(showError(error));}
    finally{setBusy(false);}
  }};
}

const inputs = {
  info: [
    ['maKH','MaKH','Mã khách hàng','text',30,true],
    ['hoTen','HoTen','Họ tên','text',200,true],
    ['soDienThoai','SoDienThoai','Số điện thoại','tel',20,true],
    ['ngaySinh','NgaySinh','Ngày sinh','date'],
    ['email','Email','Email','email',200],
  ],
  address: [
    ['diaChiChiTiet','DiaChiChiTiet','Địa chỉ chi tiết','text',200],
    ['diaChiTinhThanh','DiaChiTinhThanh','Tỉnh / Thành phố','text',200],
    ['diaChiQuanHuyen','DiaChiQuanHuyen','Quận / Huyện','text',200],
    ['diaChiPhuongXa','DiaChiPhuongXa','Phường / Xã','text',200],
  ],
};

function CustomerEditor({ row,onSaved,onClose }) {
  const form=useFormSave(customersPath,row?.MaKH,onSaved);
  const fields=which=>inputs[which].map(([name,key,label,type,maxLength,required])=>(
    <label className="kv-field" key={name}>{label}<input name={name} type={type} maxLength={maxLength}
      defaultValue={row?.[key]??''} readOnly={!!row&&name==='maKH'} required={required} /></label>
  ));
  return <StockDialog title={row?'Sửa khách hàng':'Thêm khách hàng'} onClose={onClose} busy={form.busy} error={form.error}
    onSave={node=>form.save(Object.fromEntries(new FormData(node)))}>
    <details open><summary>Thông tin cơ bản</summary><fieldset className="kv-fields stock-form" disabled={form.busy}>
      {fields('info')}
      <label className="kv-field">Giới tính<select name="gioiTinh" defaultValue={row?.GioiTinh??''}><Options values={gender} first="Chưa chọn" /></select></label>
    </fieldset></details>
    <details><summary>Địa chỉ</summary><fieldset className="kv-fields stock-form" disabled={form.busy}>{fields('address')}</fieldset></details>
    <details><summary>Ghi chú</summary><label className="kv-field">Ghi chú<textarea name="ghiChu" maxLength={2000} defaultValue={row?.GhiChu??''} disabled={form.busy} /></label></details>
  </StockDialog>;
}

function History({ code }) {
  const [rows,setRows]=useState(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    const ctrl=new AbortController();
    apiClient(customersPath+'/'+encodeURIComponent(code)+'/lich-su',{signal:ctrl.signal}).then(setRows)
      .catch(error=>{if(!ctrl.signal.aborted)setError(showError(error));});
    return ()=>ctrl.abort();
  },[code]);
  return <section className="kv-card stock-detail">
    <h2>Lịch sử khách hàng {code}</h2>
    {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
    {!error && !rows && <p>Đang tải…</p>}
    {rows && (rows.length ? <div className="kv-scroll"><table className="kv-table stock-subtable">
      <thead><tr><th>Đơn hàng</th><th>Ngày lập</th><th>Trạng thái</th><th>Đã thanh toán</th><th>Điểm cộng</th><th>Điểm dùng</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.MaDonHang}><th scope="row">{row.MaDonHang}</th><td>{displayDateTime(row.ThoiDiemTao)}</td>
        <td>{{DangPhucVu:'Đang phục vụ',DaThanhToan:'Đã thanh toán',DaHuy:'Đã hủy'}[row.TrangThaiDonHang]}</td><td>{row.SoTienThanhToan??'—'}</td>
        <td>{row.DiemDuocCong}</td><td>{row.DiemSuDung}</td></tr>)}</tbody></table></div>:<p>Khách hàng chưa có đơn.</p>)}
  </section>;
}

export function KhachHangPage() {
  return <Records title="Khách hàng" path={customersPath} primary="Thêm khách hàng" identifier="MaKH"
    searchText={row=>[row.MaKH,row.HoTen,row.SoDienThoai].join(' ')} Editor={CustomerEditor} History={History} customerFilters
    columns={ [['Mã',row=>row.MaKH],['Họ tên',row=>row.HoTen],['Điện thoại',row=>row.SoDienThoai],['Điểm',row=>row.DiemHienCo],
      ['Số đơn',row=>row.SoDon],['Chi tiêu',row=>formatVnd(row.ChiTieu)]] } />;
}

function PolicyEditor({ row,onClose,onSaved }) {
  const form=useFormSave(pointsPath,row?.MaChinhSachDiem,onSaved);
  const [usePoints,setUsePoints]=useState(Number(row?.TyLeSuDungToiDa)>0);
  return <StockDialog title={row?'Sửa chính sách điểm':'Tạo chính sách điểm'} busy={form.busy} error={form.error} onClose={onClose}
    onSave={node => {const fields=Object.fromEntries(new FormData(node));form.save({...fields,tyLe:usePoints?fields.tyLe:'0'});}}>
    <p className="kv-muted">10.000 đồng được cộng 1 điểm · 1 điểm đổi được 500 đồng</p>
    <fieldset className="kv-fields" disabled={form.busy}>
      <label className="kv-field">Mã chính sách<input name="maCSD" required maxLength={30} defaultValue={row?.MaChinhSachDiem} readOnly={!!row} /></label>
      <label className="kv-field">Hiệu lực từ<input type="datetime-local" step="1" name="tuNgay" required defaultValue={row?.TuNgay} /></label>
      <label className="kv-field">Hết hiệu lực lúc<input type="datetime-local" step="1" name="denNgay" required defaultValue={row?.DenNgay} /></label>
      <label className="kv-check"><input type="checkbox" checked={usePoints} onChange={event=>setUsePoints(event.target.checked)} />Cho phép thanh toán bằng điểm</label>
      {usePoints && <label className="kv-field">Tỷ lệ sử dụng tối đa (0–1)
        <input name="tyLe" type="number" min="0.0001" max="1" step="0.0001" required defaultValue={Number(row?.TyLeSuDungToiDa)>0?row.TyLeSuDungToiDa:'0.25'} />
      </label>}
    </fieldset>
  </StockDialog>;
}

export function TichDiemPage() {
  return <Records title="Chính sách tích điểm" path={pointsPath} primary="Tạo chính sách" identifier="MaChinhSachDiem" searchText={row=>row.MaChinhSachDiem}
    Editor={PolicyEditor} columns={ [['Mã',row=>row.MaChinhSachDiem],['Từ lúc',row=>displayDateTime(row.TuNgay)],
      ['Đến lúc',row=>displayDateTime(row.DenNgay)],['Tỷ lệ dùng điểm',row=>new Intl.NumberFormat('vi-VN',{style:'percent',maximumFractionDigits:2}).format(Number(row.TyLeSuDungToiDa))],
      ['Trạng thái',row=>status[row.TrangThai]]] }
    commands={(row,run,busy)=><ActionButton disabled={busy} onClick={()=>run(()=>apiClient(pointsPath+'/'+encodeURIComponent(row.MaChinhSachDiem)+'/trang-thai',{
      method:'PATCH',body:{trangThai:row.TrangThai==='KichHoat'?'Ngung':'KichHoat'},
    }))}>{row.TrangThai==='KichHoat'?'Ngừng':'Kích hoạt'}</ActionButton>} />;
}
