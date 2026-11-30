import { useEffect, useState } from 'react';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import StockDialog from '../components/StockDialog.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatVnd } from '../utils/formatMoney.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { Options, showError } from './HangHoaPage.jsx';
import { apiClient } from '../services/apiClient.js';
import './stock.css';

const employee='/nhan-vien';
const shift='/lich-ca';
const roles={phucVu:'Phục vụ',thuNgan:'Thu ngân',quanLy:'Quản lý'};
const states={DangLam:'Đang làm',DaNghi:'Đã nghỉ'};
const actions={duocLapPhieuKho:'Lập phiếu kho',duocDuyetKho:'Duyệt kho',duocHuyHoaDon:'Hủy hóa đơn'};
const dataOf=form=>Object.fromEntries(new FormData(form));
const send=(path,body,method='POST')=>apiClient(path,{method,body});
const dateLabel=day=>day.split('-').reverse().join('/');
const addDays=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);

function useRows(path,empty){
  const [data,setData]=useState(empty);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [rev,setRev]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();
    setBusy(true);setError('');
    apiClient(path,{signal:ctrl.signal}).then(rows=>{if(!ctrl.signal.aborted)setData(rows);})
      .catch(error=>{if(!ctrl.signal.aborted)setError(showError(error));}).finally(()=>{if(!ctrl.signal.aborted)setBusy(false);});
    return ()=>ctrl.abort();
  },[path,rev]);
  return {data,busy,error,reload:()=>setRev(v=>v+1)};
}
function useEditorState(onSuccess){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function run(task){
    if(busy)return;
    setBusy(true);setError('');
    try{await task();onSuccess();}catch(error){setError(showError(error));}finally{setBusy(false);}
  }
  return {busy,error,run};
}
const controls=[['hoTen','Họ tên','HoTen'],['ngayVaoLam','Ngày vào làm','NgayVaoLam','date'],['ngayNghiViec','Ngày nghỉ','NgayNghiViec','date'],
  ['soGioLam','Số giờ làm','SoGioLam','number','0'],['luongCoSo','Lương cơ sở','LuongCoSo','number','0'],['heSoLuong','Hệ số lương','HeSoLuong','number','1'],
  ['soBanToiDa','Số bàn tối đa','SoBanPhuTrachToiDa','number']];

