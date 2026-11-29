import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient.js';
import { ActionButton, FilterSidebar, KpiGrid } from '../components/DashboardControls.jsx';

const count = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6 });
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const date = value => value?.split('-').reverse().join('/');
const stamp = value => date(value.slice(0, 10)) + ' ' + value.slice(11);
const methodNames = { TienMat: 'Tiền mặt', ChuyenKhoan: 'Chuyển khoản', ViDienTu: 'Ví điện tử', The: 'Thẻ', KhongThuTien: 'Không thu tiền' };
const dailyColumns = [['NgayThanhToan', 'Ngày', date], ['SoGiaoDich', 'Giao dịch', count.format],
  ['SoGiaoDichThuTien', 'Có thu tiền', count.format], ['SoGiaoDichKhongThuTien', '0 đồng', count.format], ['TongTienThucThu', 'Thực thu', currency.format]];
const transactionColumns = [['MaThanhToan', 'Mã thanh toán'], ['MaDonHang', 'Mã đơn'], ['ThoiGianThanhToan', 'Thời gian', stamp],
  ['PhuongThuc', 'Phương thức', value => methodNames[value] ?? value], ['MaNVThuNgan', 'Thu ngân'], ['SoTienThanhToan', 'Thực thu', currency.format]];
const inventoryColumns = [['MaHangHoa', 'Mã hàng'], ['TenHangHoa', 'Hàng hóa'], ['DonViTinh', 'Đơn vị'],
  ['SoPhieuDaGhiSo', 'Số phiếu', count.format], ['TongTangTrongKy', 'Tăng', count.format],
  ['TongGiamTrongKy', 'Giảm', count.format], ['BienDongRongTrongKy', 'Biến động ròng', count.format]];
const categoryColumns = [['TenDanhMuc', 'Danh mục'], ['SoMonDangBan', 'Số món', count.format],
  ['SoLuaChonSize', 'Lựa chọn size', count.format], ['GiaThapNhat', 'Thấp nhất', currency.format],
  ['GiaCaoNhat', 'Cao nhất', currency.format], ['GiaTrungBinhMoiSize', 'Trung bình', currency.format]];
const priceColumns = [['MaMon', 'Mã món'], ['TenMon', 'Tên món'], ['SoSizeDangBan', 'Số size đang bán', count.format],
  ['GiaTrungBinhMon', 'Giá trung bình', currency.format]];

function DataTable({ columns, rows, rowKey }) {
  if (!rows?.length) return <p className="kv-card report-empty">Không có dữ liệu trong phạm vi này.</p>;
  return <div className="kv-card kv-scroll"><table className="kv-table">
    <thead><tr>{columns.map(([key, title]) => <th key={key} scope="col">{title}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row[rowKey]}>{columns.map(([key, , format]) =>
      <td key={key}>{row[key] == null ? '—' : format ? format(row[key]) : row[key]}</td>)}</tr>)}</tbody>
  </table></div>;
}

