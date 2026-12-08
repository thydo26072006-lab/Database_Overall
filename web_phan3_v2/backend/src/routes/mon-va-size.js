import { Router } from 'express';
import { sendError } from '../utils/sql-errors.js';

const VALID_TYPES = ['DoUong', 'DoAn', 'Topping'];
const VALID_STATUSES = ['NgungBan', 'DangBan'];
const VALID_SIZES = ['S', 'M', 'L', 'TC'];

function validText(value, maxLen) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLen;
}

function validPrice(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function createMonVaSizeRouter(getPool, sql) {
  const router = Router();

  // Lấy toàn bộ món kèm danh sách size (thuần MON + DANH_MUC_MON + SIZE_MON, không phụ thuộc kho/công thức)
  router.get('/', async (_req, res) => {
    const pool = await getPool();
    const { recordsets } = await pool.request().query(`
      SELECT m.MaMon AS maMon,
             m.TenMon AS tenMon,
             m.LoaiMon AS loaiMon,
             m.TrangThaiKinhDoanh AS trangThaiKinhDoanh,
             m.MaDanhMuc AS maDanhMuc,
             d.TenDanhMuc AS tenDanhMuc,
             s.MaSize AS maSize,
             s.GiaBan AS giaBan,
             s.TrangThaiSize AS trangThaiSize
      FROM dbo.MON AS m
      JOIN dbo.DANH_MUC_MON AS d ON d.MaDanhMuc = m.MaDanhMuc
      LEFT JOIN dbo.SIZE_MON AS s ON s.MaMon = m.MaMon
      ORDER BY m.TenMon, m.MaMon,
               CASE s.MaSize WHEN 'S' THEN 1 WHEN 'M' THEN 2 WHEN 'L' THEN 3 ELSE 4 END;

      SELECT MaDanhMuc AS maDanhMuc, TenDanhMuc AS tenDanhMuc
      FROM dbo.DANH_MUC_MON
      ORDER BY TenDanhMuc, MaDanhMuc;
    `);

    const [rows, categories] = recordsets;
    const itemMap = new Map();
    for (const row of rows) {
      if (!itemMap.has(row.maMon)) {
        itemMap.set(row.maMon, {
          maMon: row.maMon,
          tenMon: row.tenMon,
          loaiMon: row.loaiMon,
          trangThaiKinhDoanh: row.trangThaiKinhDoanh,
          maDanhMuc: row.maDanhMuc,
          tenDanhMuc: row.tenDanhMuc,
          sizes: [],
        });
      }
      if (row.maSize) {
        itemMap.get(row.maMon).sizes.push({
          maSize: row.maSize,
          giaBan: Number(row.giaBan),
          trangThaiSize: row.trangThaiSize,
        });
      }
    }

    res.json({ data: { items: [...itemMap.values()], categories } });
  });

  // Thêm món mới -> kích hoạt trg_N2_Mon_TaoSizeMacDinh (tự sinh TC cho topping/bánh quy, S cho món khác; chặn DangBan mã 51210)
  router.post('/mon', async (req, res) => {
    const { maMon, tenMon, loaiMon, maDanhMuc, trangThaiKinhDoanh = 'NgungBan' } = req.body ?? {};
    if (
      !validText(maMon, 30) ||
      !validText(tenMon, 200) ||
      !validText(maDanhMuc, 30) ||
      !VALID_TYPES.includes(loaiMon) ||
      !VALID_STATUSES.includes(trangThaiKinhDoanh)
    ) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập mã món, tên món, loại món, danh mục và trạng thái hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('tenMon', sql.NVarChar(200), tenMon.trim())
      .input('loaiMon', sql.VarChar(30), loaiMon)
      .input('maDanhMuc', sql.VarChar(30), maDanhMuc.trim())
      .input('trangThai', sql.VarChar(30), trangThaiKinhDoanh)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRY
          BEGIN TRANSACTION;
          INSERT INTO dbo.MON (MaMon, TenMon, LoaiMon, MaDanhMuc, TrangThaiKinhDoanh)
          VALUES (@maMon, @tenMon, @loaiMon, @maDanhMuc, @trangThai);
          COMMIT TRANSACTION;
          SELECT MaMon AS maMon FROM dbo.MON WHERE MaMon = @maMon;
        END TRY
        BEGIN CATCH
          IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
          THROW;
        END CATCH;
      `);

    res.status(201).json({ data: recordset[0] });
  });

  // Cập nhật thông tin món -> kích hoạt trg_N2_Mon_TaoSizeMacDinh (chặn đổi loại khi còn size mã 51211)
  router.put('/mon/:maMon', async (req, res) => {
    const { maMon } = req.params;
    const { tenMon, loaiMon, maDanhMuc } = req.body ?? {};
    if (!validText(maMon, 30) || !validText(tenMon, 200) || !validText(maDanhMuc, 30) || !VALID_TYPES.includes(loaiMon)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập tên món, loại món và danh mục hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('tenMon', sql.NVarChar(200), tenMon.trim())
      .input('loaiMon', sql.VarChar(30), loaiMon)
      .input('maDanhMuc', sql.VarChar(30), maDanhMuc.trim())
      .query(`
        UPDATE dbo.MON
        SET TenMon = @tenMon, LoaiMon = @loaiMon, MaDanhMuc = @maDanhMuc
        WHERE MaMon = @maMon;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'MON_NOT_FOUND', 'Không tìm thấy món cần cập nhật.');
    }
    res.json({ data: { maMon: maMon.trim() } });
  });

  // Bật / ngừng bán món -> kích hoạt trg_N2_Mon_TaoSizeMacDinh (chặn bật bán khi chưa có size DangBan mã 51212)
  router.patch('/mon/:maMon/trang-thai', async (req, res) => {
    const { maMon } = req.params;
    const { trangThaiKinhDoanh } = req.body ?? {};
    if (!validText(maMon, 30) || !VALID_STATUSES.includes(trangThaiKinhDoanh)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Trạng thái kinh doanh không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('trangThai', sql.VarChar(30), trangThaiKinhDoanh)
      .query(`
        UPDATE dbo.MON
        SET TrangThaiKinhDoanh = @trangThai
        WHERE MaMon = @maMon;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'MON_NOT_FOUND', 'Không tìm thấy món.');
    }
    res.json({ data: { maMon: maMon.trim(), trangThaiKinhDoanh } });
  });

  // Xóa món (chỉ thành công khi chưa có đơn hàng/công thức tham chiếu; xóa size nháp cùng giao dịch)
  router.delete('/mon/:maMon', async (req, res) => {
    const { maMon } = req.params;
    if (!validText(maMon, 30)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã món không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRY
          BEGIN TRANSACTION;
          IF NOT EXISTS (SELECT 1 FROM dbo.MON WHERE MaMon = @maMon)
          BEGIN
            COMMIT TRANSACTION;
            SELECT 0 AS affected;
            RETURN;
          END;
          IF EXISTS (SELECT 1 FROM dbo.MON WHERE MaMon = @maMon AND TrangThaiKinhDoanh = 'DangBan')
            THROW 51212, N'Cần ngừng bán món trước khi xóa.', 1;
          DELETE FROM dbo.SIZE_MON WHERE MaMon = @maMon;
          DELETE FROM dbo.MON WHERE MaMon = @maMon;
          COMMIT TRANSACTION;
          SELECT 1 AS affected;
        END TRY
        BEGIN CATCH
          IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
          THROW;
        END CATCH;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'MON_NOT_FOUND', 'Không tìm thấy món cần xóa.');
    }
    res.status(204).end();
  });

  // Thêm size mới -> kích hoạt trg_N2_Size_DungLoai (chặn size sai quy tắc, gồm bánh quy chỉ TC, mã 51213)
  router.post('/mon/:maMon/size', async (req, res) => {
    const { maMon } = req.params;
    const { maSize, giaBan, trangThaiSize = 'NgungBan' } = req.body ?? {};
    const parsedPrice = Number(giaBan);
    if (
      !validText(maMon, 30) ||
      !VALID_SIZES.includes(maSize) ||
      !validPrice(parsedPrice) ||
      !VALID_STATUSES.includes(trangThaiSize)
    ) {
      return sendError(res, 400, 'INVALID_INPUT', 'Chọn size (S/M/L/TC), trạng thái và giá bán là số nguyên không âm.');
    }

    const pool = await getPool();
    await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('maSize', sql.VarChar(2), maSize)
      .input('giaBan', sql.Decimal(18, 2), parsedPrice)
      .input('trangThai', sql.VarChar(30), trangThaiSize)
      .query(`
        INSERT INTO dbo.SIZE_MON (MaMon, MaSize, GiaBan, TrangThaiSize)
        VALUES (@maMon, @maSize, @giaBan, @trangThai);
      `);

    res.status(201).json({ data: { maMon: maMon.trim(), maSize, giaBan: parsedPrice, trangThaiSize } });
  });

  // Cập nhật giá / trạng thái size -> kích hoạt trg_N2_Size_DungLoai (chặn ngừng bán size cuối mã 51212)
  router.put('/mon/:maMon/size/:maSize', async (req, res) => {
    const { maMon, maSize } = req.params;
    const { giaBan, trangThaiSize } = req.body ?? {};
    const parsedPrice = Number(giaBan);
    if (
      !validText(maMon, 30) ||
      !VALID_SIZES.includes(maSize) ||
      !validPrice(parsedPrice) ||
      !VALID_STATUSES.includes(trangThaiSize)
    ) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập giá bán nguyên không âm và trạng thái hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('maSize', sql.VarChar(2), maSize)
      .input('giaBan', sql.Decimal(18, 2), parsedPrice)
      .input('trangThai', sql.VarChar(30), trangThaiSize)
      .query(`
        UPDATE dbo.SIZE_MON
        SET GiaBan = @giaBan, TrangThaiSize = @trangThai
        WHERE MaMon = @maMon AND MaSize = @maSize;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'SIZE_NOT_FOUND', 'Không tìm thấy cấu hình size.');
    }
    res.json({ data: { maMon: maMon.trim(), maSize, giaBan: parsedPrice, trangThaiSize } });
  });

  // Xóa size -> kích hoạt trg_N2_Size_DungLoai (chặn xóa size đang bán cuối mã 51212)
  router.delete('/mon/:maMon/size/:maSize', async (req, res) => {
    const { maMon, maSize } = req.params;
    if (!validText(maMon, 30) || !VALID_SIZES.includes(maSize)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã món hoặc mã size không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maMon', sql.VarChar(30), maMon.trim())
      .input('maSize', sql.VarChar(2), maSize)
      .query(`
        DELETE FROM dbo.SIZE_MON
        WHERE MaMon = @maMon AND MaSize = @maSize;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'SIZE_NOT_FOUND', 'Không tìm thấy cấu hình size cần xóa.');
    }
    res.status(204).end();
  });

  return router;
}