function EmployeeForm({row,onClose,onSaved}){
  const form=useEditorState(onSaved);
  const [contacts,setContacts]=useState(()=>row?.LienHe.length?row.LienHe.map((x,i)=>({...x,key:i})):[{key:0}]);
  const [key,setKey]=useState(contacts.length);
  function save(node){
    const b=dataOf(node);
    const flags=Object.fromEntries([...Object.keys(roles),...Object.keys(actions)].map(code=>[code,b[code]==='on']));
    const lienHe=contacts.map(c=>({loai:b['kind-'+c.key],giaTri:b['value-'+c.key].trim()})).filter(c=>c.giaTri);
    const payload={...b,...flags,lienHe,ngayNghiViec:b.ngayNghiViec||null,soBanToiDa:b.soBanToiDa===''?null:Number(b.soBanToiDa)};
    form.run(()=>send(row?employee+'/'+encodeURIComponent(row.MaNV):employee,payload,row?'PUT':'POST'));
  }
  return <StockDialog title={row?'Sửa nhân viên':'Thêm nhân viên'} busy={form.busy} error={form.error} onClose={onClose} onSave={save}>
    <fieldset className="kv-fields stock-form" disabled={form.busy}>
      <label className="kv-field">Mã nhân viên<input name="maNV" required maxLength={30} readOnly={Boolean(row)} defaultValue={row?.MaNV} /></label>
      {controls.map(([name,label,field,type='text',fallback=''])=><label className="kv-field" key={name}>{label}
        <input name={name} type={type} defaultValue={row?.[field]??fallback}
          required={name!=='ngayNghiViec'&&name!=='soBanToiDa'} min={type==='number'?(name==='heSoLuong'?'0.01':'0'):undefined}
          step={type==='number'?(name==='soBanToiDa'?'1':'0.01'):undefined} maxLength={name==='hoTen'?200:undefined} />
      </label>)}
      <label className="kv-field">Trạng thái<select name="trangThai" defaultValue={row?.TrangThaiLamViec??'DangLam'}><Options values={states} /></select></label>
    </fieldset>
    <fieldset className="kv-fields stock-form" disabled={form.busy}>
      <legend>Vai trò và quyền thao tác</legend>
      {Object.entries({...roles,...actions}).map(([name,label])=><label key={name} className="kv-check">
        <input type="checkbox" name={name} defaultChecked={row?.[name]??row?.[name[0].toUpperCase()+name.slice(1)]??false} />{label}</label>)}
    </fieldset>
    <details>
      <summary>Thông tin cá nhân và địa chỉ</summary>
      <fieldset className="kv-fields stock-form" disabled={form.busy}>
        <label>Ngày sinh<input name="ngaySinh" type="date" defaultValue={row?.NgaySinh ?? ''} /></label>
        <label>Giới tính<select name="gioiTinh" defaultValue={row?.GioiTinh ?? ''}><option value="">Chưa nhập</option>
          <Options values={{Nam:'Nam',Nu:'Nữ',Khac:'Khác'}} /></select></label>
        {[['soGiayToTuyThan','SoGiayToTuyThan','Số giấy tờ tùy thân'],['diaChiChiTiet','DiaChiChiTiet','Địa chỉ chi tiết'],
          ['diaChiTinhThanh','DiaChiTinhThanh','Tỉnh/Thành phố'],['diaChiQuanHuyen','DiaChiQuanHuyen','Quận/Huyện'],
          ['diaChiPhuongXa','DiaChiPhuongXa','Phường/Xã']].map(([name,key,label]) =>
          <label key={name}>{label}<input name={name} maxLength={200} defaultValue={row?.[key] ?? ''} /></label>)}
      </fieldset>
    </details>
    <details>
      <summary>Thông tin ngân hàng</summary>
      <fieldset className="kv-fields stock-form" disabled={form.busy}>
        {[['tenNganHang','TenNganHang','Ngân hàng'],['soTaiKhoan','SoTaiKhoan','Số tài khoản'],
          ['chuTaiKhoan','ChuTaiKhoan','Chủ tài khoản']].map(([name,key,label]) =>
          <label key={name}>{label}<input name={name} maxLength={200} defaultValue={row?.[key] ?? ''} /></label>)}
      </fieldset>
    </details>
    <fieldset className="kv-fields" disabled={form.busy}>
      <legend>Liên hệ</legend>
      {contacts.map(c=><div className="kv-toolbar" key={c.key}>
        <label className="kv-field">Loại<select name={'kind-'+c.key} defaultValue={c.Loai??'SDT'}><Options values={{SDT:'Điện thoại',Email:'Email'}} /></select></label>
        <label className="kv-field">Liên hệ<input name={'value-'+c.key} defaultValue={c.GiaTri??''} required maxLength={254} /></label>
        <ActionButton disabled={contacts.length===1} onClick={()=>setContacts(contacts.filter(x=>x.key!==c.key))}>Bỏ liên hệ</ActionButton>
      </div>)}
      <div><ActionButton icon="plus" disabled={contacts.length>=20} onClick={()=>{setContacts([...contacts,{key}]);setKey(key+1);}}>Thêm liên hệ</ActionButton></div>
    </fieldset>
  </StockDialog>;
}

