import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/apiClient.js';
import { triggerMonApi } from '../services/triggerMon.js';
import StockDialog from '../components/StockDialog.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import './posPage.css';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const labels = { Trong: 'Trống', DangPhucVu: 'Đang phục vụ', TamNgung: 'Tạm ngừng', DaThanhToan: 'Đã thanh toán', DaHuy: 'Đã hủy', HieuLuc: 'Hiệu lực' };
const methods = { TienMat: 'Tiền mặt', ChuyenKhoan: 'Chuyển khoản', ViDienTu: 'Ví điện tử', The: 'Thẻ' };
const value = (form, name) => new FormData(form).get(name);
const send = (path, method, body) => apiClient(path, { method, body });
const dateText = value => value?.replace('T', ' ') ?? '—';

function Tiles({ tables, action, edit }) {
  return <div className="pos-tiles">{tables.map(table => <article className="kv-card pos-tile" key={table.MaBan}>
    <strong>{table.TenBan}</strong><span>{labels[table.TrangThaiBan]} · {table.SoGhe ?? '—'} ghế</span>
    {table.TrangThaiBan !== 'TamNgung' && action(table)}
    {edit && <button className="kv-btn" onClick={() => edit(table)}>Sửa bàn</button>}
  </article>)}</div>;
}

export function PhongBanPage({ navigate }) {
  const [tables, setTables] = useState([]);
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialogError, setDialogError] = useState('');
  useEffect(() => { apiClient('/ban').then(setTables).catch(e => setError(e.message)); }, []);

  async function save(form) {
    const number = name => value(form, name) === '' ? null : Number(value(form, name));
    setBusy(true); setDialogError('');
    try {
      await send(editor.MaBan ? '/ban/' + editor.MaBan : '/ban', editor.MaBan ? 'PUT' : 'POST', {
        maBan: editor.MaBan ?? value(form, 'maBan'), tenBan: value(form, 'tenBan'),
        soGhe: number('soGhe'), soThuTu: number('soThuTu'),
        ghiChu: value(form, 'ghiChu') || null, trangThaiHoatDong: value(form, 'trangThai'),
      });
      setEditor(null); setError('');
      await apiClient('/ban').then(setTables).catch(e => setError(e.message));
    } catch (e) { setDialogError(e.message); }
    finally { setBusy(false); }
  }
  function edit(next) { setEditor(next); setDialogError(''); }
  return <section className="kv-shell">
    <div className="kv-toolbar"><h1>Phòng bàn</h1><button className="kv-btn kv-primary" onClick={() => edit({})}>Thêm bàn</button></div>
    {error && <p role="alert" className="kv-alert kv-error">{error}</p>}
    <Tiles tables={tables} edit={edit} action={table => <a className="kv-btn kv-primary" href={'/pos?ban=' + encodeURIComponent(table.MaBan)} onClick={navigate}>Mở tại POS</a>} />
    {editor && <StockDialog title={editor.MaBan ? 'Sửa bàn' : 'Thêm bàn'} busy={busy} error={dialogError} onClose={() => setEditor(null)} onSave={save}>
      <div className="stock-form">
        {!editor.MaBan && <label>Mã bàn<input name="maBan" required maxLength={30} pattern="[-A-Za-z0-9_]+" /></label>}
        <label>Tên bàn<input name="tenBan" required maxLength={200} defaultValue={editor.TenBan} /></label>
        <label>Số ghế<input name="soGhe" type="number" min="1" defaultValue={editor.SoGhe ?? ''} /></label>
        <label>Thứ tự<input name="soThuTu" type="number" min="0" defaultValue={editor.SoThuTu ?? ''} /></label>
        <label>Trạng thái<select name="trangThai" defaultValue={editor.TrangThaiHoatDong}><option value="HoatDong">Hoạt động</option><option value="TamNgung">Tạm ngừng</option></select></label>
        <label>Ghi chú<input name="ghiChu" maxLength={2000} defaultValue={editor.GhiChu ?? ''} /></label>
      </div>
    </StockDialog>}
  </section>;
}

