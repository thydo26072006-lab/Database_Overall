import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { validStaffContact } from '../utils/level2-http.js';

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return null;
  }
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function createShiftReportRouter(getPool, sql) {
  const router = Router();
  router.get('/', async (req, res) => {
    const from = parseDate(req.query.tuNgay);
    const to = parseDate(req.query.denNgay);
    if (!from || !to || from > to) {
      return res.status(400).json({
        code: 'INVALID_DATE_RANGE',
        message: 'Nhập đủ ngày hợp lệ và chọn ngày bắt đầu không sau ngày kết thúc.',
      });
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
        return res.json({ data: [], code: 'NO_SHIFTS', message: 'Không có ca làm trong khoảng ngày đã chọn.' });
      }
      if (error.number === 51311) {
        return res.status(400).json({ code: 'INVALID_DATE_RANGE', message: error.message });
      }
      console.error('Tổng hợp phân công theo ca:', error.code, error.number);
      return res.status(500).json({ code: 'REPORT_FAILED', message: 'Không thể tải báo cáo. Vui lòng thử lại.' });
    }
  });
  const detailPath = '/:maCa/phan-cong';
  const assignmentPath = detailPath + '/:maNV/:maBan';
  const validCode = (value) => typeof value === 'string' && value.length <= 30 && value.trim().length > 0;
  const assignmentError = (res, status, code, message) => res.status(status).json({ code, message });

  router.get('/nhan-vien-phuc-vu', async (_req, res) => {
    const pool = await getPool();
    const { recordset } = await pool.request().query(`
      SELECT n.MaNV, n.HoTen FROM dbo.PHUC_VU AS v
      JOIN dbo.NHAN_VIEN AS n ON n.MaNV = v.MaNV
      WHERE n.TrangThaiLamViec = 'DangLam' ORDER BY n.HoTen, n.MaNV;
    `);
    return res.json({ data: recordset });
  });

  router.post('/nhan-vien-phuc-vu', async (req, res) => {
    const { maNV: rawCode, hoTen: rawName, ngayVaoLam, soBanToiDa = null, lienHe } = req.body ?? {};
    const maNV = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    const hoTen = typeof rawName === 'string' ? rawName.trim() : '';
    const date = parseDate(ngayVaoLam);
    if (!/^[A-Z0-9_-]{1,30}$/.test(maNV) || !hoTen || hoTen.length > 200 || !date ||
        (soBanToiDa !== null && (!Number.isInteger(soBanToiDa) || soBanToiDa < 0 || soBanToiDa > 2147483647))) {
      return assignmentError(res, 400, 'INVALID_STAFF', 'Nhập mã nhân viên, họ tên và ngày vào làm hợp lệ. Số bàn tối đa phải là số nguyên không âm.');
    }
    if (!validStaffContact(lienHe)) {
      return assignmentError(res, 400, 'INVALID_STAFF_CONTACT', 'Nhập một số điện thoại hoặc email hợp lệ.');
    }

    try {
      const pool = await getPool();
      await pool.request()
        .input('maNV', sql.VarChar(30), maNV)
        .input('hoTen', sql.NVarChar(200), hoTen)
        .input('ngayVaoLam', sql.Date, date)
        .input('soBanToiDa', sql.Int, soBanToiDa)
        .input('loai', sql.VarChar(10), lienHe.loai)
        .input('giaTri', sql.VarChar(254), lienHe.giaTri).query(`
          SET XACT_ABORT ON;
          BEGIN TRY
            BEGIN TRANSACTION;
            IF EXISTS (SELECT 1 FROM dbo.NHAN_VIEN WITH (UPDLOCK,HOLDLOCK) WHERE MaNV=@maNV)
              THROW 51407, N'Mã nhân viên đã tồn tại.', 1;
            INSERT dbo.NHAN_VIEN (MaNV, HoTen, TrangThaiLamViec, NgayVaoLam, DuocLapPhieuKho, LuongCoSo)
            VALUES (@maNV, @hoTen, 'DangLam', @ngayVaoLam, 0, 0);
            INSERT dbo.PHUC_VU (MaNV, SoBanPhuTrachToiDa) VALUES (@maNV, @soBanToiDa);
            INSERT dbo.LIEN_HE_NHAN_VIEN (MaNV, Loai, GiaTri) VALUES (@maNV, @loai, @giaTri);
            COMMIT TRANSACTION;
          END TRY
          BEGIN CATCH
            IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
            THROW;
          END CATCH;
        `);
      return res.status(201).json({ data: { MaNV: maNV, HoTen: hoTen } });
    } catch (error) {
      if (error.number === 51407) {
        return assignmentError(res, 409, 'STAFF_CODE_EXISTS', 'Mã nhân viên đã tồn tại. Hãy dùng mã khác.');
      }
      if (error.number === 2627 || error.number === 2601) {
        return assignmentError(res, 409, 'STAFF_CONTACT_EXISTS', 'Liên hệ này đã được dùng cho một nhân viên.');
      }
      throw error;
    }
  });

  router.post('/ca', async (req, res) => {
    const { ngayLam, gioBatDau, gioKetThuc, maNV } = req.body ?? {};
    const date = parseDate(ngayLam);
    const validTime = (time) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
    if (!date || !validTime(gioBatDau) || !validTime(gioKetThuc) || gioBatDau >= gioKetThuc || !validCode(maNV)) {
      return assignmentError(res, 400, 'INVALID_SHIFT', 'Chọn ngày, nhân viên và giờ kết thúc sau giờ bắt đầu trong cùng ngày.');
    }

    const maCa = 'CA_' + randomUUID().replaceAll('-', '').slice(0, 27).toUpperCase();
    try {
      const pool = await getPool();
      await pool.request()
        .input('maCa', sql.VarChar(30), maCa)
        .input('ngayLam', sql.Date, date)
        .input('gioBatDau', sql.VarChar(5), gioBatDau)
        .input('gioKetThuc', sql.VarChar(5), gioKetThuc)
        .input('maNV', sql.VarChar(30), maNV).query(`
          SET XACT_ABORT ON;
          BEGIN TRY
            BEGIN TRANSACTION;
            INSERT dbo.CA_LAM (MaCa, NgayLam, GioBatDau, GioKetThuc)
            VALUES (@maCa, @ngayLam, @gioBatDau, @gioKetThuc);
            INSERT dbo.LAM_VIEC (MaNV, MaCa)
            SELECT MaNV, @maCa FROM dbo.PHUC_VU WHERE MaNV = @maNV;
            IF @@ROWCOUNT = 0 THROW 51401, N'Nhân viên phục vụ không hợp lệ.', 1;
            COMMIT TRANSACTION;
          END TRY
          BEGIN CATCH
            IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
            THROW;
          END CATCH;
        `);
      return res.status(201).json({ data: { MaCa: maCa, NgayLam: ngayLam, GioBatDau: gioBatDau + ':00', GioKetThuc: gioKetThuc + ':00' } });
    } catch (error) {
      if (error.number === 51401) {
        return assignmentError(res, 409, 51401, 'Chọn nhân viên phục vụ đang làm và ngày ca từ ngày vào làm.');
      }
      if (error.number === 51402) {
        return assignmentError(res, 409, 51402, 'Nhân viên đã có ca trùng giờ. Chọn giờ hoặc nhân viên khác.');
      }
      throw error;
    }
  });

  router.get(detailPath, async (req, res) => {
    const { maCa } = req.params;
    if (!validCode(maCa)) return assignmentError(res, 400, 'INVALID_SHIFT', 'Mã ca không hợp lệ.');

    const pool = await getPool();
    const { recordsets } = await pool.request().input('maCa', sql.VarChar(30), maCa).query(`
      SELECT MaCa FROM dbo.CA_LAM WHERE MaCa = @maCa;
      SELECT p.MaNV, n.HoTen, p.MaBan, b.TenBan, b.TrangThaiHoatDong
      FROM dbo.PHAN_CONG AS p
      JOIN dbo.NHAN_VIEN AS n ON n.MaNV = p.MaNV
      JOIN dbo.BAN AS b ON b.MaBan = p.MaBan
      WHERE p.MaCa = @maCa ORDER BY b.SoThuTu, b.MaBan, n.HoTen, n.MaNV;
      SELECT n.MaNV, n.HoTen FROM dbo.LAM_VIEC AS l
      JOIN dbo.PHUC_VU AS v ON v.MaNV = l.MaNV
      JOIN dbo.NHAN_VIEN AS n ON n.MaNV = l.MaNV
      WHERE l.MaCa = @maCa AND n.TrangThaiLamViec = 'DangLam' ORDER BY n.HoTen, n.MaNV;
      SELECT MaBan, TenBan FROM dbo.BAN WHERE TrangThaiHoatDong = 'HoatDong' ORDER BY SoThuTu, MaBan;
    `);
    const [shifts, assignments, staff, tables] = recordsets;
    if (!shifts.length) return assignmentError(res, 404, 'SHIFT_NOT_FOUND', 'Không tìm thấy ca làm.');
    return res.json({ data: { assignments, staff, tables } });
  });

  async function saveAssignment(req, res) {
    const { maCa, maNV: oldStaff, maBan: oldTable } = req.params;
    const { maNV, maBan } = req.body ?? {};
    const editing = req.method === 'PUT';
    if (![maCa, maNV, maBan, ...(editing ? [oldStaff, oldTable] : [])].every(validCode)) {
      return assignmentError(res, 400, 'INVALID_ASSIGNMENT', 'Chọn nhân viên phục vụ và bàn hợp lệ.');
    }

    try {
      const pool = await getPool();
      const command = pool.request()
        .input('maCa', sql.VarChar(30), maCa)
        .input('maNV', sql.VarChar(30), maNV)
        .input('maBan', sql.VarChar(30), maBan);
      if (editing) {
        command.input('oldStaff', sql.VarChar(30), oldStaff).input('oldTable', sql.VarChar(30), oldTable);
      }
      const { recordset: [result] } = await command.query(editing ? `
        IF @maNV = @oldStaff AND @maBan = @oldTable
          SELECT COUNT(*) AS affected FROM dbo.PHAN_CONG WHERE MaCa = @maCa AND MaNV = @oldStaff AND MaBan = @oldTable;
        ELSE
        BEGIN
          UPDATE dbo.PHAN_CONG SET MaNV = @maNV, MaBan = @maBan
          WHERE MaCa = @maCa AND MaNV = @oldStaff AND MaBan = @oldTable;
          SELECT @@ROWCOUNT AS affected;
        END;
      ` : `
        INSERT dbo.PHAN_CONG (MaNV, MaBan, MaCa) VALUES (@maNV, @maBan, @maCa);
        SELECT @@ROWCOUNT AS affected;
      `);
      if (!result.affected) return assignmentError(res, 404, 'ASSIGNMENT_NOT_FOUND', 'Phân công đã thay đổi. Hãy mở lại chi tiết ca.');
      return res.status(editing ? 200 : 201).json({ data: { maCa, maNV, maBan } });
    } catch (error) {
      const known = {
        547: 'Ca, bàn hoặc nhân viên phục vụ không còn hợp lệ. Nhân viên cần có lịch làm trong ca này.',
        2601: 'Nhân viên này đã được phân công bàn này trong ca.',
        2627: 'Nhân viên này đã được phân công bàn này trong ca.',
        51403: 'Phân công đã dùng cho giao dịch nên không thể sửa.',
        51404: 'Không thể phân công nhân viên đã nghỉ.',
        51405: 'Phân công vượt số bàn tối đa của nhân viên trong ca.',
        51406: 'Bàn tạm ngưng không thể nhận phân công mới.',
      };
      if (known[error.number]) return assignmentError(res, 409, error.number, known[error.number]);
      throw error;
    }
  }

  router.post(detailPath, saveAssignment);
  router.put(assignmentPath, saveAssignment);

  return router;
}
