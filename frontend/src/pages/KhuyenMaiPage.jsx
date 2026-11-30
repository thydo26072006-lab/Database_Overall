import { useEffect, useRef, useState } from 'react';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import StockDialog from '../components/StockDialog.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatVnd } from '../utils/formatMoney.js';
import { Options, displayDateTime, showError } from './HangHoaPage.jsx';
import { apiClient } from '../services/apiClient.js';
import { triggerMonApi } from '../services/triggerMon.js';

const path='/khuyen-mai';
const types={GiamDon:'Giảm giá đơn hàng',GiamMon:'Giảm giá món hoặc đồng giá',MuaTang:'Mua món tặng món'};
const offers={GiamTien:'Giảm tiền',GiamPhanTram:'Giảm phần trăm',DongGia:'Đồng giá',TangMon:'Tặng món'};
const periods={Future:'Chưa diễn ra',Current:'Đang diễn ra',Ended:'Đã kết thúc'};
const number=value=>value===''||value==null?null:Number(value);
const codeUrl=code=>path+'/'+encodeURIComponent(code);

function Pair({list, name, label, product, size, required, disabled=false}) {
  return <label className="kv-field">{label}<select name={name} required={required} disabled={disabled} defaultValue={product?JSON.stringify([product,size]):''}>
    <option value="">Chọn món và size</option>{list.flatMap(m=>m.sizes.map(s=><option key={m.maMon+':'+s.maSize} value={JSON.stringify([m.maMon,s.maSize])}>{m.tenMon} · {s.maSize}</option>))}
  </select></label>;
}
function readPair(value){return value ? JSON.parse(value) : [null,null];}

