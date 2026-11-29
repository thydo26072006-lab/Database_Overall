import { Router } from 'express';
import { createDanhMucMonController, handleDanhMucMonError } from '../controllers/danh-muc-mon.js';
import { createDanhMucMonService } from '../services/danh-muc-mon.js';

export function createDanhMucMonRouter(pool, sql) {
  const router = Router();
  const controller = createDanhMucMonController(createDanhMucMonService(pool, sql));

  router.get('/', controller.list);
  router.get('/thong-ke', async (_req, res, next) => {
    try {
      const { recordset } = await pool.request().query(`
        SELECT MaDanhMuc AS maDanhMuc, CONVERT(varchar(20), dbo.fn_N5_DemLuaChonTheoDanhMuc(MaDanhMuc)) AS soLuaChon
        FROM dbo.DANH_MUC_MON ORDER BY MaDanhMuc
      `);
      res.json({ data: recordset });
    } catch (error) { next(error); }
  });
  router.post('/', controller.create);
  router.put('/:maDanhMuc', controller.update);
  router.delete('/:maDanhMuc', controller.remove);
  router.use(handleDanhMucMonError);
  return router;
}
