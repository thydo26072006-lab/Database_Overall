import express from 'express';
import { createRecipeRouter } from './routes/cong-thuc.js';
import { createDanhMucMonRouter } from './routes/danh-muc-mon.js';
import { createMonVaSizeRouter } from './routes/mon-va-size.js';
import { createNhanVienRouter } from './routes/nhan-vien.js';
import { createPhanCongTheoCaRouter } from './routes/phan-cong-theo-ca.js';
import { mapSqlError, sendError } from './utils/sql-errors.js';

export function createApp({ corsOrigins = [], getPool, sql }) {
  const app = express();
  const allowedOrigins = new Set(corsOrigins);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.size === 0 || allowedOrigins.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    return next();
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const pool = await getPool();
      const { recordset: [connection] } = await pool.request().query('SELECT DB_NAME() AS databaseName;');
      return res.json({ data: { status: 'ok', database: 'connected', databaseName: connection.databaseName } });
    } catch {
      return sendError(res, 503, 'DB_UNAVAILABLE', 'Không thể kết nối SQL Server.');
    }
  });

  app.use('/api/danh-muc-mon', createDanhMucMonRouter(getPool, sql));
  app.use('/api/mon-va-size', createMonVaSizeRouter(getPool, sql));
  app.use('/api/cong-thuc', createRecipeRouter(getPool));
  app.use('/api/phan-cong-theo-ca', createPhanCongTheoCaRouter(getPool, sql));
  app.use('/api/nhan-vien', createNhanVienRouter(getPool, sql));

  app.use((_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'Không tìm thấy endpoint yêu cầu.');
  });

  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      return sendError(res, 400, 'INVALID_JSON', 'Dữ liệu JSON gửi lên không hợp lệ.');
    }
    const mapped = mapSqlError(error);
    if (mapped) {
      return sendError(res, mapped.status, mapped.code, mapped.message);
    }
    console.error('[API ERROR]', error?.code, error?.number, error?.message);
    return sendError(res, 500, 'INTERNAL_ERROR', 'Hệ thống gặp lỗi khi xử lý yêu cầu.');
  });

  return app;
}
