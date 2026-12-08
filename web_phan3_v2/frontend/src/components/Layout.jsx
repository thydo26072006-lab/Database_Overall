import { routeHref } from '../services/pages-demo.js';

const NAV_ITEMS = [
  { path: '/', label: 'Tổng quan' },
  { path: '/danh-muc-mon', label: 'Danh mục món' },
  { path: '/mon-va-size', label: 'Món và size' },
  { path: '/phan-cong-theo-ca', label: 'Phân công theo ca' },
  { path: '/nhan-vien', label: 'Thông tin nhân viên' },
];

const HEALTH_TEXT = {
  checking: 'Đang kiểm tra',
  online: 'SQL Server · Đã kết nối',
  offline: 'SQL Server · Mất kết nối',
  demo: 'GitHub Pages · Dữ liệu mẫu chỉ đọc',
};

export default function Layout({ currentPath, navigate, health, children }) {
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a href={routeHref('/')} className="brand" onClick={navigate}>
            <span className="brand-mark">POS</span>
            <span>Quản lý gọi món</span>
          </a>

          <nav aria-label="Điều hướng chính">
            <ul className="nav-links">
              {NAV_ITEMS.map((item) => (
                <li key={item.path}>
                  <a
                    href={routeHref(item.path)}
                    onClick={navigate}
                    aria-current={currentPath === item.path ? 'page' : undefined}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <span className={`health-pill health-${health}`} role="status">
            <span className="health-dot" aria-hidden="true" />
            {HEALTH_TEXT[health] ?? HEALTH_TEXT.checking}
          </span>
        </div>
      </header>

      <main className="container">{children}</main>
    </>
  );
}