function CampaignEditor({ row, copy, staff, menu, actor, onClose, onSaved }) {
  const [type,setType]=useState(row?.HinhThuc??'GiamDon');
  const [combo,setCombo]=useState(Boolean(row?.Combo));
  const [step,setStep]=useState(row?2:1);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [lines,setLines]=useState(()=>row?.DieuKien.length?row.DieuKien.map((d,i)=>({...d,key:i})):[{key:0}]);
  const sequence=useRef(lines.length);
  const drinks=menu.filter(row=>row.loaiMon==='DoUong');
  const creator=staff.filter(row=>row.quanLy);
  const isCombo=type==='MuaTang'&&combo;
  const allowed=type==='MuaTang'?['TangMon']:type==='GiamMon'?['GiamTien','GiamPhanTram','DongGia']:['GiamTien','GiamPhanTram'];

  async function save(form){
    if(step===1){setStep(2);return;}
    const fields=new FormData(form);
    const v=key=>fields.get(key);
    const conditions=lines.map(({key})=>{
      const [maMonMua,maSizeMua]=readPair(v('mua-'+key));
      const [maMonNhan,maSizeNhan]=readPair(v('nhan-'+key));
      return {maMonMua,maSizeMua,maMonNhan,maSizeNhan,nguongTienDon:number(v('threshold-'+key))??0,
        soLuongMuaToiThieu:isCombo?1:maMonMua?number(v('quantity-'+key))??1:0,
        kieuUuDai:type==='MuaTang'?'TangMon':v('kind-'+key),giaTriUuDai:type==='MuaTang'?0:number(v('amount-'+key)),
        tienGiamToiDa:number(v('cap-'+key)),soLuongUuDaiToiDa:number(v('maxItems-'+key))};
    });
    let comboFields=null;
    if(isCombo){
      const [maMonMua,maSizeMua]=readPair(v('comboBuy'));
      const [maMonTang,maSizeTang]=readPair(v('comboGift'));
      comboFields={maMonMua,maSizeMua,maMonTang,maSizeTang,dieuKienCombo:Number(v('weekday')),gioBatDau:v('fromHour'),gioKetThuc:v('toHour'),lapLai:fields.has('lapLai')};
    }
    const payload={maKM:v('maKM'),tenKM:v('tenKM'),hinhThuc:type,nguoiTao:v('nguoiTao'),batDau:v('batDau'),ketThuc:v('ketThuc'),
      kichHoat:fields.has('kichHoat'),chiApDungThanhVien:fields.has('chiApDungThanhVien'),tuDongApDung:fields.has('tuDongApDung'),
      nganSachToiDa:number(v('budget')),soLanToiDaMoiKhach:number(v('maxUses')),thuTuUuTien:number(v('priority'))??0,
      maKMTruoc:copy?row.MaKM:row?.MaKMTruoc??null,ghiChu:v('ghiChu')||null,combo:comboFields,conditions};
    setBusy(true);setError('');
    try{
      await apiClient(row ? codeUrl(row.MaKM)+(copy?'/phien-ban-moi':'') : path,{method:row&&!copy?'PUT':'POST',body:payload});
      onSaved();
    }catch(error){setError(showError(error));}finally{setBusy(false);}
  }
  return <StockDialog title={copy?'Tạo phiên bản mới':row?'Sửa khuyến mại':'Tạo khuyến mại'} busy={busy} error={error} onClose={onClose} onSave={save}
    submitLabel={step===1?'Tiếp tục':'Lưu'}>
    <fieldset className="kv-fields" disabled={busy}>
      <legend>Hình thức khuyến mại</legend>
      <label className="kv-field">Hình thức<select value={type} onChange={e=>{setType(e.target.value);setLines([{key:sequence.current++}]);}}>
        <Options values={types} /></select></label>
      {type==='MuaTang' && <label className="kv-check"><input type="checkbox" checked={combo}
        onChange={e=>{setCombo(e.target.checked);setLines([{key:sequence.current++}]);}} />Combo theo thứ và khung giờ</label>}
    </fieldset>
    {step===2 && <>
      <fieldset className="kv-fields stock-form" disabled={busy}>
        <legend>Thông tin chương trình</legend>
        <label className="kv-field">Mã chương trình<input name="maKM" required maxLength={30} defaultValue={copy?'':row?.MaKM} readOnly={Boolean(row&&!copy)} /></label>
        <label className="kv-field">Tên chương trình<input name="tenKM" required maxLength={200} defaultValue={row?.TenKM} /></label>
        <label className="kv-field">Quản lý<select name="nguoiTao" required defaultValue={row?.NguoiTao??(actor?.quanLy?actor.maNV:'')}>
          <option value="" disabled>Chọn quản lý</option>{creator.map(v=><option value={v.maNV} key={v.maNV}>{v.hoTen}</option>)}
        </select></label>
        <label className="kv-field">Bắt đầu<input name="batDau" type="datetime-local" step="1" required defaultValue={row?.BatDau} /></label>
        <label className="kv-field">Kết thúc<input name="ketThuc" type="datetime-local" step="1" required defaultValue={row?.KetThuc} /></label>
        <label className="kv-field">Ngân sách tối đa<input name="budget" type="number" min="0" step="1" defaultValue={row?.NganSachToiDa} /></label>
        <label className="kv-field">Số lần tối đa mỗi khách<input name="maxUses" type="number" min="1" step="1" defaultValue={row?.SoLanToiDaMoiKhach} /></label>
        <label className="kv-field">Thứ tự ưu tiên<input name="priority" type="number" min="0" step="1" defaultValue={row?.ThuTuUuTien??0} /></label>
        <label className="kv-field">Ghi chú<input name="ghiChu" maxLength={2000} defaultValue={row?.GhiChu} /></label>
        {[['kichHoat','Kích hoạt',row?.KichHoat&&!copy],['chiApDungThanhVien','Chỉ áp dụng cho thành viên',row?.ChiApDungThanhVien],
          ['tuDongApDung','Tự động áp dụng',row?.TuDongApDung]].map(([name,label,value])=><label key={name} className="kv-check"><input type="checkbox" name={name} defaultChecked={value} />{label}</label>)}
      </fieldset>
      {isCombo && <fieldset className="kv-fields stock-form" disabled={busy}>
        <legend>Combo</legend>
        <Pair list={drinks} name="comboBuy" label="Món mua" product={row?.Combo?.MaMonMua} size={row?.Combo?.MaSizeMua} required />
        <Pair list={drinks} name="comboGift" label="Món tặng" product={row?.Combo?.MaMonTang} size={row?.Combo?.MaSizeTang} required />
        <label className="kv-field">Ngày trong tuần<select name="weekday" defaultValue={row?.Combo?.DieuKienCombo??1}>
          {[1,2,3,4,5,6,7].map((value,index)=><option key={value} value={value}>{index===6?'Chủ nhật':'Thứ '+(index+2)}</option>)}</select></label>
        <label className="kv-field">Giờ bắt đầu<input name="fromHour" type="time" required defaultValue={row?.Combo?.GioBatDau?.slice(0,5)??'08:00'} /></label>
        <label className="kv-field">Giờ kết thúc<input name="toHour" type="time" required defaultValue={row?.Combo?.GioKetThuc?.slice(0,5)??'22:00'} /></label>
        <label className="kv-check"><input name="lapLai" type="checkbox" defaultChecked={row?.Combo?.LapLaiTheoSoLuongMua} />Lặp theo số lượng mua</label>
      </fieldset>}
      <fieldset className="kv-fields" disabled={busy}>
        <legend>Điều kiện áp dụng</legend>
        {lines.map(d=><div key={d.key} className="stock-line">
          <div className="stock-form">
            <label className="kv-field">Ngưỡng tiền đơn<input type="number" name={'threshold-'+d.key} min="0" defaultValue={d.NguongTienDon??0} required /></label>
            {!isCombo&&<><Pair list={drinks} name={'mua-'+d.key} label="Món mua (nếu có)" product={d.MaMonMua} size={d.MaSizeMua} />
              <label className="kv-field">Số lượng mua khi có chọn món<input name={'quantity-'+d.key} type="number" min="1" defaultValue={d.SoLuongMuaToiThieu||1} /></label></>}
            {!isCombo&&type!=='GiamDon'&&<Pair list={drinks} name={'nhan-'+d.key} label={type==='MuaTang'?'Món tặng':'Món được ưu đãi'}
              product={d.MaMonNhan} size={d.MaSizeNhan} required />}
            {type!=='MuaTang'&&<>
              <label className="kv-field">Kiểu ưu đãi<select name={'kind-'+d.key} defaultValue={d.KieuUuDai&&allowed.includes(d.KieuUuDai)?d.KieuUuDai:allowed[0]}>
                {allowed.map(value=><option key={value} value={value}>{offers[value]}</option>)}
              </select></label>
              <label className="kv-field">Giá trị ưu đãi<input type="number" name={'amount-'+d.key} min="0" required defaultValue={d.GiaTriUuDai} /></label>
              <label className="kv-field">Tiền giảm tối đa<input type="number" name={'cap-'+d.key} min="0" defaultValue={d.TienGiamToiDa} /></label>
            </>}
            <label className="kv-field">Số phần ưu đãi tối đa<input type="number" name={'maxItems-'+d.key} min="1" defaultValue={d.SoLuongUuDaiToiDa} /></label>
          </div>
          <div><ActionButton disabled={lines.length===1} onClick={()=>setLines(lines.filter(v=>v.key!==d.key))}>Bỏ điều kiện</ActionButton></div>
        </div>)}
        <div><ActionButton icon="plus" disabled={lines.length>=80} onClick={()=>{const key=sequence.current++;setLines([...lines,{key}]);}}>Thêm điều kiện</ActionButton></div>
      </fieldset>
    </>}
  </StockDialog>;
}