export default function PosPage({ actor, navigate }) {
  const [tables, setTables] = useState([]);
  const [tableId, setTableId] = useState(() => new URLSearchParams(location.search).get('ban') ?? '');
  const [orders, setOrders] = useState([]);
  const [staff, setStaff] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [menu, setMenu] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [order, setOrder] = useState(null);
  const [tab, setTab] = useState('tables');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [promo, setPromo] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const foodInput = useRef(null);
  const customerInput = useRef(null);
  const orderKey = order && '/pos/don-hang/' + order.MaDonHang;
  const editable = order?.TrangThaiDonHang === 'DangPhucVu';
  const locked = order?.TrangThaiUuDai === 'DaXacNhan';
  const table = tables.find(row => row.MaBan === tableId);
  const activePromo = promotions.find(row => row.MaKM === promo);
  const availablePromos = promotions.filter(row => row.KichHoat && row.HieuLuc === 'Current'
    && (!(row.ChiApDungThanhVien || row.SoLanToiDaMoiKhach != null) || order?.MaKH));
  const subtotal = order?.lines.reduce((sum, row) => sum + row.SoLuong * row.DonGiaTaiThoiDiemBan, 0) ?? 0;
  const discount = order?.offers.filter(row => ['DaChot', 'DaXacNhan'].includes(row.TrangThaiApDung))
    .reduce((sum, row) => sum + Number(row.SoTienGiam), 0) ?? 0;

  useEffect(() => {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    Promise.all([apiClient('/ban', options), triggerMonApi.list(abort.signal), apiClient('/khach-hang', options),
      apiClient('/tham-chieu/nhan-vien-vai-tro', options), apiClient('/khuyen-mai', options)])
      .then(([b, m, c, s, p]) => { setTables(b); setMenu(m); setCustomers(c); setStaff(s); setPromotions(p); })
      .catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    if (!tableId) return;
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const encoded = encodeURIComponent(tableId);
    Promise.all([apiClient('/pos/don-hang?maBan=' + encoded, options), apiClient('/pos/ban/' + encoded + '/phan-cong-kha-dung', options)])
      .then(async ([list, available]) => {
        const open = list.find(row => row.TrangThaiDonHang === 'DangPhucVu');
        const detail = open && await apiClient('/pos/don-hang/' + open.MaDonHang, options);
        if (!abort.signal.aborted) { setOrders(list); setShifts(available); setOrder(detail ?? null); }
      })
      .catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [tableId]);

  useEffect(() => {
    const shortcut = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || dialog) return;
      if (event.key === 'F3') { event.preventDefault(); setTab('menu'); requestAnimationFrame(() => foodInput.current?.focus()); }
      if (event.key === 'F4' && editable) { event.preventDefault(); customerInput.current?.focus(); }
      if (event.key === 'F9' && editable && order.lines.length && !busy) { event.preventDefault(); setError(''); setDialog({ type: 'pay' }); }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [busy, dialog, editable, order]);

  async function run(operation) {
    setBusy(true); setError('');
    try { await operation(); setDialog(null); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function selectTable(next) {
    if (next === tableId) return;
    setError(''); setTableId(next); setOrder(null); setOrders([]); setShifts([]); setPromo(''); setCustomerSearch('');
  }
  function showDialog(type, data) { setError(''); setDialog({ type, data }); }
  async function loadOrder(id) { setOrder(await apiClient('/pos/don-hang/' + id)); }
  async function refreshTable() {
    const [b, history] = await Promise.all([apiClient('/ban'), apiClient('/pos/don-hang?maBan=' + encodeURIComponent(tableId))]);
    setTables(b); setOrders(history);
  }
  function mutate(suffix, method, body, refresh = false) {
    return run(async () => {
      await send(orderKey + suffix, method, body);
      await loadOrder(order.MaDonHang);
      if (refresh) await refreshTable();
    });
  }
  function actorSelect(name, role, required = true) {
    return <select name={name} required={required} defaultValue={actor?.[role] ? actor.maNV : ''}>
      <option value="">Chọn nhân viên</option>{staff.filter(row => row[role]).map(row => <option key={row.maNV} value={row.maNV}>{row.hoTen} ({row.maNV})</option>)}
    </select>;
  }
  const selling = menu.filter(row => row.trangThaiKinhDoanh === 'DangBan' && row.sizes.some(size => size.trangThaiSize === 'DangBan'));
  const menuRows = selling.filter(row => (!category || row.tenDanhMuc === category) &&
    [row.tenMon, row.maMon].some(word => word.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi').trim())));
  const customerRows = customers.filter(row => [row.HoTen, row.SoDienThoai, row.MaKH].some(word =>
    word?.toLocaleLowerCase('vi').includes(customerSearch.toLocaleLowerCase('vi').trim())) || row.MaKH === order?.MaKH);
  const drinks = order?.lines.filter(line => !line.STTDongMonChinh && menu.find(item => item.maMon === line.MaMon)?.loaiMon === 'DoUong') ?? [];
  const modalTitle = { add: 'Thêm món vào đơn', edit: 'Sửa dòng món', pay: 'Thanh toán', reissue: 'Phát hành lại hóa đơn', review: 'Đánh giá đơn', unpromo: 'Hủy xác nhận khuyến mại' };

  function saveDialog(form) {
    const get = name => value(form, name);
    const row = dialog.data;
    if (dialog.type === 'add') {
      const parent = drinks.find(line => line.STT === Number(get('sttCha')));
      return mutate('/dong-mon', 'POST', { maMon: row.maMon, maSize: get('size'),
        soLuong: Number(get('soLuong')) * (parent?.SoLuong ?? 1), sttCha: parent?.STT ?? null, ghiChu: get('ghiChu') || null });
    }
    if (dialog.type === 'edit') return mutate('/dong-mon/' + row.STT, 'PATCH', { soLuong: Number(get('soLuong')), ghiChu: get('ghiChu') || null });
    if (dialog.type === 'pay') return mutate('/thanh-toan', 'POST', {
      maNV: get('maNV'), phuongThuc: get('phuongThuc'), diemSuDung: Number(get('diemSuDung') || 0),
      doses: order.variableDoses.map(dose => ({
        stt: dose.STT, maHangHoa: dose.MaHangHoa,
        dinhLuong: (Number(dose.DinhLuongCoSo) * Number(get(dose.STT + ':' + dose.MaHangHoa)) / 100).toFixed(6),
      })),
    }, true);
    if (dialog.type === 'reissue') return run(async () => {
      await send('/pos/hoa-don/' + row.MaHoaDon + '/phat-hanh-lai', 'POST', { maNV: get('maNV'), lyDo: get('lyDo') });
      await loadOrder(order.MaDonHang);
    });
    if (dialog.type === 'review') return mutate('/danh-gia', 'POST', { diem: Number(get('diem')), noiDung: get('noiDung') || null,
      maQuanLy: get('maQuanLy') || null, phanHoi: get('phanHoi') || null });
    return mutate('/xac-nhan-km', 'DELETE', { maNV: get('maNV'), lyDo: get('lyDo') });
  }

  return <section className="pos-screen">
    <header className="pos-header"><a href="/" onClick={navigate} className="kv-btn">← Quản lý</a><h1>Thu ngân</h1></header>
    {error && !dialog && <p role="alert" className="kv-alert kv-error">{error}</p>}
    <div className="pos-columns">
      <section className="pos-panel">
        <div className="pos-tabs" aria-label="Danh sách tại quầy">
          <button className={'kv-btn ' + (tab === 'tables' ? 'kv-primary' : '')} aria-pressed={tab === 'tables'} onClick={() => setTab('tables')}>Phòng bàn</button>
          <button className={'kv-btn ' + (tab === 'menu' ? 'kv-primary' : '')} aria-pressed={tab === 'menu'} onClick={() => setTab('menu')}>Thực đơn</button>
        </div>
        {tab === 'tables' ? <Tiles tables={tables} action={row => <button className="kv-btn" disabled={busy} aria-pressed={tableId === row.MaBan} onClick={() => selectTable(row.MaBan)}>Chọn {row.TenBan}</button>} /> :
          <>
            <div className="pos-form">
              <label>Tìm món (F3)<input ref={foodInput} value={search} onChange={e => setSearch(e.target.value)} /></label>
              <label>Danh mục<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Tất cả</option>
                {[...new Set(selling.map(row => row.tenDanhMuc).filter(Boolean))].map(name => <option key={name}>{name}</option>)}
              </select></label>
            </div>
            {!menuRows.length && <p>Không tìm thấy món đang bán.</p>}
            <div className="pos-tiles">{menuRows.map(row => <article key={row.maMon} className="pos-tile kv-card">
              <strong>{row.tenMon}</strong>{row.sizes.filter(size => size.trangThaiSize === 'DangBan').map(size =>
                <span key={size.maSize}>{size.maSize} · {money.format(size.giaBan)}
                  {size.soPhanCoTheLam != null && ' · pha được ' + size.soPhanCoTheLam + ' phần'}</span>)}
              <button className="kv-btn" disabled={!editable || locked || busy || row.loaiMon === 'Topping' && !drinks.length}
                onClick={() => showDialog('add', row)}>Chọn món</button>
            </article>)}</div>
          </>}
      </section>
      <section className="pos-panel">
        <h2>{table?.TenBan ?? 'Đơn tại bàn'}</h2>
        {!table && <p>Chọn một bàn để mở hoặc tiếp tục đơn.</p>}
        {table && !order && table.TrangThaiBan !== 'TamNgung' && <div className="pos-stack">
          {!shifts.length && <form className="pos-form" onSubmit={e => {
            e.preventDefault(); const maNV = value(e.currentTarget, 'maNV');
            run(async () => {
              const path = '/pos/ban/' + tableId;
              await send(path + '/phan-cong-hom-nay', 'POST', { maNV });
              setShifts(await apiClient(path + '/phan-cong-kha-dung'));
            });
          }}>
            <label>Phục vụ ca hôm nay{actorSelect('maNV', 'phucVu')}</label>
            <button className="kv-btn" disabled={busy}>Tạo nhanh ca và phân công</button>
          </form>}
          {shifts.length > 0 && <form className="pos-form" onSubmit={e => {
            e.preventDefault(); const maNV = value(e.currentTarget, 'maNV'); const guests = value(e.currentTarget, 'soKhach');
            run(async () => {
              const result = await send('/pos/don-hang', 'POST', { maBan: tableId, maNV, soKhach: guests ? Number(guests) : null });
              await loadOrder(result.MaDonHang); await refreshTable(); setTab('menu');
            });
          }}>
            <label>Nhân viên / ca<select name="maNV" required>{shifts.map(row => <option key={row.MaNV + row.MaCa} value={row.MaNV}>
              {row.HoTen} · {row.GioBatDau}–{row.GioKetThuc}</option>)}</select></label>
            <label>Số khách<input name="soKhach" type="number" min="1" /></label>
            <button className="kv-btn kv-primary" disabled={busy}>Mở đơn</button>
          </form>}
        </div>}
        {order && <>
          <p>{labels[order.TrangThaiDonHang]} · {order.MaNVTao} · {dateText(order.ThoiDiemTao)}</p>
          {editable && <form className="pos-form" onSubmit={event => {
            event.preventDefault(); const guests = value(event.currentTarget, 'soKhach');
            mutate('', 'PATCH', { soKhach: guests ? Number(guests) : null });
          }}>
            <label>Số khách<input key={order.MaDonHang} name="soKhach" type="number" min="1" max="2147483647" defaultValue={order.SoKhach ?? ''} /></label>
            <button className="kv-btn" disabled={busy}>Lưu số khách</button>
          </form>}
          {editable && <form className="pos-form" onSubmit={e => {
            e.preventDefault(); mutate('/khach-hang', 'PATCH', { maKH: value(e.currentTarget, 'maKH') || null });
          }}>
            <label>Tìm khách hàng (F4)<input ref={customerInput} value={customerSearch} onChange={e => setCustomerSearch(e.target.value)} /></label>
            <label>Khách hàng<select key={order.MaDonHang + order.MaKH + customerSearch} name="maKH" defaultValue={order.MaKH ?? ''}>
              <option value="">Khách lẻ</option>{customerRows.map(row => <option value={row.MaKH} key={row.MaKH}>{row.HoTen} · {row.SoDienThoai} · {row.DiemHienCo} điểm</option>)}
            </select></label><button className="kv-btn" disabled={busy || locked}>Lưu khách</button>
          </form>}
          {!editable && order.HoTen && <p>Khách hàng {order.HoTen} · dùng {order.DiemSuDung} điểm · cộng {order.DiemDuocCong} điểm</p>}
          {!order.lines.length && <p>Chưa có món trong đơn.</p>}
          <ul className="pos-lines">{order.lines.map(row => <li key={row.STT}>
            <div><strong>{row.TenMonTaiThoiDiemBan} · {row.MaSizeChon}</strong>
              <div>{row.SoLuong} × {money.format(row.DonGiaTaiThoiDiemBan)}
                {row.STTDongMonChinh && ' · kèm dòng ' + row.STTDongMonChinh}</div>
              {row.GhiChu && <small>{row.GhiChu}</small>}</div>
            {editable && !locked && <div className="pos-tabs"><button className="kv-btn" disabled={busy} onClick={() => showDialog('edit', row)}>Sửa</button>
              <button className="kv-btn" disabled={busy} onClick={() => showDialog('delete', row)}>Xóa</button></div>}
          </li>)}</ul>
          {editable && order.lines.length > 0 && <section className="pos-stack">
            {locked ? <div className="pos-tabs"><span>Khuyến mại đã xác nhận</span>
              <button className="kv-btn" disabled={busy} onClick={() => showDialog('unpromo')}>Hủy xác nhận</button></div> :
              <form className="pos-form" onSubmit={e => {
                e.preventDefault(); const form = e.currentTarget;
                mutate('/xac-nhan-km', 'POST', { maKM: promo, stt: Number(value(form, 'stt')), maNV: value(form, 'maNV') });
              }}>
                <label>Khuyến mại<select value={promo} onChange={e => setPromo(e.target.value)}><option value="">Chọn chương trình</option>
                  {availablePromos.map(row => <option key={row.MaKM} value={row.MaKM}>{row.TenKM}</option>)}</select></label>
                {activePromo && <>
                  <label>Điều kiện<select name="stt" required>{activePromo.DieuKien.map(row => <option key={row.STTDieuKien} value={row.STTDieuKien}>
                    Mức {row.STTDieuKien} · {row.NguongTienDon != null ? money.format(row.NguongTienDon) : row.SoLuongMuaToiThieu + ' món tối thiểu'}
                  </option>)}</select></label><label>Người xác nhận{actorSelect('maNV', 'thuNgan')}</label>
                  <button className="kv-btn" disabled={busy}>Xác nhận khuyến mại</button>
                </>}
              </form>}
            <dl className="pos-totals">
              <div><dt>Tiền món</dt><dd>{money.format(subtotal)}</dd></div>
              <div><dt>Khuyến mại</dt><dd>{money.format(discount)}</dd></div>
              <div><dt>Tạm tính trước đổi điểm</dt><dd>{money.format(subtotal - discount)}</dd></div>
            </dl>
          </section>}
          {editable && <div className="pos-tabs">
            <button className="kv-btn kv-primary" disabled={busy || !order.lines.length} onClick={() => showDialog('pay')}>Thanh toán (F9)</button>
            <button className="kv-btn" disabled={busy} onClick={() => showDialog('cancel')}>Hủy đơn</button>
          </div>}
          {order.TrangThaiDonHang === 'DaThanhToan' && <details className="pos-history" open>
            <summary>Hóa đơn và đánh giá</summary>
            {order.invoices.map(row => <div className="pos-history-item" key={row.MaHoaDon}>
              <strong>{row.MaHoaDon}</strong> · {labels[row.TrangThaiHoaDon]} · {money.format(row.SoTienThanhToan)} · {methods[row.PhuongThuc] ?? 'Không thu tiền'}
              {row.LyDoHuy && <div>Lý do hủy: {row.LyDoHuy}</div>}
              {row.TrangThaiHoaDon === 'HieuLuc' && <button className="kv-btn" disabled={busy} onClick={() => showDialog('reissue', row)}>Phát hành lại</button>}
            </div>)}
            {order.reviews.map(row => <div key={row.MaDanhGia}>{row.DiemDanhGia}/5 · {row.NoiDung || 'Không có nhận xét'}{row.PhanHoiQuanLy && <p>Phản hồi: {row.PhanHoiQuanLy}</p>}</div>)}
            {!order.reviews[0]?.PhanHoiQuanLy && <button className="kv-btn" disabled={busy} onClick={() => showDialog('review', order.reviews[0])}>{order.reviews.length ? 'Phản hồi đánh giá' : 'Thêm đánh giá'}</button>}
          </details>}
        </>}
        {orders.length > 0 && <details className="pos-history">
          <summary>Đơn gần đây tại bàn</summary>
          {orders.map(row => <button className="kv-btn" key={row.MaDonHang} disabled={busy || order?.MaDonHang === row.MaDonHang}
            onClick={() => run(() => loadOrder(row.MaDonHang))}>{dateText(row.ThoiDiemTao)} · {labels[row.TrangThaiDonHang]}</button>)}
          {order?.TrangThaiDonHang !== 'DangPhucVu' && !orders.some(row => row.TrangThaiDonHang === 'DangPhucVu') &&
            <button className="kv-btn" onClick={() => setOrder(null)}>Về bàn để mở đơn mới</button>}
        </details>}
      </section>
    </div>
    {dialog && (['delete', 'cancel'].includes(dialog.type) ?
      <ConfirmDialog title={dialog.type === 'delete' ? 'Xóa dòng món' : 'Hủy đơn'} confirmLabel={dialog.type === 'delete' ? 'Xóa' : 'Hủy đơn'}
        busy={busy} error={error} onCancel={() => { setDialog(null); setError(''); }}
        onConfirm={() => dialog.type === 'delete' ? mutate('/dong-mon/' + dialog.data.STT, 'DELETE') : mutate('/huy', 'POST', {}, true)}>
        {dialog.type === 'delete' ? 'Xóa món này và topping đi kèm khỏi đơn?' : 'Xác nhận hủy đơn đang phục vụ tại bàn?'}
      </ConfirmDialog> :
      <StockDialog title={modalTitle[dialog.type]} submitLabel={dialog.type === 'pay' ? 'Xác nhận thanh toán' : 'Lưu'} busy={busy} error={error}
        onClose={() => { setDialog(null); setError(''); }} onSave={saveDialog}>
        <div className="stock-form">
          {dialog.type === 'add' && <>
            <label>Size<select name="size" required>{dialog.data.sizes.filter(row => row.trangThaiSize === 'DangBan').map(row =>
              <option key={row.maSize} value={row.maSize}>{row.maSize} · {money.format(row.giaBan)}</option>)}</select></label>
            {dialog.data.loaiMon === 'Topping' && <label>Món uống đi kèm<select name="sttCha" required>{drinks.map(row => <option key={row.STT} value={row.STT}>
              Dòng {row.STT} · {row.TenMonTaiThoiDiemBan}</option>)}</select></label>}
          </>}
          {['add', 'edit'].includes(dialog.type) && <>
            <label>{dialog.type === 'add' && dialog.data.loaiMon === 'Topping' ? 'Số phần mỗi ly' : 'Số lượng'}
              <input name="soLuong" type="number" min="1" max="10000" required defaultValue={dialog.data.SoLuong ?? 1} /></label>
            <label>Ghi chú<input name="ghiChu" maxLength={2000} defaultValue={dialog.data.GhiChu ?? ''} /></label>
          </>}
          {dialog.type === 'pay' && <>
            <label>Thu ngân{actorSelect('maNV', 'thuNgan')}</label>
            <label>Phương thức<select name="phuongThuc">{Object.entries(methods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <label>Điểm sử dụng ({order.DiemHienCo ?? 0} hiện có)
              <input name="diemSuDung" type="number" min="0" max={order.DiemHienCo ?? 0} defaultValue="0" disabled={!order.MaKH || locked} /></label>
            {order.variableDoses.map(row => <label key={row.STT + ':' + row.MaHangHoa}>
              Dòng {row.STT} · {row.TenHangHoa} (% mức chuẩn {row.DinhLuongCoSo} {row.DonViTinh}/phần)
              <input name={row.STT + ':' + row.MaHangHoa} type="number" step="1" min="0" max="120" defaultValue="100" required />
            </label>)}
          </>}
          {['reissue', 'unpromo'].includes(dialog.type) && <>
            <label>{dialog.type === 'reissue' ? 'Thu ngân' : 'Quản lý'}{actorSelect('maNV', dialog.type === 'reissue' ? 'thuNgan' : 'quanLy')}</label>
            <label>Lý do<input name="lyDo" required maxLength={2000} /></label>
          </>}
          {dialog.type === 'review' && <>
            <label>Số sao<input name="diem" type="number" required min="1" max="5" defaultValue={dialog.data?.DiemDanhGia ?? 5} readOnly={!!dialog.data} /></label>
            <label>Nhận xét<textarea name="noiDung" maxLength={2000} defaultValue={dialog.data?.NoiDung ?? ''} readOnly={!!dialog.data} /></label>
            <label>Quản lý phản hồi{actorSelect('maQuanLy', 'quanLy', !!dialog.data)}</label>
            <label>Phản hồi<textarea name="phanHoi" maxLength={2000} defaultValue={dialog.data?.PhanHoiQuanLy ?? ''} required={!!dialog.data} /></label>
          </>}
        </div>
      </StockDialog>)}
  </section>;
}
