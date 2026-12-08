import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { sendError } from '../utils/sql-errors.js';

function parseIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function validTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validCode(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 30;
}

function validContact(contact) {
  if (!contact || typeof contact !== 'object') return false;
  const { loai, giaTri } = contact;
  if (typeof giaTri !== 'string') return false;
  const trimmed = giaTri.trim();
  if (loai === 'SDT') return /^\+?[0-9]{8,19}$/.test(trimmed);
  if (loai === 'Email') return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed.toLowerCase());
  return false;
}

export function createPhanCongTheoCaRouter(getPool, sql) {
  const router = Router();

  // 1. Báo cáo tổng hợp phân công theo ca -> gọi trực tiếp dbo.usp_N3_TongHopPhanCongTheoCa (Thủ tục 1 - Phần 2.3)
  router.get('/', async (req, res) => {
    const from = parseIsoDate(req.query.tuNgay);
    const to = parseIsoDate(req.query.denNgay);
    if (!from || !to || from > to) {
      return sendError(res, 400, 'INVALID_DATE_RANGE', 'Nhập đủ ngày hợp lệ và bảo đảm Từ ngày không sau Đến ngày.');
    }

    try {
      const pool = await getPool();
      const { recordset } = await pool.request()
        .input('TuNgay', sql.Date, from)
        .input('DenNgay', sql.Date, to)
        .execute('dbo.usp_N3_TongHopPhanCongTheoCa');

      const data = recordset.map((row) => ({
        ...row,
        NgayLam: row.NgayLam.toISOString().slice(0, 10),
        GioBatDau: row.GioBatDau.toISOString().slice(11, 19),
        GioKetThuc: row.GioKetThuc.toISOString().slice(11, 19),
      }));

      return res.json({ data });
    } catch (error) {
      if (error.number === 51312) {
        return res.json({
          data: [],
          code: 'NO_SHIFTS',
          message: 'Không có ca làm nào trong khoảng ngày đã chọn.',
        });
      }
      if (error.number === 51311) {
        return sendError(res, 400, 'INVALID_DATE_RANGE', error.message);
      }
      throw error;
    }
  });

  // 2. Danh sách nhân viên phục vụ đang làm việc (dùng cho nút "+ Tạo ca làm" và "+ Thêm nhân viên vào ca")
  router.get('/nhan-vien-phuc-vu', async (_req, res) => {
    const pool = await getPool();
    const { recordset } = await pool.request().query(`
      SELECT n.MaNV AS maNV,
             n.HoTen AS hoTen,
             CONVERT(VARCHAR(10), n.NgayVaoLam, 23) AS ngayVaoLam,
             p.SoBanPhuTrachToiDa AS soBanToiDa
      FROM dbo.PHUC_VU AS p
      JOIN dbo.NHAN_VIEN AS n ON n.MaNV = p.MaNV
      WHERE n.TrangThaiLamViec = 'DangLam'
      ORDER BY n.HoTen, n.MaNV;
    `);
    res.json({ data: recordset });
  });

  // 3. Tạo nhanh nhân viên phục vụ mới (tùy chọn xếp luôn vào maCa nếu có truyền)
  //    Kiểm tra giới hạn số bàn và để trg_N2_LamViec_HopLe kiểm tra lịch.
  router.post('/nhan-vien-phuc-vu', async (req, res) => {
    const { maNV: rawCode, hoTen: rawName, ngayVaoLam, soBanToiDa = null, lienHe, maCa = null } = req.body ?? {};
    const maNV = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    const hoTen = typeof rawName === 'string' ? rawName.trim() : '';
    const hireDate = parseIsoDate(ngayVaoLam);
    const parsedMax = soBanToiDa === '' || soBanToiDa === null || soBanToiDa === undefined ? null : Number(soBanToiDa);

    if (
      !/^[A-Z0-9_-]{1,30}$/.test(maNV) ||
      !hoTen ||
      hoTen.length > 200 ||
      !hireDate ||
      (parsedMax !== null && (!Number.isInteger(parsedMax) || parsedMax < 0 || parsedMax > 2147483647)) ||
      (maCa !== null && maCa !== '' && !validCode(maCa))
    ) {
      return sendError(res, 400, 'INVALID_STAFF', 'Nhập mã nhân viên (ASCII), họ tên và ngày vào làm hợp lệ.');
    }

    if (!validContact(lienHe)) {
      return sendError(res, 400, 'INVALID_STAFF_CONTACT', 'Nhập một số điện thoại (8–19 số) hoặc email hợp lệ.');
    }

    if (parsedMax === 0) {
      return sendError(res, 422, 51411, 'Số bàn phụ trách tối đa phải lớn hơn 0 hoặc để trống.');
    }

    const normalizedContact = lienHe.loai === 'Email' ? lienHe.giaTri.trim().toLowerCase() : lienHe.giaTri.trim();
    const targetShift = maCa && maCa.trim() ? maCa.trim() : null;

    const pool = await getPool();
    await pool.request()
      .input('maNV', sql.VarChar(30), maNV)
      .input('hoTen', sql.NVarChar(200), hoTen)
      .input('ngayVaoLam', sql.Date, hireDate)
      .input('soBanToiDa', sql.Int, parsedMax)
      .input('loai', sql.VarChar(10), lienHe.loai)
      .input('giaTri', sql.VarChar(254), normalizedContact)
      .input('maCa', sql.VarChar(30), targetShift)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRY
          BEGIN TRANSACTION;
          IF EXISTS (SELECT 1 FROM dbo.NHAN_VIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaNV = @maNV)
            THROW 51407, N'Mã nhân viên đã tồn tại.', 1;

          INSERT INTO dbo.NHAN_VIEN (MaNV, HoTen, TrangThaiLamViec, NgayVaoLam, DuocLapPhieuKho, LuongCoSo)
          VALUES (@maNV, @hoTen, 'DangLam', @ngayVaoLam, 0, 0);

          INSERT INTO dbo.PHUC_VU (MaNV, SoBanPhuTrachToiDa)
          VALUES (@maNV, @soBanToiDa);

          INSERT INTO dbo.LIEN_HE_NHAN_VIEN (MaNV, Loai, GiaTri)
          VALUES (@maNV, @loai, @giaTri);

          IF @maCa IS NOT NULL
          BEGIN
            INSERT INTO dbo.LAM_VIEC (MaNV, MaCa) VALUES (@maNV, @maCa);
          END;

          COMMIT TRANSACTION;
        END TRY
        BEGIN CATCH
          IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
          THROW;
        END CATCH;
      `);

    res.status(201).json({
      data: { maNV, hoTen, ngayVaoLam, soBanToiDa: parsedMax, maCa: targetShift },
    });
  });

  // 4. Tạo ca làm mới (tùy chọn xếp sẵn 1 nhân viên phục vụ vào ca)
  router.post('/ca', async (req, res) => {
    const { ngayLam, gioBatDau, gioKetThuc, maNV = null } = req.body ?? {};
    const date = parseIsoDate(ngayLam);
    if (!date || !validTime(gioBatDau) || !validTime(gioKetThuc) || gioBatDau >= gioKetThuc) {
      return sendError(res, 400, 'INVALID_SHIFT', 'Chọn ngày làm và giờ kết thúc sau giờ bắt đầu trong cùng ngày.');
    }
    const staffCode = typeof maNV === 'string' && maNV.trim() ? maNV.trim() : null;
    if (staffCode && !validCode(staffCode)) {
      return sendError(res, 400, 'INVALID_STAFF', 'Mã nhân viên không hợp lệ.');
    }

    const maCa = 'CA_' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
    const pool = await getPool();
    await pool.request()
      .input('maCa', sql.VarChar(30), maCa)
      .input('ngayLam', sql.Date, date)
      .input('gioBatDau', sql.VarChar(5), gioBatDau)
      .input('gioKetThuc', sql.VarChar(5), gioKetThuc)
      .input('maNV', sql.VarChar(30), staffCode)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRY
          BEGIN TRANSACTION;
          INSERT INTO dbo.CA_LAM (MaCa, NgayLam, GioBatDau, GioKetThuc)
          VALUES (@maCa, @ngayLam, @gioBatDau, @gioKetThuc);

          IF @maNV IS NOT NULL
          BEGIN
            INSERT INTO dbo.LAM_VIEC (MaNV, MaCa)
            SELECT MaNV, @maCa FROM dbo.PHUC_VU WHERE MaNV = @maNV;
            IF @@ROWCOUNT = 0
              THROW 51401, N'Nhân viên phục vụ không tồn tại hoặc không hợp lệ.', 1;
          END;
          COMMIT TRANSACTION;
        END TRY
        BEGIN CATCH
          IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
          THROW;
        END CATCH;
      `);

    res.status(201).json({
      data: {
        MaCa: maCa,
        NgayLam: ngayLam,
        GioBatDau: `${gioBatDau}:00`,
        GioKetThuc: `${gioKetThuc}:00`,
      },
    });
  });

  // 5. Chi tiết 1 ca làm: nhân viên trong ca, nhân viên có thể thêm vào ca, phân công bàn, danh sách bàn
  router.get('/:maCa/chi-tiet', async (req, res) => {
    const { maCa } = req.params;
    if (!validCode(maCa)) {
      return sendError(res, 400, 'INVALID_SHIFT', 'Mã ca không hợp lệ.');
    }

    const pool = await getPool();
    const { recordsets } = await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .query(`
        SELECT MaCa,
               CONVERT(VARCHAR(10), NgayLam, 23) AS NgayLam,
               CONVERT(VARCHAR(8), GioBatDau, 108) AS GioBatDau,
               CONVERT(VARCHAR(8), GioKetThuc, 108) AS GioKetThuc
        FROM dbo.CA_LAM
        WHERE MaCa = @maCa;

        SELECT n.MaNV AS maNV,
               n.HoTen AS hoTen,
               p.SoBanPhuTrachToiDa AS soBanToiDa,
               (SELECT COUNT(*) FROM dbo.PHAN_CONG pc WHERE pc.MaCa = @maCa AND pc.MaNV = n.MaNV) AS soBanDangPhuTrach
        FROM dbo.LAM_VIEC AS l
        JOIN dbo.PHUC_VU AS p ON p.MaNV = l.MaNV
        JOIN dbo.NHAN_VIEN AS n ON n.MaNV = l.MaNV
        WHERE l.MaCa = @maCa
        ORDER BY n.HoTen, n.MaNV;

        SELECT n.MaNV AS maNV,
               n.HoTen AS hoTen,
               CONVERT(VARCHAR(10), n.NgayVaoLam, 23) AS ngayVaoLam,
               p.SoBanPhuTrachToiDa AS soBanToiDa
        FROM dbo.PHUC_VU AS p
        JOIN dbo.NHAN_VIEN AS n ON n.MaNV = p.MaNV
        WHERE n.TrangThaiLamViec = 'DangLam'
          AND NOT EXISTS (
            SELECT 1 FROM dbo.LAM_VIEC AS l WHERE l.MaCa = @maCa AND l.MaNV = n.MaNV
          )
        ORDER BY n.HoTen, n.MaNV;

        SELECT pc.MaNV AS maNV,
               n.HoTen AS hoTen,
               pc.MaBan AS maBan,
               b.TenBan AS tenBan,
               b.TrangThaiHoatDong AS trangThaiBan
        FROM dbo.PHAN_CONG AS pc
        JOIN dbo.NHAN_VIEN AS n ON n.MaNV = pc.MaNV
        JOIN dbo.BAN AS b ON b.MaBan = pc.MaBan
        WHERE pc.MaCa = @maCa
        ORDER BY b.SoThuTu, b.MaBan, n.HoTen, n.MaNV;

        SELECT MaBan AS maBan,
               TenBan AS tenBan,
               SoGhe AS soGhe,
               TrangThaiHoatDong AS trangThaiHoatDong
        FROM dbo.BAN
        ORDER BY CASE WHEN TrangThaiHoatDong = 'HoatDong' THEN 0 ELSE 1 END, SoThuTu, MaBan;
      `);

    const [shifts, staffInShift, availableStaff, assignments, tables] = recordsets;
    if (!shifts.length) {
      return sendError(res, 404, 'SHIFT_NOT_FOUND', 'Không tìm thấy ca làm.');
    }

    res.json({
      data: {
        shift: shifts[0],
        staffInShift,
        availableStaff,
        assignments,
        tables,
      },
    });
  });

  // 6. Gán nhân viên phục vụ có sẵn vào ca (INSERT dbo.LAM_VIEC -> kích hoạt trg_N2_LamViec_HopLe 51401/51402)
  router.post('/:maCa/nhan-vien', async (req, res) => {
    const { maCa } = req.params;
    const { maNV } = req.body ?? {};
    if (!validCode(maCa) || !validCode(maNV)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Chọn ca làm và nhân viên phục vụ hợp lệ.');
    }

    const pool = await getPool();
    await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .input('maNV', sql.VarChar(30), maNV.trim())
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.PHUC_VU WHERE MaNV = @maNV)
          THROW 51401, N'Nhân viên được chọn không có vai trò phục vụ.', 1;
        INSERT INTO dbo.LAM_VIEC (MaNV, MaCa) VALUES (@maNV, @maCa);
      `);

    res.status(201).json({ data: { maCa: maCa.trim(), maNV: maNV.trim() } });
  });

  // 7. Gỡ nhân viên khỏi ca (chỉ khi nhân viên chưa có phân công bàn trong ca này)
  router.delete('/:maCa/nhan-vien/:maNV', async (req, res) => {
    const { maCa, maNV } = req.params;
    if (!validCode(maCa) || !validCode(maNV)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã ca hoặc mã nhân viên không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .input('maNV', sql.VarChar(30), maNV.trim())
      .query(`
        IF EXISTS (SELECT 1 FROM dbo.PHAN_CONG WHERE MaCa = @maCa AND MaNV = @maNV)
          THROW 51403, N'Cần xóa các bàn đã phân công cho nhân viên này trong ca trước khi gỡ khỏi ca.', 1;
        DELETE FROM dbo.LAM_VIEC WHERE MaCa = @maCa AND MaNV = @maNV;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'SHIFT_STAFF_NOT_FOUND', 'Nhân viên không nằm trong ca làm này.');
    }
    res.status(204).end();
  });

  // 8. Thêm phân công bàn cho nhân viên trong ca -> kích hoạt trg_N2_PhanCong_GioiHan (51405) & trg_PhanCong_BanHoatDong (51406)
  router.post('/:maCa/phan-cong', async (req, res) => {
    const { maCa } = req.params;
    const { maNV, maBan } = req.body ?? {};
    if (!validCode(maCa) || !validCode(maNV) || !validCode(maBan)) {
      return sendError(res, 400, 'INVALID_ASSIGNMENT', 'Chọn nhân viên phục vụ và bàn hợp lệ.');
    }

    const pool = await getPool();
    await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .input('maNV', sql.VarChar(30), maNV.trim())
      .input('maBan', sql.VarChar(30), maBan.trim())
      .query(`
        INSERT INTO dbo.PHAN_CONG (MaNV, MaBan, MaCa)
        VALUES (@maNV, @maBan, @maCa);
      `);

    res.status(201).json({ data: { maCa: maCa.trim(), maNV: maNV.trim(), maBan: maBan.trim() } });
  });

  // 9. Sửa phân công bàn
  router.put('/:maCa/phan-cong/:oldNV/:oldBan', async (req, res) => {
    const { maCa, oldNV, oldBan } = req.params;
    const { maNV, maBan } = req.body ?? {};
    if (![maCa, oldNV, oldBan, maNV, maBan].every(validCode)) {
      return sendError(res, 400, 'INVALID_ASSIGNMENT', 'Chọn nhân viên phục vụ và bàn hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .input('oldNV', sql.VarChar(30), oldNV.trim())
      .input('oldBan', sql.VarChar(30), oldBan.trim())
      .input('maNV', sql.VarChar(30), maNV.trim())
      .input('maBan', sql.VarChar(30), maBan.trim())
      .query(`
        IF @maNV = @oldNV AND @maBan = @oldBan
          SELECT COUNT(*) AS affected FROM dbo.PHAN_CONG WHERE MaCa = @maCa AND MaNV = @oldNV AND MaBan = @oldBan;
        ELSE
        BEGIN
          UPDATE dbo.PHAN_CONG
          SET MaNV = @maNV, MaBan = @maBan
          WHERE MaCa = @maCa AND MaNV = @oldNV AND MaBan = @oldBan;
          SELECT @@ROWCOUNT AS affected;
        END;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'ASSIGNMENT_NOT_FOUND', 'Không tìm thấy phân công cần cập nhật.');
    }
    res.json({ data: { maCa: maCa.trim(), maNV: maNV.trim(), maBan: maBan.trim() } });
  });

  // 10. Xóa phân công bàn -> kích hoạt trg_N2_PhanCong_GioiHan (chặn xóa nếu đã có giao dịch mã 51403)
  router.delete('/:maCa/phan-cong/:maNV/:maBan', async (req, res) => {
    const { maCa, maNV, maBan } = req.params;
    if (![maCa, maNV, maBan].every(validCode)) {
      return sendError(res, 400, 'INVALID_ASSIGNMENT', 'Thông tin phân công không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maCa', sql.VarChar(30), maCa.trim())
      .input('maNV', sql.VarChar(30), maNV.trim())
      .input('maBan', sql.VarChar(30), maBan.trim())
      .query(`
        DELETE FROM dbo.PHAN_CONG
        WHERE MaCa = @maCa AND MaNV = @maNV AND MaBan = @maBan;
        SELECT @@ROWCOUNT AS affected;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'ASSIGNMENT_NOT_FOUND', 'Không tìm thấy phân công cần xóa.');
    }
    res.status(204).end();
  });

  return router;
}