export function NhanVienPage(){
  const {data,busy,error,reload}=useRows(employee,[]);
  const [search,setSearch]=useState('');
  const [role,setRole]=useState('');
  const [state,setState]=useState('');
  const [pay,setPay]=useState(false);
  const [editor,setEditor]=useState(null);
  const rows=data.filter(row=>(!role||row[role])&&(!state||row.TrangThaiLamViec===state)
    &&normalizeSearch(row.MaNV+' '+row.HoTen).includes(normalizeSearch(search)));
  return <section className="kv-shell">
    <header className="kv-page-head"><h1>Nhân viên</h1></header>
    <div className="kv-split"><FilterSidebar label="Bộ lọc nhân viên">
      <label className="kv-field">Vai trò<select value={role} onChange={e=>setRole(e.target.value)}><Options values={roles} first="Tất cả" /></select></label>
      <label className="kv-field">Trạng thái<select value={state} onChange={e=>setState(e.target.value)}><Options values={states} first="Tất cả" /></select></label>
    </FilterSidebar><div className="kv-main">
      {error&&<p role="alert" className="kv-alert kv-error">{error}</p>}
      <div className="kv-card kv-table-card" aria-busy={busy}>
        <div className="kv-toolbar"><SearchField label="Theo mã hoặc tên nhân viên…" value={search} onChange={setSearch} />
          <ActionButton primary icon="plus" onClick={()=>setEditor({})}>Thêm nhân viên</ActionButton>
          <ActionButton onClick={reload} disabled={busy}>Tải lại</ActionButton></div>
        <div className="kv-toolbar"><ActionButton aria-pressed={!pay} onClick={()=>setPay(false)}>Hồ sơ</ActionButton>
          <ActionButton aria-pressed={pay} onClick={()=>setPay(true)}>Bảng lương ước tính</ActionButton></div>
        <div className="kv-scroll" tabIndex={0} role="region" aria-label={pay?'Bảng lương ước tính':'Nhân viên'}>
          <table className="kv-table stock-table"><thead><tr>
            {['Mã','Nhân viên',...(pay?['Số giờ','Lương cơ sở','Hệ số','Lương ước tính']:['Vai trò','Liên hệ','Trạng thái','Đánh giá phục vụ']),'Thao tác'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.MaNV}><td>{row.MaNV}</td><th scope="row">{row.HoTen}</th>
            {pay?<><td>{row.SoGioLam}</td><td>{formatVnd(row.LuongCoSo)}</td><td>{row.HeSoLuong}</td><td>{formatVnd(row.Luong)}</td></>:
              <><td>{Object.keys(roles).filter(role=>row[role]).map(role=>roles[role]).join(', ')}</td>
                <td>{row.LienHe.map(c=>c.GiaTri).join(', ')}</td><td><StatusBadge active={row.TrangThaiLamViec==='DangLam'} inactiveWarning={row.TrangThaiLamViec==='DaNghi'}>{states[row.TrangThaiLamViec]}</StatusBadge></td>
                <td>{row.SoLuotDanhGia ? `${row.SaoTrungBinh}/5 · ${row.SoLuotDanhGia} lượt` : '—'}</td></>}
            <td><ActionButton icon="edit" disabled={busy} onClick={()=>setEditor({row})}>Sửa</ActionButton></td></tr>)}</tbody></table></div>
        {!rows.length&&<p className="kv-empty">{busy?'Đang tải…':'Không có nhân viên phù hợp.'}</p>}
      </div>
    </div></div>
    {editor&&<EmployeeForm row={editor.row} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);reload();}} />}
  </section>;
}

const slots=[['SANG','08:00','12:00'],['CHIEU','13:00','17:00'],['TOI','18:00','22:00']];
const makeId=(day,suffix)=>'CA_'+day.replaceAll('-','')+'_'+suffix;
function currentMonday(){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short'}).format(new Date());
  return addDays(today,-(new Date(today).getUTCDay()+6)%7);
}

function ShiftEditor({row,start,onClose,onSaved}){
  const form=useEditorState(onSaved);
  return <StockDialog title={row?'Sửa ca làm':'Tạo ca làm'} busy={form.busy} error={form.error} onClose={onClose}
    onSave={node=>form.run(()=>send(row?shift+'/ca-lam/'+encodeURIComponent(row.MaCa):shift+'/ca-lam',dataOf(node),row?'PUT':'POST'))}>
    <fieldset className="kv-fields stock-form" disabled={form.busy}>
      <label className="kv-field">Mã ca<input name="maCa" maxLength={30} required readOnly={Boolean(row)} defaultValue={row?.MaCa} /></label>
      <label className="kv-field">Ngày làm<input name="ngayLam" type="date" required defaultValue={row?.NgayLam??start} /></label>
      <label className="kv-field">Giờ bắt đầu<input name="gioBatDau" type="time" required defaultValue={row?.GioBatDau} /></label>
      <label className="kv-field">Giờ kết thúc<input name="gioKetThuc" type="time" required defaultValue={row?.GioKetThuc} /></label>
    </fieldset>
  </StockDialog>;
}

