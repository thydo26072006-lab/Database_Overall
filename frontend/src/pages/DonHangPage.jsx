import { useEffect, useState } from 'react';
import { FilterSidebar } from '../components/DashboardControls.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import StockDialog from '../components/StockDialog.jsx';
import { apiClient } from '../services/apiClient.js';

const states = { DangPhucVu: 'Đang phục vụ', DaThanhToan: 'Đã thanh toán', DaHuy: 'Đã hủy' };
const methods = { TienMat: 'Tiền mặt', ChuyenKhoan: 'Chuyển khoản', ViDienTu: 'Ví điện tử', The: 'Thẻ', KhongThuTien: 'Không thu tiền' };
const money = new Intl.NumberFormat('vi-VN', { style:'currency', currency:'VND' });

function Table({ columns, rows, rowKey }) {
  if (!rows.length) return <p>Chưa có dữ liệu.</p>;
  return <div className="kv-scroll"><table className="kv-table">
    <thead><tr>{columns.map(([key,label]) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={rowKey(row)}>{columns.map(([key,,render]) =>
      <td key={key}>{render ? render(row) : row[key] ?? '—'}</td>)}</tr>)}</tbody>
  </table></div>;
}

export default function DonHangPage({ actor }) {
  const [search,setSearch] = useState('');
  const [rows,setRows] = useState([]);
  const [opened,setOpened] = useState('');
  const [detail,setDetail] = useState(null);
  const [tab,setTab] = useState('food');
  const [error,setError] = useState('');
  const [revision,reload] = useState(0);
  const [staff,setStaff] = useState([]);
  const [invoice,setInvoice] = useState(null);
  const [busy,setBusy] = useState(false);
  const [dialogError,setDialogError] = useState('');
  const [tables,setTables] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    apiClient('/don-hang' + search,{signal:controller.signal})
      .then(setRows).catch(e=>{if (!controller.signal.aborted) setError(e.message);});
    return () => controller.abort();
  },[search,revision]);
  useEffect(() => {
    const controller = new AbortController();
    const options = {signal:controller.signal};
    Promise.all([apiClient('/ban',options),apiClient('/tham-chieu/nhan-vien-vai-tro',options)])
      .then(([b,s])=>{ if(!controller.signal.aborted){setTables(b);setStaff(s);} })
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return () => controller.abort();
  },[]);
  useEffect(() => {
    if(!opened)return;
    const controller = new AbortController();
    apiClient('/don-hang/'+encodeURIComponent(opened), {signal:controller.signal})
      .then(setDetail).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return () => controller.abort();
  },[opened,revision]);

  async function reissue(form) {
    setBusy(true);setDialogError('');
    try {
      await apiClient('/don-hang/hoa-don/'+encodeURIComponent(invoice.MaHoaDon)+'/phat-hanh-lai',
        {method:'POST', body:Object.fromEntries(new FormData(form))});
      setInvoice(null);reload(n=>n+1);
    } catch(e){setDialogError(e.message);}
    finally{setBusy(false);}
  }

  const page = usePagination(rows, search);
  return <section className="kv-shell">
    <h1>Đơn hàng và hóa đơn</h1>
    <div className="kv-split"><FilterSidebar label="Bộ lọc đơn hàng" defaultOpen>
    <form className="filter-form" onSubmit={event=>{
      event.preventDefault();setError('');setOpened('');setDetail(null);
      const query=new URLSearchParams([...new FormData(event.currentTarget)].filter(([,value])=>value));
      setSearch(query.size?'?'+query:'');reload(n=>n+1);
    }}>
      <label>Từ ngày<input name="tuNgay" type="date" /></label>
      <label>Đến ngày<input name="denNgay" type="date" /></label>
      <label>Trạng thái<select name="trangThai"><option value="">Tất cả</option>{Object.entries(states).map(([key,value])=>
        <option value={key} key={key}>{value}</option>)}</select></label>
      <label>Bàn<select name="maBan"><option value="">Tất cả</option>{tables.map(row=><option value={row.MaBan} key={row.MaBan}>{row.TenBan}</option>)}</select></label>
      <label>Nhân viên tạo<select name="maNV"><option value="">Tất cả</option>{staff.filter(row=>row.phucVu).map(row=>
        <option value={row.maNV} key={row.maNV}>{row.hoTen}</option>)}</select></label>
      <label>Phương thức<select name="phuongThuc"><option value="">Tất cả</option>{Object.entries(methods).map(([key,value])=>
        <option value={key} key={key}>{value}</option>)}</select></label>
      <button className="kv-btn kv-primary">Lọc đơn hàng</button>
    </form></FilterSidebar><div className="kv-main">
    {error && <p role="alert" className="kv-alert kv-error">{error}</p>}
    <div className="kv-card"><Table rows={page.visible} rowKey={row=>row.MaDonHang} columns={[
      ['MaDonHang','Mã đơn',row=><button type="button" className="kv-btn" aria-pressed={opened===row.MaDonHang} onClick={()=>{
        setDetail(null);setOpened(opened===row.MaDonHang?'':row.MaDonHang);setTab('food');setError('');
      }}>{row.MaDonHang}</button>],
      ['MaBan','Bàn'],['MaNVTao','Nhân viên'],['ThoiDiemTao','Thời gian',row=>row.ThoiDiemTao.replace('T',' ')],
      ['TrangThaiDonHang','Trạng thái',row=><StatusBadge active={row.TrangThaiDonHang==="DaThanhToan"} inactiveWarning={row.TrangThaiDonHang==="DangPhucVu"} danger={row.TrangThaiDonHang==="DaHuy"}>{states[row.TrangThaiDonHang]}</StatusBadge>],['SoTienThanhToan','Thực thu',row=>row.SoTienThanhToan==null?'—':money.format(row.SoTienThanhToan)],
    ]}/></div>
    {page.bar.total > 0 && <PaginationBar {...page.bar} />}
    {opened && !detail && !error && <p role="status">Đang tải chi tiết đơn…</p>}
    {detail && <section className="report-tabs">
      <h2>Đơn {detail.MaDonHang}</h2>
      <p>{states[detail.TrangThaiDonHang]} · {detail.HoTen ?? 'Khách lẻ'} · {detail.SoKhach ?? 'Chưa ghi'} khách</p>
      <div className="pos-tabs">{[['food','Chi tiết món và tiêu hao'],['offers','Khuyến mại'],['invoices','Thanh toán và hóa đơn'],['ratings','Đánh giá']].map(([key,label])=>
        <button key={key} className={'kv-btn '+(key===tab?'kv-primary':'')} aria-pressed={key===tab} onClick={()=>setTab(key)}>{label}</button>)}</div>
      {tab==='food' && <>
        <Table rows={detail.lines} rowKey={row=>row.STT} columns={ [['TenMonTaiThoiDiemBan','Món'],['MaSizeChon','Size'],['SoLuong','Số lượng'],['MaCongThucApDung','Công thức'],['GhiChu','Ghi chú']] } />
        <h3>Tiêu hao nguyên liệu</h3>
        <Table rows={detail.consumption} rowKey={row=>row.STTDong+':'+row.MaHangHoa} columns={ [['STTDong','Dòng'],['MaHangHoa','Hàng hóa'],['DinhLuongApDung','Định lượng'],['SoLuongTieuHao','Tiêu hao'],['DonViTinhApDung','Đơn vị']] } />
      </>}
      {tab==='offers' && <Table rows={detail.offers} rowKey={row=>row.STTApDung} columns={ [['MaKM','Khuyến mại'],['STTDong','Dòng'],
        ['TrangThaiApDung','Trạng thái'],['SoTienGiam','Tiền giảm',row=>money.format(row.SoTienGiam)]] } />}
      {tab==='invoices' && <Table rows={detail.invoices} rowKey={row=>row.MaHoaDon} columns={ [['MaHoaDon','Hóa đơn'],
        ['TrangThaiHoaDon','Trạng thái',row=><StatusBadge active={row.TrangThaiHoaDon==='HieuLuc'} danger={row.TrangThaiHoaDon==='DaHuy'}>{row.TrangThaiHoaDon==='HieuLuc'?'Hiệu lực':'Đã hủy'}</StatusBadge>],
        ['PhuongThuc','Phương thức',row=>methods[row.PhuongThuc]],['SoTienThanhToan','Thực thu',row=>money.format(row.SoTienThanhToan)],['LyDoHuy','Lý do hủy'],
        ['Action','Thao tác',row=>row.TrangThaiHoaDon==='HieuLuc'?<button className="kv-btn" onClick={()=>{setDialogError('');setInvoice(row);}}>Phát hành lại</button>:null]] } />}
      {tab==='ratings' && <>
        <Table rows={detail.reviews} rowKey={row=>row.MaDanhGia} columns={ [['DiemDanhGia','Điểm đơn'],['NoiDung','Nhận xét'],['PhanHoiQuanLy','Phản hồi']] } />
        <h3>Đánh giá nhân viên</h3>
        <Table rows={detail.staffReviews} rowKey={row=>row.MaNV} columns={ [['MaNV','Nhân viên'],['SoSao','Số sao'],['NhanXet','Nhận xét'],['KenhDanhGia','Kênh']] } />
      </>}
    </section>}
    </div></div>{invoice && <StockDialog title="Phát hành lại hóa đơn" busy={busy} error={dialogError} onSave={reissue} onClose={()=>setInvoice(null)}>
      <div className="stock-form">
        <label>Thu ngân<select name="maNV" required defaultValue={actor?.thuNgan?actor.maNV:''}><option value="">Chọn thu ngân</option>
          {staff.filter(row=>row.thuNgan).map(row=><option value={row.maNV} key={row.maNV}>{row.hoTen}</option>)}</select></label>
        <label>Lý do<textarea name="lyDo" required maxLength={2000} /></label>
      </div>
    </StockDialog>}
  </section>;
}
