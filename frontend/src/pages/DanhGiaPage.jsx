import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient.js';
import { FilterSidebar } from '../components/DashboardControls.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import StockDialog from '../components/StockDialog.jsx';

const channels = { TaiQuay: 'Tại quầy', QR: 'QR', TrucTiep: 'Trực tiếp' };
const stamp = value => value?.replace('T', ' ') ?? '—';
const send = (url, method, body) => apiClient(url, { method, body });

function Stars({ name, required = false }) {
  return <select name={name} required={required} defaultValue={required ? '5' : ''}>
    {!required && <option value="">Tất cả</option>}
    {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} sao</option>)}
  </select>;
}

function ReviewDialog({ dialog, orders, managers, actor, close, saved }) {
  const [order, setOrder] = useState('');
  const [eligible, setEligible] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const employee = dialog.type === 'employee';
  const reply = dialog.type === 'reply';
  useEffect(() => {
    if (!employee || !order) return;
    const controller = new AbortController();
    setLoading(true);
    apiClient('/danh-gia/don-hang/' + encodeURIComponent(order) + '/nhan-vien-du-dieu-kien', { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) { setEligible(rows); setLoading(false); } })
      .catch(e => { if (!controller.signal.aborted) { setError(e.message); setLoading(false); } });
    return () => controller.abort();
  }, [employee, order]);

  async function save(form) {
    const { diem, sao, ...values } = Object.fromEntries(new FormData(form));
    setBusy(true); setError('');
    try {
      if (reply) await send('/danh-gia/don-hang/' + encodeURIComponent(dialog.row.MaDanhGia) + '/phan-hoi', 'PATCH', values);
      else if (employee) await send('/danh-gia/nhan-vien', 'POST', { ...values, sao: Number(sao) });
      else await send('/danh-gia/don-hang', 'POST', { ...values, diem: Number(diem) });
      saved();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <StockDialog title={reply ? 'Phản hồi đánh giá' : employee ? 'Đánh giá nhân viên phục vụ' : 'Đánh giá đơn hàng'}
    busy={busy} error={error} onClose={close} onSave={save}>
    <div className="stock-form">
      {reply ? <>
        <label>Quản lý<select name="maQuanLy" required defaultValue={actor?.quanLy ? actor.maNV : ''}>
          <option value="">Chọn quản lý</option>{managers.map(person => <option value={person.maNV} key={person.maNV}>{person.hoTen}</option>)}
        </select></label>
        <label>Phản hồi<textarea name="phanHoi" maxLength={2000} required /></label>
      </> : <>
        <label>Đơn đã thanh toán<select name="maDH" value={order} required onChange={event => {
          setEligible([]); setError(''); setOrder(event.target.value);
        }}>
          <option value="">Chọn đơn hàng</option>
          {orders.map(row => <option key={row.MaDonHang} value={row.MaDonHang}>{row.MaBan} · {stamp(row.ThoiDiemTao)} · {row.MaDonHang}</option>)}
        </select></label>
        {employee && <>
          <label>Nhân viên phục vụ<select key={order} name="maNV" required defaultValue="">
            <option value="">{loading ? 'Đang tải…' : order && !eligible.length ? 'Không có nhân viên đủ điều kiện' : 'Chọn nhân viên'}</option>
            {eligible.map(person => <option key={person.MaNV} value={person.MaNV}>{person.HoTen} ({person.MaNV})</option>)}
          </select></label>
          <label>Kênh đánh giá<select name="kenh">{Object.entries(channels).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        </>}
        <label>Số sao<Stars name={employee ? 'sao' : 'diem'} required /></label>
        <label>Nhận xét<textarea name={employee ? 'nhanXet' : 'noiDung'} maxLength={2000} /></label>
      </>}
    </div>
  </StockDialog>;
}

export default function DanhGiaPage({ actor }) {
  const [tab, setTab] = useState('order');
  const [filters, setFilters] = useState('');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [referenceError, setReferenceError] = useState('');
  const [staff, setStaff] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([apiClient('/tham-chieu/nhan-vien-vai-tro', options), apiClient('/pos/don-hang?trangThai=DaThanhToan', options),
      apiClient('/danh-gia/nhan-vien', options)]).then(([people, paid, ratings]) => {
      if (!controller.signal.aborted) { setStaff(people); setOrders(paid); setReviewers(ratings.ranking); }
    }).catch(e => { if (!controller.signal.aborted) setReferenceError(e.message); });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    apiClient('/danh-gia/' + (tab === 'order' ? 'don-hang' : 'nhan-vien') + filters, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setData(rows); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [tab, filters, reload]);

  const rows = tab === 'order' ? data : data?.reviews;
  const page = usePagination(rows ?? [], tab + filters);
  const ranking = tab === 'employee' ? data?.ranking : null;
  const managers = staff.filter(person => person.quanLy);

  return <section className="kv-shell">
    <div className="kv-toolbar"><h1>Đánh giá và phản hồi</h1>
      <button className="kv-btn kv-primary" onClick={() => setDialog({ type: tab })}>Thêm đánh giá</button></div>
    <div className="pos-tabs report-tabs">
      {[['order', 'Đánh giá đơn hàng'], ['employee', 'Đánh giá nhân viên phục vụ']].map(([key, label]) =>
        <button key={key} className={'kv-btn ' + (tab === key ? 'kv-primary' : '')} aria-pressed={tab === key}
          onClick={() => { if (tab !== key) { setData(null); setFilters(''); setTab(key); } }}>{label}</button>)}
    </div>
    <div className="kv-split"><FilterSidebar label="Bộ lọc đánh giá" defaultOpen>
    <form key={tab} className="filter-form" onSubmit={event => {
      event.preventDefault();
      const entries = [...new FormData(event.currentTarget)].filter(([, value]) => value);
      const query = new URLSearchParams(entries).toString();
      setFilters(query ? '?' + query : '');
    }}>
      <label>Số sao<Stars name="sao" /></label>
      {tab === 'order' ? <label>Trạng thái phản hồi<select name="phanHoi"><option value="">Tất cả</option>
        <option value="pending">Chưa phản hồi</option><option value="answered">Đã phản hồi</option></select></label> : <>
        <label>Nhân viên<select name="maNV"><option value="">Tất cả</option>{reviewers.map(person =>
          <option key={person.MaNV} value={person.MaNV}>{person.HoTen} ({person.MaNV})</option>)}</select></label>
        <label>Kênh<select name="kenh"><option value="">Tất cả</option>{Object.entries(channels).map(([k, label]) =>
          <option key={k} value={k}>{label}</option>)}</select></label>
      </>}
      <button className="kv-btn kv-primary">Lọc đánh giá</button>
    </form></FilterSidebar><div className="kv-main">
    {(error || referenceError) && <p role="alert" className="kv-alert kv-error">{error || referenceError}</p>}
    {!data && !error && <p role="status">Đang tải đánh giá…</p>}
    {ranking?.length > 0 && <section>
      <h2>Xếp hạng nhân viên phục vụ</h2>
      <div className="kv-card kv-scroll"><table className="kv-table">
        <thead><tr><th scope="col">Nhân viên</th><th scope="col">Sao trung bình</th><th scope="col">Số lượt</th></tr></thead>
        <tbody>{ranking.map(person => <tr key={person.MaNV}><td>{person.HoTen} ({person.MaNV})</td>
          <td>{new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(person.SaoTrungBinh)}</td><td>{person.SoLuot}</td></tr>)}</tbody>
      </table></div>
    </section>}
    {rows?.length === 0 && <p className="kv-card report-empty">Chưa có đánh giá phù hợp.</p>}
    {rows?.length > 0 && <div className="kv-card kv-scroll report-tabs"><table className="kv-table">
      <thead><tr><th scope="col">Đơn hàng</th><th scope="col">{tab === 'order' ? 'Bàn' : 'Nhân viên'}</th>
        <th scope="col">Điểm</th><th scope="col">Nhận xét</th><th scope="col">Thời gian</th>
        <th scope="col">{tab === 'order' ? 'Phản hồi' : 'Kênh'}</th></tr></thead>
      <tbody>{page.visible.map(row => <tr key={row.MaDanhGia ?? row.MaDonHang + ':' + row.MaNV}>
        <th scope="row">{row.MaDonHang}</th><td>{row.TenBan ?? row.HoTen}</td><td>{row.DiemDanhGia ?? row.SoSao}/5</td>
        <td>{row.NoiDung ?? row.NhanXet ?? '—'}</td><td>{stamp(row.ThoiDiemDanhGia)}</td>
        <td>{tab === 'employee' ? channels[row.KenhDanhGia] : row.PhanHoiQuanLy ? <>
          <StatusBadge active>Đã phản hồi</StatusBadge><br />{row.PhanHoiQuanLy}<br /><small>{row.NguoiPhanHoi} · {stamp(row.ThoiDiemPhanHoi)}</small>
        </> : <><StatusBadge inactiveWarning>Chưa phản hồi</StatusBadge> <button className="kv-btn" onClick={() => setDialog({ type: 'reply', row })}>Phản hồi</button></>}</td>
      </tr>)}</tbody>
    </table></div>}
    {page.bar.total > 0 && <PaginationBar {...page.bar} />}
    </div></div>{dialog && <ReviewDialog dialog={dialog} orders={orders} managers={managers} actor={actor}
      close={() => setDialog(null)} saved={() => { setDialog(null); setReload(value => value + 1); }} />}
  </section>;
}