function saveCsv(filename, columns, rows) {
  const escape = value => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+@\t\r\n-]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const lines = [columns.map(([, title]) => escape(title)).join(','),
    ...rows.map(row => columns.map(([key]) => escape(row[key])).join(','))];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function useReport(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  async function load(params = '') {
    setBusy(true); setError(''); setData(null);
    try { setData(await apiClient(path + params)); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return { data, error, busy, load };
}

function DateFilter({ onSubmit, busy, children }) {
  const [day] = useState(today);
  return <FilterSidebar label="Bộ lọc báo cáo" mobileLabel="Khoảng ngày và bộ lọc" defaultOpen>
    <form className="report-filter" onSubmit={event => {
      event.preventDefault();
      const values = new URLSearchParams(new FormData(event.currentTarget));
      for (const [key, value] of values) if (!value) values.delete(key);
      onSubmit('?' + values);
    }}>
      <label>Từ ngày<input type="date" name="tuNgay" defaultValue={day} required /></label>
      <label>Đến ngày<input type="date" name="denNgay" defaultValue={day} required /></label>
      {children}
      <button className="kv-btn kv-primary" disabled={busy}>Xem báo cáo</button>
      <small>Tối đa 366 ngày mỗi lần.</small>
    </form>
  </FilterSidebar>;
}

function Tabs({ tabs, selected, onChange }) {
  return <div className="pos-tabs report-tabs">{tabs.map(([key, label]) => <button key={key} className={'kv-btn ' + (selected === key ? 'kv-primary' : '')}
    aria-pressed={selected === key} onClick={() => onChange(key)}>{label}</button>)}</div>;
}

export function DailyRevenueReportPage() {
  const report = useReport('/bao-cao/cuoi-ngay');
  const [tab, setTab] = useState('daily');
  useEffect(() => { const day = today(); report.load('?tuNgay=' + day + '&denNgay=' + day); }, []);
  const { daily, transactions } = report.data ?? {};
  function sum(key) { return daily?.reduce((total, row) => total + Number(row[key]), 0) ?? 0; }
  const rows = tab === 'daily' ? daily : transactions;
  const columns = tab === 'daily' ? dailyColumns : transactionColumns;
  const metrics = [
    { label: 'Tổng thực thu', value: currency.format(sum('TongTienThucThu')), icon: 'report' },
    { label: 'Tổng giao dịch', value: count.format(sum('SoGiaoDich')), icon: 'layers' },
    { label: 'Giao dịch thu tiền', value: count.format(sum('SoGiaoDichThuTien')), icon: 'layers' },
    { label: 'Giao dịch 0 đồng', value: count.format(sum('SoGiaoDichKhongThuTien')), icon: 'layers' },
  ];
  return <section className="kv-shell">
    <h1>Báo cáo cuối ngày</h1>
    <div className="report-layout">
      <DateFilter onSubmit={report.load} busy={report.busy} />
      <div className="report-results" aria-busy={report.busy}>
        {report.error && <p role="alert" className="kv-alert kv-error">{report.error}</p>}
        {report.busy && <p role="status">Đang tải báo cáo…</p>}
        {daily && <>
          <KpiGrid items={metrics} />
          <div className="kv-toolbar"><Tabs selected={tab} onChange={setTab} tabs={[['daily', 'Theo ngày'], ['transactions', 'Chi tiết giao dịch thanh toán']]} />
            <ActionButton disabled={!rows.length} onClick={() => saveCsv(tab === 'daily' ? 'bao-cao-cuoi-ngay.csv' : 'giao-dich-thanh-toan.csv', columns, rows)}>Xuất CSV</ActionButton></div>
          <DataTable columns={columns} rows={rows} rowKey={tab === 'daily' ? 'NgayThanhToan' : 'MaThanhToan'} />
        </>}
      </div>
    </div>
  </section>;
}

export function InventoryMenuReportPage() {
  const [tab, setTab] = useState('inventory');
  const [goods, setGoods] = useState([]);
  const [goodsError, setGoodsError] = useState('');
  const inventory = useReport('/bao-cao/bien-dong-kho');
  const prices = useReport('/bao-cao/thuc-don');
  useEffect(() => {
    const day = today();
    inventory.load('?tuNgay=' + day + '&denNgay=' + day);
    apiClient('/kho/hang-hoa').then(setGoods).catch(e => setGoodsError(e.message));
  }, []);
  const report = tab === 'inventory' ? inventory : prices;
  return <section className="kv-shell">
    <h1>Báo cáo hàng hóa và thực đơn</h1>
    <Tabs selected={tab} onChange={next => { setTab(next); if (next === 'prices') prices.load(); }}
      tabs={[['inventory', 'Biến động kho theo kỳ'], ['prices', 'Phân tích giá thực đơn']]} />
    <div className={tab === 'inventory' ? 'report-layout' : 'report-layout-prices'}>
      <div hidden={tab !== 'inventory'}>
        <DateFilter onSubmit={inventory.load} busy={inventory.busy}>
          <label>Mặt hàng<select name="maHangHoa"><option value="">Tất cả</option>{goods.map(row =>
            <option key={row.MaHangHoa} value={row.MaHangHoa}>{row.TenHangHoa}</option>)}</select></label>
          {goodsError && <small role="alert">{goodsError}</small>}
        </DateFilter>
      </div>
      <div className="report-results" aria-busy={report.busy}>
        {report.error && <p role="alert" className="kv-alert kv-error">{report.error}</p>}
        {report.busy && <p role="status">Đang tải báo cáo…</p>}
        {report.data && (tab === 'inventory' ?
          <DataTable columns={inventoryColumns} rows={inventory.data} rowKey="MaHangHoa" /> :
          <>
            <h2>Giá các size đang bán theo danh mục</h2>
            <DataTable columns={categoryColumns} rows={prices.data.categories} rowKey="MaDanhMuc" />
            <h2>Món có giá trung bình cao hơn trung bình thực đơn</h2>
            <DataTable columns={priceColumns} rows={prices.data.aboveAverage} rowKey="MaMon" />
          </>)}
      </div>
    </div>
  </section>;
}
