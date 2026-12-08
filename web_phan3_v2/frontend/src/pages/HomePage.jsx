import { useEffect, useState } from 'react';
import { apiRequest } from '../services/api.js';
import { routeHref } from '../services/pages-demo.js';

const QUICK_CARDS = [
  {
    path: '/mon-va-size',
    icon: 'M',
    title: 'Món và size',
    description: 'Quản lý món, giá bán và cấu hình size theo loại món.',
    sql: ['trg_N2_Mon_TaoSizeMacDinh', 'trg_N2_Size_DungLoai'],
  },
  {
    path: '/danh-muc-mon',
    icon: 'D',
    title: 'Danh mục món',
    description: 'Sắp xếp thực đơn bằng danh mục gốc và danh mục con.',
    sql: ['usp_N1_ThemDanhMuc', 'usp_N2_CapNhatDanhMuc', 'usp_N3_XoaDanhMuc', 'fn_N5_DemLuaChonTheoDanhMuc'],
  },
  {
    path: '/phan-cong-theo-ca',
    icon: 'P',
    title: 'Phân công theo ca',
    description: 'Theo dõi nhân viên phục vụ, thêm nhân viên vào ca và phân công bàn.',
    sql: ['usp_N3_TongHopPhanCongTheoCa'],
  },
  {
    path: '/nhan-vien',
    icon: 'N',
    title: 'Thông tin nhân viên',
    description: 'Lưu trữ và cập nhật đầy đủ hồ sơ, vai trò, liên hệ và lương của tất cả nhân viên.',
    sql: ['v_N2_LuongNhanVien'],
  },
];

export default function HomePage({ navigate, health, databaseName, recheckHealth }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    Promise.all([
      apiRequest('/danh-muc-mon', { signal: controller.signal }),
      apiRequest('/mon-va-size', { signal: controller.signal }),
      apiRequest('/nhan-vien', { signal: controller.signal }),
    ])
      .then(([catRes, monRes, empRes]) => {
        if (controller.signal.aborted) return;
        const categories = catRes.data ?? [];
        const items = monRes.data?.items ?? [];
        const employees = empRes.data ?? [];
        const roots = categories.filter((c) => !c.maDanhMucCha).length;
        const selling = items.filter((m) => m.trangThaiKinhDoanh === 'DangBan').length;
        const sizes = items.reduce((sum, m) => sum + m.sizes.length, 0);
        const working = employees.filter((e) => e.trangThaiLamViec === 'DangLam').length;
        setSummary({
          categoryCount: categories.length,
          roots,
          children: categories.length - roots,
          itemCount: items.length,
          selling,
          stopped: items.length - selling,
          sizeCount: sizes,
          employeeCount: employees.length,
          working,
          resigned: employees.length - working,
        });
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });

    return () => controller.abort();
  }, [reloadTick]);

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Tổng quan</h1>
          {databaseName && <p>CSDL đang dùng <code>{databaseName}</code></p>}
        </div>
        <div className="head-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setSummary(null);
              setReloadTick((v) => v + 1);
              recheckHealth();
            }}
          >
            Tải lại
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Danh mục món</div>
          <div className="kpi-value">{summary ? summary.categoryCount : '—'}</div>
          <div className="kpi-sub">
            {summary ? `${summary.roots} danh mục gốc · ${summary.children} danh mục con` : 'Đang tải…'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Món thực đơn</div>
          <div className="kpi-value">{summary ? summary.itemCount : '—'}</div>
          <div className="kpi-sub">
            {summary ? `${summary.selling} đang bán · ${summary.stopped} ngừng bán` : 'Đang tải…'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Cấu hình size</div>
          <div className="kpi-value">{summary ? summary.sizeCount : '—'}</div>
          <div className="kpi-sub">
            {health === 'demo' ? 'Dữ liệu mẫu đã công bố' : health === 'online' ? 'SQL Server đang kết nối ổn định' : 'Kiểm tra kết nối SQL Server'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Nhân viên</div>
          <div className="kpi-value">{summary ? summary.employeeCount : '—'}</div>
          <div className="kpi-sub">
            {summary ? `${summary.working} đang làm · ${summary.resigned} đã nghỉ` : 'Đang tải…'}
          </div>
        </div>
      </div>

      <h2 className="section-title">Thao tác nhanh</h2>
      <div className="quick-grid">
        {QUICK_CARDS.map((card) => (
          <a key={card.path} href={routeHref(card.path)} onClick={navigate} className="quick-card">
            <div className="quick-card-top">
              <span className="quick-icon" aria-hidden="true">{card.icon}</span>
              <span aria-hidden="true">→</span>
            </div>
            <h3>{card.title}</h3>
            <p>{card.description}</p>
            <ul className="quick-sql">
              {card.sql.map((fn) => (
                <li key={fn}><code>{fn}</code></li>
              ))}
            </ul>
          </a>
        ))}
      </div>
    </section>
  );
}