export default function KhuyenMaiPage({ actor }) {
  const [rows,setRows]=useState([]);
  const [menu,setMenu]=useState([]);
  const [staff,setStaff]=useState([]);
  const [search,setSearch]=useState('');
  const [type,setType]=useState('');
  const [period,setPeriod]=useState('');
  const [state,setState]=useState('');
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [editor,edit]=useState(null);
  const [history,setHistory]=useState(null);
  const [revision,reload]=useState(0);
  const load=()=>reload(v=>v+1);
  useEffect(()=>{
    const c=new AbortController();
    setBusy(true);setError('');
    Promise.all([apiClient(path,{signal:c.signal}),triggerMonApi.list(c.signal),apiClient('/tham-chieu/nhan-vien-vai-tro',{signal:c.signal})])
      .then(([r,m,s])=>{if(!c.signal.aborted){setRows(r);setMenu(m);setStaff(s);}})
      .catch(error=>{if(!c.signal.aborted)setError(showError(error));}).finally(()=>{if(!c.signal.aborted)setBusy(false);});
    return ()=>c.abort();
  },[revision]);
  const filtered=rows.filter(row=>(!type||row.HinhThuc===type)&&(!period||row.HieuLuc===period)&&(!state||String(row.KichHoat)===state)
    && normalizeSearch(row.MaKM+' '+row.TenKM).includes(normalizeSearch(search)));
  const { visible,bar }=usePagination(filtered,JSON.stringify([type,period,state,search]));
  async function toggle(row){
    setBusy(true);setError('');
    try{await apiClient(codeUrl(row.MaKM)+'/kich-hoat',{method:'PATCH',body:{kichHoat:!row.KichHoat}});load();}
    catch(error){setError(showError(error));setBusy(false);}
  }
  async function showHistory(row){
    setHistory({row,records:null,error:''});
    try {
      const records=await apiClient(codeUrl(row.MaKM)+'/lich-su-ap-dung');
      setHistory(current=>current?.row===row?{row,records,error:''}:current);
    } catch(e) {
      setHistory(current=>current?.row===row?{row,records:null,error:e.message}:current);
    }
  }
  return <section className="kv-shell">
    <header className="kv-page-head"><h1>Khuyến mại và combo</h1></header>
    <div className="kv-split">
      <FilterSidebar label="Bộ lọc khuyến mại">
        <label className="kv-field">Hình thức<select value={type} onChange={e=>setType(e.target.value)}><Options values={types} first="Tất cả" /></select></label>
        <label className="kv-field">Hiệu lực<select value={period} onChange={e=>setPeriod(e.target.value)}><Options values={periods} first="Tất cả" /></select></label>
        <label className="kv-field">Kích hoạt<select value={state} onChange={e=>setState(e.target.value)}><Options values={{true:'Đang kích hoạt',false:'Chưa kích hoạt'}} first="Tất cả" /></select></label>
      </FilterSidebar>
      <div className="kv-main">
        {error&&<p className="kv-alert kv-error" role="alert">{error}</p>}
        <div className="kv-card kv-table-card">
          <div className="kv-toolbar"><SearchField label="Theo mã hoặc tên chương trình…" value={search} onChange={setSearch} />
            <ActionButton icon="plus" primary disabled={busy} onClick={()=>edit({})}>Tạo khuyến mại</ActionButton><ActionButton onClick={load} disabled={busy}>Tải lại</ActionButton></div>
          <div className="kv-scroll" tabIndex={0} role="region" aria-label="Khuyến mại"><table className="kv-table stock-table">
            <thead><tr>{['Chương trình','Hình thức','Hiệu lực','Ngân sách đã dùng / tối đa','Thao tác'].map(s=><th scope="col" key={s}>{s}</th>)}</tr></thead>
            <tbody>{visible.map(row=><tr key={row.MaKM}><th scope="row">{row.TenKM}<br /><small>{row.MaKM}</small></th>
              <td>{row.Combo?'Combo':types[row.HinhThuc]} · {row.DieuKien.length} điều kiện</td>
              <td>{displayDateTime(row.BatDau)} → {displayDateTime(row.KetThuc)}<br />
                <StatusBadge active={row.KichHoat && row.HieuLuc==='Current'} inactiveWarning={row.HieuLuc==='Future'} danger={row.HieuLuc==='Ended'}>{row.KichHoat ? periods[row.HieuLuc] : 'Chưa kích hoạt'}</StatusBadge></td>
              <td>{formatVnd(row.NganSachDaDung)} / {row.NganSachToiDa == null ? 'Không giới hạn' : formatVnd(row.NganSachToiDa)}</td>
              <td><div className="kv-row-actions">
                {!row.DaApDung&&<ActionButton icon="edit" disabled={busy} onClick={()=>edit({row})}>Sửa</ActionButton>}
                <ActionButton disabled={busy} onClick={()=>edit({row,copy:true})}>Tạo phiên bản</ActionButton>
                <ActionButton disabled={busy} onClick={()=>showHistory(row)}>Hiệu quả áp dụng</ActionButton>
                <ActionButton disabled={busy} onClick={()=>toggle(row)}>{row.KichHoat?'Ngừng':'Kích hoạt'}</ActionButton>
              </div></td></tr>)}</tbody></table></div>
          {!visible.length&&<p className="kv-empty">{busy?'Đang tải…':'Không có chương trình phù hợp.'}</p>}
          <PaginationBar {...bar} />
        </div>
      </div>
    </div>
    {editor&&<CampaignEditor {...editor} staff={staff} menu={menu} actor={actor} onClose={()=>edit(null)} onSaved={()=>{edit(null);load();}} />}
    {history&&<section className="kv-card report-tabs report-empty">
      <div className="kv-toolbar"><h2>Hiệu quả · {history.row.TenKM}</h2><ActionButton onClick={()=>setHistory(null)}>Đóng</ActionButton></div>
      <p>Phiên bản trước {history.row.MaKMTruoc??'—'} · {history.row.SoLuotApDung} đơn áp dụng · {history.row.SoLuotHuy} đơn có lượt hủy</p>
      {history.row.GhiChu&&<p>{history.row.GhiChu}</p>}
      {history.error?<p role="alert">{history.error}</p>:history.records===null?<p role="status">Đang tải…</p>:
        history.records.length>0?<div className="kv-scroll"><table className="kv-table">
          <thead><tr>{['Đơn','Khách','Trạng thái','Tiền giảm','Lượt / giới hạn','Người hủy','Lý do'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{history.records.map(row=><tr key={row.MaDonHang+':'+row.STTApDung}>
            <td>{row.MaDonHang}</td><td>{row.MaKH??'Khách lẻ'}</td><td><StatusBadge active={row.TrangThaiApDung==='DaChot'} inactiveWarning={row.TrangThaiApDung==='DaXacNhan'} danger={row.TrangThaiApDung==='DaHuy'}>
              {{DaChot:'Đã chốt',DaXacNhan:'Đã xác nhận',DaHuy:'Đã hủy'}[row.TrangThaiApDung]}</StatusBadge></td><td>{formatVnd(row.SoTienGiam)}</td>
            <td>{row.SoLuot??'—'} / {row.SoLanToiDaMoiKhach??'Không giới hạn'}</td><td>{row.NguoiHuy??'—'}</td><td>{row.LyDoHuy??'—'}</td>
          </tr>)}</tbody></table></div>:<p>Chưa có lượt áp dụng.</p>}
    </section>}
  </section>;
}
