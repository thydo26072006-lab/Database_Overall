import { Router } from 'express';
import { vnNow } from '../utils/level2-http.js';

const statuses = ['NgungBan', 'DangBan'];
const sizes = ['S', 'M', 'L', 'TC'];
const types = ['DoUong', 'DoAn', 'Topping'];
const sqlErrors = new Map([
  [51210, [422, 'Món mới phải ở trạng thái ngừng bán. Hãy cấu hình size trước khi bật bán.']],
  [51211, [409, 'Không thể đổi loại món khi món còn size.']],
  [51212, [409, 'Món đang bán phải còn ít nhất một size đang bán.']],
  [51213, [422, 'Topping chỉ dùng size TC. Đồ ăn và đồ uống dùng size S, M hoặc L.']],
  [547, [409, 'Danh mục hoặc món không tồn tại, hoặc size đang được dữ liệu khác sử dụng.']],
  [2627, [409, 'Mã món hoặc size đã tồn tại.']],
  [2601, [409, 'Mã món hoặc size đã tồn tại.']],
]);

function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

function validText(value, length) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= length;
}

function validSize(maSize, giaBan, trangThaiSize) {
  return sizes.includes(maSize) && Number.isSafeInteger(giaBan) && giaBan >= 0 && statuses.includes(trangThaiSize);
}

