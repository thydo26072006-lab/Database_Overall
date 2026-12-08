import { Router } from 'express';
import { sendError } from '../utils/sql-errors.js';

function categoryDto(row) {
  return {
    maDanhMuc: row.MaDanhMuc,
    tenDanhMuc: row.TenDanhMuc,
    maDanhMucCha: row.MaDanhMucCha,
  };
}

function normalizeParent(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function createDanhMucMonRouter(getPool, sql) {
  const router = Router();

  // Hiển thị danh sách danh mục từ CSDL
  router.get('/', async (_req, res) => {
    const pool = await getPool();
    const { recordset } = await pool.request().query(`
      SELECT MaDanhMuc, TenDanhMuc, MaDanhMucCha,
             CONVERT(VARCHAR(20), dbo.fn_N5_DemLuaChonTheoDanhMuc(MaDanhMuc)) AS SoLuaChon
      FROM dbo.DANH_MUC_MON
      ORDER BY TenDanhMuc, MaDanhMuc;
    `);
    res.json({ data: recordset.map((row) => ({ ...categoryDto(row), soLuaChon: row.SoLuaChon })) });
  });

  // Thêm danh mục — gọi thủ tục Phần 2.1: dbo.usp_N1_ThemDanhMuc
  router.post('/', async (req, res) => {
    const { maDanhMuc, tenDanhMuc, maDanhMucCha } = req.body ?? {};
    if (typeof maDanhMuc !== 'string' || typeof tenDanhMuc !== 'string') {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập mã danh mục và tên danh mục.');
    }
    const parent = normalizeParent(maDanhMucCha);
    if (parent !== null && typeof parent !== 'string') {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã danh mục cha không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('MaDanhMuc', sql.NVarChar(sql.MAX), maDanhMuc)
      .input('TenDanhMuc', sql.NVarChar(sql.MAX), tenDanhMuc)
      .input('MaDanhMucCha', sql.NVarChar(sql.MAX), parent)
      .execute('dbo.usp_N1_ThemDanhMuc');

    res.status(201).json({ data: categoryDto(recordset[0]) });
  });

  // Cập nhật danh mục — gọi thủ tục Phần 2.1: dbo.usp_N2_CapNhatDanhMuc
  // Kích hoạt Trigger 1: dbo.trg_N1_DanhMuc_KhongChuTrinh (mã lỗi 51010)
  router.put('/:maDanhMuc', async (req, res) => {
    const { maDanhMuc } = req.params;
    const { tenDanhMuc, maDanhMucCha } = req.body ?? {};
    if (typeof tenDanhMuc !== 'string') {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập tên danh mục hợp lệ.');
    }
    const parent = normalizeParent(maDanhMucCha);
    if (parent !== null && typeof parent !== 'string') {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã danh mục cha không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('MaDanhMuc', sql.NVarChar(sql.MAX), maDanhMuc)
      .input('TenDanhMuc', sql.NVarChar(sql.MAX), tenDanhMuc)
      .input('MaDanhMucCha', sql.NVarChar(sql.MAX), parent)
      .execute('dbo.usp_N2_CapNhatDanhMuc');

    res.json({ data: categoryDto(recordset[0]) });
  });

  // Xóa danh mục — gọi thủ tục Phần 2.1: dbo.usp_N3_XoaDanhMuc
  router.delete('/:maDanhMuc', async (req, res) => {
    const { maDanhMuc } = req.params;
    const pool = await getPool();
    await pool.request()
      .input('MaDanhMuc', sql.NVarChar(sql.MAX), maDanhMuc)
      .execute('dbo.usp_N3_XoaDanhMuc');
    res.status(204).end();
  });

  return router;
}
