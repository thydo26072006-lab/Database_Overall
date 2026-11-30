import { useEffect, useState } from 'react';
import { danhMucMon } from '../services/danhMucMon.js';
import { triggerMonApi } from '../services/triggerMon.js';
import { apiClient } from '../services/apiClient.js';
import { ActionButton, KpiGrid } from '../components/DashboardControls.jsx';
import { Icon } from '../components/Icons.jsx';
import './homePage.css';

const formatter = new Intl.NumberFormat('vi-VN');

export default function HomePage({ features, navigate, health, recheckHealth }) {
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([danhMucMon.list(controller.signal), triggerMonApi.list(controller.signal),
      apiClient('/bao-cao/tong-quan', { signal: controller.signal })])
      .then(([categories, items, business]) => {
        if (controller.signal.aborted) return;
        setData({ categories: categories.value, items: items.value, business: business.value });
        setFailed([categories, items, business].some(result => result.status === 'rejected'));
      });
    return () => controller.abort();
  }, [refresh]);

  const categories = data?.categories;
  const items = data?.items;
  const business = data?.business;
  const roots = categories?.filter(row => !row.maDanhMucCha).length;
  const selling = items?.filter(row => row.trangThaiKinhDoanh === 'DangBan').length;
  const sizeCount = items?.reduce((total, row) => total + row.sizes.length, 0);
  const count = value => value == null ? '—' : formatter.format(value);
  const kpis = [
    { label: 'Thực thu hôm nay', value: business ? count(business.ThucThuHomNay) + ' ₫' : '—', icon: 'report' },
    { label: 'Bàn đang phục vụ', value: count(business?.BanDangPhucVu), icon: 'menu' },
    { label: 'Hàng dưới định mức', value: count(business?.HangSapHet), icon: 'layers' },
    { label: 'Khuyến mại đang chạy', value: count(business?.KhuyenMaiDangChay), icon: 'layers' },
    { label: 'Đánh giá chờ phản hồi', value: count(business?.DanhGiaChoPhanHoi), icon: 'report' },
    { label: 'Danh mục món', value: count(categories?.length), detail: categories && `${count(roots)} gốc · ${count(categories.length - roots)} con`, icon: 'layers' },
    { label: 'Món thực đơn', value: count(items?.length), detail: items && `${count(selling)} đang bán · ${count(items.length - selling)} ngừng bán`, icon: 'menu' },
    { label: 'Cấu hình size', value: count(sizeCount), detail: { online: 'SQL Server đã kết nối', offline: 'Mất kết nối SQL Server', checking: 'Đang kiểm tra SQL Server' }[health], icon: 'database' },
  ];

  return (
    <section className="kv-shell home-page" aria-labelledby="home-title">
      <header className="home-hero">
        <div>
          <h1 id="home-title">Tổng quan</h1>
          <p>Theo dõi thực đơn, cấu hình size và phân công bàn theo ca ở một nơi.</p>
          <a className="kv-btn home-hero-action" href="/mon-va-size" onClick={navigate}>Mở thực đơn <Icon name="right" /></a>
        </div>
      </header>

      <section className="home-block" aria-labelledby="summary-title" aria-busy={data === null}>
        <div className="kv-toolbar"><h2 id="summary-title">Tình hình hiện tại</h2>
          <ActionButton icon="reload" disabled={data === null} onClick={() => { setData(null); setFailed(false); setRefresh(value => value + 1); recheckHealth(); }}>Tải lại</ActionButton>
        </div>
        {failed && <p className="kv-alert kv-error" role="alert">Không tải được một phần số liệu. Kiểm tra kết nối rồi tải lại.</p>}
        <KpiGrid items={kpis} />
      </section>

      <section className="home-block" aria-labelledby="features-title">
        <h2 id="features-title">Thao tác nhanh</h2>
        <div className="home-features">
          {features.map(({ path, label, icon, description, sql }) => (
            <a key={path} className="kv-card home-feature" href={path} onClick={navigate}>
              <div className="home-feature-head"><span className="kv-kpi-icon"><Icon name={icon} /></span><Icon name="right" /></div>
              <h3>{label}</h3>
              <p>{description}</p>
              <ul>{sql.map(name => <li key={name}><code>{name}</code></li>)}</ul>
            </a>
          ))}
        </div>
      </section>
      <section className="kv-card home-architecture">
        <div><h2>Kiến trúc hệ thống</h2><p>Giao diện gửi yêu cầu đến API để thực thi nghiệp vụ trong cơ sở dữ liệu.</p></div>
        <div aria-label="React, Express, SQL Server">
          <span>React</span><Icon name="right" /><span>Express</span><Icon name="right" /><span>SQL Server</span>
        </div>
      </section>
    </section>
  );
}