export function createTriggerMonRouter(query) {
  const router = Router();

  router.get('/danh-muc', async (_req, res) => {
    const data = await query(`
      SELECT MaDanhMuc AS maDanhMuc, TenDanhMuc AS tenDanhMuc
      FROM dbo.DANH_MUC_MON ORDER BY TenDanhMuc, MaDanhMuc
    `);
    res.json({ data });
  });

  router.get('/mon', async (_req, res) => {
    const rows = await query(`
      DECLARE @hienTai DATETIME2(0) = CONVERT(DATETIME2(0),
        SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'SE Asia Standard Time');

      SELECT m.MaMon AS maMon, m.TenMon AS tenMon, m.LoaiMon AS loaiMon,
             m.TrangThaiKinhDoanh AS trangThaiKinhDoanh, m.MaDanhMuc AS maDanhMuc,
             d.TenDanhMuc AS tenDanhMuc, s.MaSize AS maSize,
             s.GiaBan AS giaBan, s.TrangThaiSize AS trangThaiSize,
             CONVERT(VARCHAR(20), ton.soPhanCoTheLam) AS soPhanCoTheLam
      FROM dbo.MON AS m
      JOIN dbo.DANH_MUC_MON AS d ON d.MaDanhMuc = m.MaDanhMuc
      LEFT JOIN dbo.SIZE_MON AS s ON s.MaMon = m.MaMon
      LEFT JOIN dbo.CONG_THUC AS ct ON ct.MaMon = s.MaMon AND ct.MaSize = s.MaSize
        AND ct.TrangThai = 'KichHoat' AND ct.TuLuc <= @hienTai AND @hienTai < ct.DenLuc
      OUTER APPLY (
        SELECT CASE WHEN COUNT_BIG(*) = COUNT_BIG(kho.soLuongTon)
          THEN MIN(CONVERT(BIGINT, FLOOR(kho.soLuongTon / NULLIF(tp.DinhLuongCoSo, 0))))
        END AS soPhanCoTheLam
        FROM dbo.CHI_TIET_CONG_THUC AS tp
        CROSS APPLY (VALUES (dbo.fn_N5_TonKhoDenThoiDiem(tp.MaHangHoa, @hienTai))) AS kho(soLuongTon)
        WHERE tp.MaCongThuc = ct.MaCongThuc
      ) AS ton
      ORDER BY m.MaMon, CASE s.MaSize WHEN 'S' THEN 1 WHEN 'M' THEN 2 WHEN 'L' THEN 3 ELSE 4 END
    `);
    const items = new Map();
    for (const { maSize, giaBan, trangThaiSize, soPhanCoTheLam, ...item } of rows) {
      if (!items.has(item.maMon)) items.set(item.maMon, { ...item, sizes: [] });
      if (maSize) items.get(item.maMon).sizes.push({ maSize, giaBan, trangThaiSize, soPhanCoTheLam });
    }
    res.json({ data: [...items.values()] });
  });

  router.get('/mon-phan-tich', async (_req, res) => {
    const data = await query(`
      DECLARE @now datetime2(0)=${vnNow};
      SELECT s.MaMon,s.MaSize,s.GiaBan,cost.GiaVon,
        s.GiaBan-cost.GiaVon AS LoiNhuan,
        CAST(cost.GiaVon*100/NULLIF(s.GiaBan,0) AS decimal(18,2)) TyLeGiaVon,
        CONVERT(varchar(24),cost.SoPhan) SoPhan
      FROM dbo.SIZE_MON s
      LEFT JOIN dbo.CONG_THUC ct ON ct.MaMon=s.MaMon AND ct.MaSize=s.MaSize
        AND ct.TrangThai='KichHoat' AND ct.TuLuc<=@now AND @now<ct.DenLuc
      OUTER APPLY (
        SELECT CASE WHEN COUNT(*)=COUNT(price.DonGiaNhap) THEN
          CAST(ROUND(SUM(c.DinhLuongCoSo*price.DonGiaNhap),2) AS decimal(28,2)) END GiaVon,
          CASE WHEN COUNT(*)=COUNT(stock.Ton) THEN MIN(FLOOR(stock.Ton/NULLIF(c.DinhLuongCoSo,0))) END SoPhan
        FROM dbo.CHI_TIET_CONG_THUC c
        CROSS APPLY (VALUES (dbo.fn_N5_TonKhoDenThoiDiem(c.MaHangHoa,@now))) stock(Ton)
        OUTER APPLY (
          SELECT TOP (1) l.DonGiaNhap
          FROM dbo.CHI_TIET_PHIEU_KHO l JOIN dbo.PHIEU_KHO p ON p.MaPhieuKho=l.MaPhieuKho
          WHERE l.MaHangHoa=c.MaHangHoa AND p.LoaiPhieu='NhapHang' AND p.TrangThaiPhieu='DaGhiSo'
            AND p.ThoiDiemGhiSo<=@now
          ORDER BY p.ThoiDiemGhiSo DESC,p.MaPhieuKho DESC
        ) price WHERE c.MaCongThuc=ct.MaCongThuc
      ) cost ORDER BY s.MaMon,s.MaSize;`);
    res.json({ data });
  });

  router.put('/mon/:maMon', async (req, res) => {
    const { maMon } = req.params;
    const { tenMon, loaiMon, maDanhMuc } = req.body ?? {};
    if (!validText(maMon, 30) || !validText(tenMon, 200) || !validText(maDanhMuc, 30) || !types.includes(loaiMon)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập tên món, loại món và danh mục hợp lệ.');
    }
    const [row] = await query(`UPDATE dbo.MON SET TenMon=@tenMon,LoaiMon=@loaiMon,MaDanhMuc=@maDanhMuc
      WHERE MaMon=@maMon; SELECT @@ROWCOUNT affected;`,
    { maMon, tenMon: tenMon.trim(), loaiMon, maDanhMuc: maDanhMuc.trim() });
    if (!row.affected) return sendError(res, 404, 'MON_NOT_FOUND', 'Không tìm thấy món.');
    res.json({ data: { MaMon: maMon } });
  });

  router.post('/mon', async (req, res) => {
    const { maMon, tenMon, loaiMon, maDanhMuc, trangThaiKinhDoanh = 'NgungBan' } = req.body ?? {};
    if (!validText(maMon, 30) || !validText(tenMon, 200) || !validText(maDanhMuc, 30) ||
        !types.includes(loaiMon) || !statuses.includes(trangThaiKinhDoanh)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập mã, tên, loại món, danh mục và trạng thái hợp lệ.');
    }
    const [data] = await query(`
      SET XACT_ABORT ON;
      BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @NewItem TABLE (MaMon VARCHAR(30));
        INSERT dbo.MON (MaMon, TenMon, LoaiMon, MaDanhMuc, TrangThaiKinhDoanh)
        OUTPUT inserted.MaMon INTO @NewItem
        VALUES (@maMon, @tenMon, @loaiMon, @maDanhMuc, @trangThaiKinhDoanh);
        COMMIT TRANSACTION;
        SELECT MaMon FROM @NewItem;
      END TRY
      BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
      END CATCH;
    `, { maMon: maMon.trim(), tenMon: tenMon.trim(), loaiMon, maDanhMuc: maDanhMuc.trim(), trangThaiKinhDoanh });
    res.status(201).json({ data });
  });

  router.patch('/mon/:maMon/trang-thai', async (req, res) => {
    const { maMon } = req.params;
    const { trangThaiKinhDoanh } = req.body ?? {};
    if (!validText(maMon, 30) || !statuses.includes(trangThaiKinhDoanh)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã món hoặc trạng thái món không hợp lệ.');
    }
    const [result] = await query(`
      UPDATE dbo.MON SET TrangThaiKinhDoanh = @trangThaiKinhDoanh WHERE MaMon = @maMon;
      SELECT @@ROWCOUNT AS affected;
    `, { maMon, trangThaiKinhDoanh });
    if (!result.affected) return sendError(res, 404, 'MON_NOT_FOUND', 'Không tìm thấy món.');
    res.json({ data: { maMon, trangThaiKinhDoanh } });
  });

  router.post('/mon/:maMon/size', async (req, res) => {
    const { maMon } = req.params;
    const { maSize, giaBan, trangThaiSize = 'NgungBan' } = req.body ?? {};
    if (!validText(maMon, 30) || !validSize(maSize, giaBan, trangThaiSize)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Chọn size, trạng thái và nhập giá là số nguyên không âm.');
    }
    const [data] = await query(`
      DECLARE @NewSize TABLE (MaMon VARCHAR(30), MaSize VARCHAR(2), GiaBan DECIMAL(18,2), TrangThaiSize VARCHAR(30));
      INSERT dbo.SIZE_MON (MaMon, MaSize, GiaBan, TrangThaiSize)
      OUTPUT inserted.MaMon, inserted.MaSize, inserted.GiaBan, inserted.TrangThaiSize INTO @NewSize
      VALUES (@maMon, @maSize, @giaBan, @trangThaiSize);
      SELECT MaMon, MaSize, GiaBan, TrangThaiSize FROM @NewSize;
    `, { maMon, maSize, giaBan, trangThaiSize });
    res.status(201).json({ data });
  });

  router.put('/mon/:maMon/size/:maSize', async (req, res) => {
    const { maMon, maSize } = req.params;
    const { giaBan, trangThaiSize } = req.body ?? {};
    if (!validText(maMon, 30) || !validSize(maSize, giaBan, trangThaiSize)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Chọn size, trạng thái và nhập giá là số nguyên không âm.');
    }
    const [result] = await query(`
      UPDATE dbo.SIZE_MON
      SET GiaBan = @giaBan, TrangThaiSize = @trangThaiSize
      WHERE MaMon = @maMon AND MaSize = @maSize;
      SELECT @@ROWCOUNT AS affected;
    `, { maMon, maSize, giaBan, trangThaiSize });
    if (!result.affected) return sendError(res, 404, 'SIZE_NOT_FOUND', 'Không tìm thấy size của món.');
    res.json({ data: { maMon, maSize, giaBan, trangThaiSize } });
  });

  router.delete('/mon/:maMon/size/:maSize', async (req, res) => {
    const { maMon, maSize } = req.params;
    if (!validText(maMon, 30) || !sizes.includes(maSize)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã món hoặc size không hợp lệ.');
    }
    const [result] = await query(`
      DELETE FROM dbo.SIZE_MON WHERE MaMon = @maMon AND MaSize = @maSize;
      SELECT @@ROWCOUNT AS affected;
    `, { maMon, maSize });
    if (!result.affected) return sendError(res, 404, 'SIZE_NOT_FOUND', 'Không tìm thấy size của món.');
    res.status(204).end();
  });

  router.use((error, _req, res, _next) => {
    const mapped = sqlErrors.get(error.number);
    if (mapped) return sendError(res, mapped[0], error.number, mapped[1]);
    console.error('API món và size:', error.code ?? error.name, error.number ?? '');
    return sendError(res, 500, 'DATABASE_ERROR', 'Không thể thao tác dữ liệu. Kiểm tra kết nối và cấu trúc SQL Server.');
  });

  return router;
}
