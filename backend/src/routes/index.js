import { Router } from 'express';
import { getPool as getSharedPool } from '../config/sql-server.js';

const routerPaths = {
  promotions: '/khuyen-mai',
  employees: '/nhan-vien',
  schedules: '/lich-ca',
  tables: '/ban',
  pos: '/pos',
  inventory: '/kho',
  customers: '/khach-hang',
  points: '/chinh-sach-diem',
  references: '/tham-chieu',
  recipes: '/cong-thuc',
  danhMucMon: '/danh-muc-mon',
  triggerMon: '/trigger-mon',
  shiftReport: '/bao-cao/phan-cong-theo-ca',
  extendedReports: '/bao-cao',
  reviews: '/danh-gia',
};

export function createApiRouter({ getPool = getSharedPool, routers = {} } = {}) {
  const router = Router();

  router.get('/health', async (_request, response) => {
    response.set('Cache-Control', 'no-store');
    try {
      const pool = await getPool();
      await pool.request().query('SELECT 1');
    } catch {
      return response.status(503).json({
        error: { code: 'DB_UNAVAILABLE', message: 'Không thể kết nối cơ sở dữ liệu.' },
      });
    }

    return response.json({ data: { status: 'ok', database: 'connected' } });
  });

  for (const [name, path] of Object.entries(routerPaths)) {
    if (routers[name]) router.use(path, routers[name]);
  }
  if (routers.pos) {
    router.use('/don-hang', (req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/hoa-don/')) {
        req.url = '/don-hang' + (req.path === '/' ? req.url.slice(1) : req.url);
      } else if (req.method !== 'POST' || !/^\/hoa-don\/[^/]+\/phat-hanh-lai\/?$/.test(req.path)) {
        return next();
      }
      routers.pos(req, res, next);
    });
  }

  return router;
}
