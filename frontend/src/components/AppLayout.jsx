import StaffContextBar from './StaffContextBar.jsx';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import '../styles/layout.css';

const sections = [
  { label: 'Thực đơn', icon: 'menu', links: [['/mon-va-size', 'Món và size'], ['/danh-muc-mon', 'Danh mục món']] },
  { label: 'Kho hàng', icon: 'box', links: [['/kho/hang-hoa', 'Hàng hóa và tồn kho'], ['/kho/phieu-kho', 'Phiếu kho']] },
  { label: 'Khách hàng', icon: 'user', links: [['/khach-hang', 'Danh sách khách hàng'], ['/khach-hang/danh-gia', 'Đánh giá và phản hồi'], ['/thiet-lap/tich-diem', 'Chính sách tích điểm'], ['/khuyen-mai', 'Khuyến mại']] },
  { label: 'Nhân viên', icon: 'users', links: [['/nhan-vien', 'Hồ sơ nhân viên'], ['/nhan-vien/lich-ca', 'Lịch làm việc']] },
  { label: 'Bán hàng', icon: 'receipt', links: [['/phong-ban', 'Phòng bàn'], ['/pos', 'Thu ngân'], ['/don-hang', 'Đơn hàng và hóa đơn']] },
  { label: 'Báo cáo', icon: 'report', links: [['/bao-cao/cuoi-ngay', 'Cuối ngày'], ['/bao-cao/hang-hoa', 'Hàng hóa và thực đơn'], ['/phan-cong-theo-ca', 'Phân công theo ca']] },
];

const healthLabels = { checking: 'Đang kiểm tra', online: 'Đã kết nối', offline: 'Mất kết nối' };

export default function AppLayout({ currentPath, navigate, health, onActorChange, children }) {
  const [open, setOpen] = useState(null);
  const navigation = useRef(null);

  useEffect(() => { setOpen(null); }, [currentPath]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!navigation.current?.contains(event.target)) setOpen(null);
    }
    function escape(event) {
      if (event.key !== 'Escape') return;
      navigation.current?.querySelector('[aria-expanded="true"]')?.focus();
      setOpen(null);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function follow(event) {
    setOpen(null);
    navigate(event);
  }

  if (currentPath === '/pos') {
    return <main id="app-content" tabIndex={-1}>{children}</main>;
  }

  return (
    <>
      <a className="app-skip-link" href="#app-content">Đến nội dung chính</a>
      <header className="app-header">
        <div className="app-header-inner">
          <a className="app-name" href="/" onClick={follow}><span><Icon name="brand" /></span>Quản lý gọi món</a>
          <nav aria-label="Điều hướng chính" ref={navigation}>
            <ul className="app-nav">
              <li><a href="/" onClick={follow} aria-current={currentPath === '/' ? 'page' : undefined}><Icon name="home" />Tổng quan</a></li>
              {sections.map(({ label, icon, links }) => (
                <li key={label}>
                  <button type="button" aria-expanded={open === label}
                    className={links.some(([path]) => path === currentPath) ? 'app-nav-active' : undefined}
                    onClick={() => setOpen(open === label ? null : label)}>
                    <Icon name={icon} />{label}<Icon name="down" />
                  </button>
                  {open === label && (
                    <ul className="app-nav-list">
                      {links.map(([path, title]) => (
                        <li key={path}><a href={path} onClick={follow} aria-current={path === currentPath ? 'page' : undefined}>{title}</a></li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <div className="app-actions">
            <span className={`app-health app-health-${health}`} role="status"><Icon name="dot" />SQL Server<span className="app-health-label"> · {healthLabels[health]}</span></span>
            <a className="kv-btn app-shortcut" href="/pos" onClick={follow}>Thu ngân</a>
          </div>
        </div>
        <StaffContextBar onChange={onActorChange} />
      </header>
      <main id="app-content" className="app-content" tabIndex={-1}>{children}</main>
      <footer className="app-footer">
        <span>Quản lý gọi món</span>
        <button type="button" className="kv-btn" onClick={() => window.scrollTo(0, 0)}>Về đầu trang</button>
      </footer>
    </>
  );
}
