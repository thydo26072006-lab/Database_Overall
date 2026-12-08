import { useCallback, useEffect, useState } from 'react';
import Layout from './components/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import DanhMucMonPage from './pages/DanhMucMonPage.jsx';
import MonVaSizePage from './pages/MonVaSizePage.jsx';
import PhanCongCaPage from './pages/PhanCongCaPage.jsx';
import NhanVienPage from './pages/NhanVienPage.jsx';
import { apiRequest } from './services/api.js';
import { pagesDemo } from './services/pages-demo.js';

const ROUTES = {
  '/': { title: 'Tổng quan', Component: HomePage },
  '/danh-muc-mon': { title: 'Danh mục món', Component: DanhMucMonPage },
  '/mon-va-size': { title: 'Món và size', Component: MonVaSizePage },
  '/phan-cong-theo-ca': { title: 'Phân công theo ca', Component: PhanCongCaPage },
  '/nhan-vien': { title: 'Thông tin nhân viên', Component: NhanVienPage },
};

function currentPathname() {
  const path = pagesDemo ? window.location.hash.slice(1) : window.location.pathname;
  return path.replace(/\/+$/, '') || '/';
}

export default function App() {
  const [path, setPath] = useState(currentPathname);
  const [connection, setConnection] = useState({ health: 'checking', databaseName: null });
  const { health, databaseName } = connection;

  const recheckHealth = useCallback(async () => {
    try {
      const res = await apiRequest('/health');
      if (res?.data?.database === 'demo') {
        setConnection({ health: 'demo', databaseName: null });
      } else {
        setConnection(res?.data?.database === 'connected'
          ? { health: 'online', databaseName: res.data.databaseName }
          : { health: 'offline', databaseName: null });
      }
    } catch {
      setConnection({ health: 'offline', databaseName: null });
    }
  }, []);

  useEffect(() => {
    recheckHealth();
    const id = window.setInterval(recheckHealth, 30000);
    return () => window.clearInterval(id);
  }, [recheckHealth]);

  useEffect(() => {
    const onPop = () => setPath(currentPathname());
    const event = pagesDemo ? 'hashchange' : 'popstate';
    window.addEventListener(event, onPop);
    return () => window.removeEventListener(event, onPop);
  }, []);

  const route = ROUTES[path] ?? ROUTES['/'];

  useEffect(() => {
    document.title = `${route.title} · Quản lý gọi món`;
  }, [route.title]);

  function navigate(event) {
    if (pagesDemo) return;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    const target = event.currentTarget.pathname.replace(/\/+$/, '') || '/';
    if (target !== path) {
      window.history.pushState(null, '', target);
      setPath(target);
      window.scrollTo(0, 0);
    }
  }

  const Page = route.Component;

  return (
    <Layout currentPath={path} navigate={navigate} health={health}>
      <Page navigate={navigate} health={health} databaseName={databaseName} recheckHealth={recheckHealth} />
    </Layout>
  );
}