function DayEditor({day,person,data,onClose,onChanged}){
  const shifts=data.shifts.filter(row=>row.NgayLam===day);
  const [selected,setSelected]=useState(shifts[0]?.MaCa??'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const booked=data.work.some(row=>row.MaCa===selected&&row.MaNV===person.MaNV);
  const tables=data.assignments.filter(row=>row.MaCa===selected&&row.MaNV===person.MaNV);
  async function task(fn){
    setError('');setBusy(true);
    try{await fn();onChanged();}catch(error){setError(showError(error));}finally{setBusy(false);}
  }
  const values={maNV:person.MaNV,maCa:selected};
  return <section className="kv-card stock-detail" aria-label="Xếp lịch">
    <div className="kv-toolbar"><h2>{person.HoTen} · {dateLabel(day)}</h2><ActionButton onClick={onClose}>Đóng</ActionButton></div>
    {error&&<p className="kv-alert kv-error" role="alert">{error}</p>}
    {shifts.length?<><label className="kv-field">Ca làm<select value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}>
      {shifts.map(row=><option key={row.MaCa} value={row.MaCa}>{row.GioBatDau}–{row.GioKetThuc} · {row.MaCa}</option>)}</select></label>
      <div><ActionButton disabled={busy} onClick={()=>task(()=>send(shift+'/lam-viec',values,booked?'DELETE':'POST'))}>{booked?'Gỡ lịch':'Xếp ca'}</ActionButton></div>
      {booked&&person.phucVu&&<><ul>{tables.map(row=><li key={row.MaBan}>{row.MaBan} <ActionButton disabled={busy}
        onClick={()=>task(()=>send(shift+'/phan-cong',{...values,maBan:row.MaBan},'DELETE'))}>Gỡ bàn</ActionButton></li>)}</ul>
        <form className="kv-toolbar" onSubmit={e=>{e.preventDefault();const payload={...values,...dataOf(e.currentTarget)};task(()=>send(shift+'/phan-cong',payload));}}>
          <label className="kv-field">Bàn phụ trách<select name="maBan" required defaultValue="" disabled={busy}>
            <option value="" disabled>Chọn bàn</option>{data.tables.filter(t=>t.TrangThaiHoatDong==='HoatDong' && !tables.some(b=>b.MaBan===t.MaBan)).map(t=><option value={t.MaBan} key={t.MaBan}>{t.TenBan}</option>)}
          </select></label><button className="kv-btn kv-primary" type="submit" disabled={busy}>Phân công bàn</button>
        </form></>}
    </>:<p>Ngày này chưa có ca làm. Hãy tạo ca để xếp lịch.</p>}
  </section>;
}

function BulkSchedule({days,data,onClose,onSaved}){
  const form=useEditorState(onSaved);
  return <StockDialog title="Xếp nhiều ca" busy={form.busy} error={form.error} onClose={onClose}
    onSave={node=>{
      const fields=new FormData(node);
      const rows=fields.getAll('maNV').flatMap(maNV=>fields.getAll('maCa').map(maCa=>({maNV,maCa})));
      form.run(()=>send(shift+'/lam-viec',{rows}));
    }}>
    <fieldset className="kv-fields" disabled={form.busy}><legend>Nhân viên đang làm</legend>
      {data.staff.filter(p=>p.TrangThaiLamViec==='DangLam').map(p=><label className="kv-check" key={p.MaNV}><input type="checkbox" name="maNV" value={p.MaNV} />{p.HoTen}</label>)}
    </fieldset>
    <fieldset className="kv-fields stock-form" disabled={form.busy}><legend>Ca trong tuần</legend>
      {data.shifts.filter(c=>days.includes(c.NgayLam)).map(c=><label className="kv-check" key={c.MaCa}><input type="checkbox" name="maCa" value={c.MaCa} />
        {dateLabel(c.NgayLam)} · {c.GioBatDau}–{c.GioKetThuc}</label>)}
    </fieldset>
  </StockDialog>;
}

