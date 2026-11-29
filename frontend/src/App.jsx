import { useCallback, useEffect, useRef, useState } from 'react';
import AppLayout from './components/AppLayout.jsx';
import HomePage from './pages/HomePage.jsx';
import DanhMucMonPage from './pages/DanhMucMonPage.jsx';
import TriggerMonPage from './pages/TriggerMonPage.jsx';
import ShiftReportPage from './pages/ShiftReportPage.jsx';

import { KhachHangPage, TichDiemPage } from './pages/CustomerPages.jsx';
import HangHoaPage from './pages/HangHoaPage.jsx';
import PhieuKhoPage from './pages/PhieuKhoPage.jsx';
import KhuyenMaiPage from './pages/KhuyenMaiPage.jsx';
import { LichCaPage, NhanVienPage } from './pages/WorkforcePages.jsx';
import PosPage, { PhongBanPage } from './pages/PosPage.jsx';
import { DailyRevenueReportPage, InventoryMenuReportPage } from './pages/ReportPages.jsx';

const features = [
  {
    path: '/mon-va-size', label: 'Món và size', icon: 'menu', Component: TriggerMonPage,
    description: 'Quản lý món, giá bán và cấu hình size theo loại món.',
    sql: ['trg_N2_Mon_TaoSizeMacDinh', 'trg_N2_Size_DungLoai'],
  },
  {
    path: '/danh-muc-mon', label: 'Danh mục món', icon: 'layers', Component: DanhMucMonPage,
    description: 'Sắp xếp thực đơn bằng danh mục gốc và danh mục con.',
    sql: ['usp_N1_ThemDanhMuc', 'usp_N2_CapNhatDanhMuc', 'usp_N3_XoaDanhMuc'],
  },
  {
    path: '/phan-cong-theo-ca', label: 'Phân công theo ca', icon: 'report', Component: ShiftReportPage,
    description: 'Theo dõi nhân viên phục vụ và bàn được phân công theo ca.',
    sql: ['usp_N3_TongHopPhanCongTheoCa'],
  },
];

const extraPages = [
  { path: '/khach-hang', label: 'Khách hàng', Component: KhachHangPage },
  { path: '/thiet-lap/tich-diem', label: 'Chính sách tích điểm', Component: TichDiemPage },
  { path: '/kho/hang-hoa', label: 'Hàng hóa và tồn kho', Component: HangHoaPage },
  { path: '/kho/phieu-kho', label: 'Phiếu kho', Component: PhieuKhoPage },
  { path: '/khuyen-mai', label: 'Khuyến mại', Component: KhuyenMaiPage },
  { path: '/nhan-vien', label: 'Hồ sơ nhân viên', Component: NhanVienPage },
  { path: '/nhan-vien/lich-ca', label: 'Lịch làm việc', Component: LichCaPage },
  { path: '/phong-ban', label: 'Phòng bàn', Component: PhongBanPage },
  { path: '/pos', label: 'Thu ngân', Component: PosPage },
  { path: '/bao-cao/cuoi-ngay', label: 'Báo cáo cuối ngày', Component: DailyRevenueReportPage },
  { path: '/bao-cao/hang-hoa', label: 'Báo cáo hàng hóa và thực đơn', Component: InventoryMenuReportPage },
];

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const readPath = () => window.location.pathname.replace(/\/+$/, '') || '/';

export default function App() {
  const [path, setPath] = useState(readPath);
  const [health, setHealth] = useState('checking');
  const [actor, setActor] = useState(null);
  const activeHealth = useRef(null);
  const feature = [...features, ...extraPages].find(item => item.path === path);
  const Component = feature?.Component;

  useEffect(() => {
    function pop() {
      setPath(readPath());
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    document.title = `${feature?.label ?? (path === '/' ? 'Tổng quan' : 'Không tìm thấy trang')} | Quản lý gọi món`;
  }, [feature, path]);

  const recheckHealth = useCallback(async () => {
    activeHealth.current?.abort();
    const controller = new AbortController();
    activeHealth.current = controller;
    try {
      const response = await fetch(`${apiBase}/api/health`, { signal: controller.signal, cache: 'no-store' });
      const body = await response.json();
      if (!controller.signal.aborted) setHealth(response.ok && body.data?.database === 'connected' ? 'online' : 'offline');
    } catch {
      if (!controller.signal.aborted) setHealth('offline');
    }
  }, []);

  useEffect(() => {
    recheckHealth();
    const timer = window.setInterval(recheckHealth, 30000);
    return () => { window.clearInterval(timer); activeHealth.current?.abort(); };
  }, [recheckHealth]);

  function navigate(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const destination = event.currentTarget.pathname;
    if (readPath() !== destination || window.location.hash || window.location.search) {
      window.history.pushState(null, '', destination);
      setPath(destination);
    }
    window.scrollTo(0, 0);
    document.getElementById('app-content')?.focus({ preventScroll: true });
  }

  return (
    <AppLayout currentPath={path} navigate={navigate} health={health} onActorChange={setActor}>
      {path === '/' && <HomePage features={features} navigate={navigate} health={health} recheckHealth={recheckHealth} />}
      {Component && <Component navigate={navigate} actor={actor} />}
      {path !== '/' && !Component && <h1 className="kv-shell">Không tìm thấy trang</h1>}
    </AppLayout>
  );
}
