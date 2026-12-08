export const pagesDemo = import.meta.env.VITE_PAGES_DEMO === 'true';

export function routeHref(path) {
  return pagesDemo ? `#${path}` : path;
}

function demoError(message, code, status) {
  return Object.assign(new Error(message), { code, status });
}

export async function readDemo(path, method, signal) {
  if (method !== 'GET') {
    throw demoError('Bản xem trên GitHub Pages chỉ hỗ trợ đọc dữ liệu mẫu.', 'DEMO_READ_ONLY', 405);
  }

  signal?.throwIfAborted();
  const { default: sample } = await import('./pages-demo-data.json');
  signal?.throwIfAborted();
  const { pathname, searchParams } = new URL(path, window.location.origin);

  switch (pathname) {
    case '/health':
      return { data: { status: 'ok', database: 'demo' } };
    case '/danh-muc-mon':
      return { data: sample.categories };
    case '/mon-va-size':
      return { data: sample.menu };
    case '/nhan-vien':
      return { data: sample.staff };
    case '/cong-thuc':
      return { data: sample.recipes[`${searchParams.get('maMon')}/${searchParams.get('maSize')}`] ?? [] };
    case '/cong-thuc/nguyen-lieu':
      return { data: sample.goods };
    case '/phan-cong-theo-ca/nhan-vien-phuc-vu':
      return { data: sample.waiters };
    case '/phan-cong-theo-ca': {
      const from = searchParams.get('tuNgay');
      const to = searchParams.get('denNgay');
      if (!from || !to || from > to) {
        throw demoError('Nhập đủ ngày hợp lệ và chọn ngày bắt đầu không sau ngày kết thúc.', 'INVALID_DATE_RANGE', 400);
      }
      const data = sample.shifts.filter(({ NgayLam }) => NgayLam >= from && NgayLam <= to);
      return data.length ? { data } : { data, message: 'Không có ca làm nào trong khoảng ngày đã chọn.' };
    }
    default: {
      const match = /^\/phan-cong-theo-ca\/([^/]+)\/chi-tiet$/.exec(pathname);
      const detail = match && sample.shiftDetails[decodeURIComponent(match[1])];
      if (detail) return { data: detail };
      throw demoError('Mục này không có trong dữ liệu mẫu.', 'NOT_FOUND', 404);
    }
  }
}