export function LichCaPage(){
  const [start,setStart]=useState(currentMonday);
  const days=Array.from({length:7},(_,i)=>addDays(start,i));
  const {data,reload,busy,error}=useRows(shift+'/tuan?'+new URLSearchParams({tuNgay:start,denNgay:days[6]}),
    {shifts:[],staff:[],work:[],assignments:[],tables:[]});
  const [cell,setCell]=useState(null);
  const [editor,setEditor]=useState(null);
  const [bulk,setBulk]=useState(false);
  const [sheet,setSheet]=useState(false);
  const [confirm,setConfirm]=useState(null);
  const [actionError,setActionError]=useState('');
  const [saving,setSaving]=useState(false);
  const person=data.staff.find(row=>row.MaNV===cell?.staff);
  function resetWeek(day){if(day){setStart(day);setCell(null);setSheet(false);}}
  async function simple(fn){
    setSaving(true);setActionError('');
    try{await fn();setConfirm(null);reload();}catch(error){setActionError(showError(error));}finally{setSaving(false);}
  }
  return <section className="kv-shell">
    <header className="kv-page-head"><h1>Lịch làm việc theo tuần</h1></header>
    <div className="kv-main">
      {error&&<p role="alert" className="kv-alert kv-error">{error}</p>}
      {actionError&&!confirm&&<p role="alert" className="kv-alert kv-error">{actionError}</p>}
      <div className="kv-card kv-table-card">
        <div className="kv-toolbar">
          <ActionButton icon="left" onClick={()=>resetWeek(addDays(start,-7))}>Tuần trước</ActionButton>
          <label className="kv-field">Từ ngày<input type="date" required value={start} onChange={e=>resetWeek(e.target.value)} /></label>
          <ActionButton icon="right" onClick={()=>resetWeek(addDays(start,7))}>Tuần sau</ActionButton>
          <ActionButton onClick={()=>resetWeek('2026-11-09')}>Tuần mẫu 13/11</ActionButton>
          <ActionButton primary icon="plus" onClick={()=>setEditor({})}>Tạo ca làm</ActionButton>
          <ActionButton disabled={busy||saving} onClick={()=>simple(()=>send(shift+'/ca-lam',{shifts:days.flatMap(ngayLam=>slots.map(([code,gioBatDau,gioKetThuc])=>({
            maCa:makeId(ngayLam,code),ngayLam,gioBatDau,gioKetThuc,
          })))}))}>Tạo ca tuần</ActionButton>
          <ActionButton disabled={busy||!data.shifts.length} onClick={()=>setBulk(true)}>Xếp nhiều ca</ActionButton>
          <ActionButton onClick={()=>setSheet(!sheet)} aria-expanded={sheet}>Quản lý ca</ActionButton>
        </div>
        {sheet&&<div className="kv-scroll"><table className="kv-table stock-table"><thead><tr><th>Ca</th><th>Ngày</th><th>Giờ</th><th>Thao tác</th></tr></thead>
          <tbody>{data.shifts.map(row=><tr key={row.MaCa}><th scope="row">{row.MaCa}</th><td>{dateLabel(row.NgayLam)}</td>
            <td>{row.GioBatDau}–{row.GioKetThuc}</td><td><div className="kv-row-actions">
              <ActionButton onClick={()=>setEditor({row})}>Sửa ca</ActionButton>
              <ActionButton onClick={()=>{setActionError('');setConfirm(row);}}>Xóa ca</ActionButton>
            </div></td></tr>)}</tbody></table></div>}
        <div className="kv-scroll" tabIndex={0} role="region" aria-label="Ma trận lịch tuần"><table className="kv-table workforce-grid" aria-busy={busy}>
          <thead><tr><th>Nhân viên</th>{days.map(day=><th scope="col" key={day}>{new Intl.DateTimeFormat('vi-VN',{weekday:'long',timeZone:'UTC'}).format(new Date(day))}<br />{dateLabel(day)}</th>)}</tr></thead>
          <tbody>{data.staff.map(staff=><tr key={staff.MaNV}><th scope="row">{staff.HoTen}<br /><small>{staff.MaNV}</small></th>
            {days.map(day=><td key={day}><button className="kv-btn week-cell" type="button" onClick={()=>setCell({staff:staff.MaNV,day})}
              aria-label={'Xếp ca '+staff.HoTen+' '+dateLabel(day)}>
              {data.shifts.filter(c=>c.NgayLam===day&&data.work.some(l=>l.MaCa===c.MaCa&&l.MaNV===staff.MaNV)).map(c=>{
                const n=data.assignments.filter(p=>p.MaCa===c.MaCa&&p.MaNV===staff.MaNV).length;
                return <span key={c.MaCa} className={Number(c.GioBatDau.slice(0,2))<12?'week-morning':Number(c.GioBatDau.slice(0,2))<18?'week-afternoon':'week-evening'}>
                  {c.GioBatDau}–{c.GioKetThuc}{n?' · '+n+' bàn':''}</span>;
              })}
              <small>Chỉnh lịch</small>
            </button></td>)}</tr>)}</tbody></table></div>
      </div>
      {person&&days.includes(cell.day)&&<DayEditor key={cell.staff+cell.day} day={cell.day} person={person} data={data} onChanged={reload} onClose={()=>setCell(null)} />}
    </div>
    {editor&&<ShiftEditor row={editor.row} start={start} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);reload();}} />}
    {bulk&&<BulkSchedule days={days} data={data} onClose={()=>setBulk(false)} onSaved={()=>{setBulk(false);reload();}} />}
    {confirm&&<ConfirmDialog title="Xóa ca làm" busy={saving} error={actionError} onCancel={()=>setConfirm(null)}
      onConfirm={()=>simple(()=>apiClient(shift+'/ca-lam/'+encodeURIComponent(confirm.MaCa),{method:'DELETE'}))}>Xóa ca {confirm.MaCa}?</ConfirmDialog>}
  </section>;
}
