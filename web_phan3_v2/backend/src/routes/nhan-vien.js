import { Router } from 'express';
import { sendError } from '../utils/sql-errors.js';

function parseIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function cleanOptionalText(value, maxLen = 200) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen) return undefined;
  return trimmed;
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

function parseNumber(value, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  if (integer && !Number.isInteger(num)) return null;
  return num;
}

export function createNhanVienRouter(getPool, sql) {
  const router = Router();

  // 1. Lấy danh sách tất cả nhân viên kèm đầy đủ thông tin hồ sơ, vai trò, liên hệ và lương dẫn xuất
  router.get('/', async (_req, res) => {
    const pool = await getPool();
    const { recordset } = await pool.request().query(`
      SELECT n.MaNV AS maNV,
             n.HoTen AS hoTen,
             n.TrangThaiLamViec AS trangThaiLamViec,
             CONVERT(VARCHAR(10), n.NgaySinh, 23) AS ngaySinh,
             n.GioiTinh AS gioiTinh,
             n.DiaChiChiTiet AS diaChiChiTiet,
             n.DiaChiPhuongXa AS diaChiPhuongXa,
             n.DiaChiQuanHuyen AS diaChiQuanHuyen,
             n.DiaChiTinhThanh AS diaChiTinhThanh,
             CONVERT(VARCHAR(10), n.NgayVaoLam, 23) AS ngayVaoLam,
             CONVERT(VARCHAR(10), n.NgayNghiViec, 23) AS ngayNghiViec,
             n.TenNganHang AS tenNganHang,
             n.SoTaiKhoan AS soTaiKhoan,
             n.ChuTaiKhoan AS chuTaiKhoan,
             n.SoGiayToTuyThan AS soGiayToTuyThan,
             n.DuocLapPhieuKho AS duocLapPhieuKho,
             CONVERT(FLOAT, n.SoGioLam) AS soGioLam,
             CONVERT(FLOAT, n.LuongCoSo) AS luongCoSo,
             CONVERT(FLOAT, n.HeSoLuong) AS heSoLuong,
             CONVERT(FLOAT, l.Luong) AS luong,
             CONVERT(BIT, CASE WHEN pv.MaNV IS NULL THEN 0 ELSE 1 END) AS phucVu,
             pv.SoBanPhuTrachToiDa AS soBanPhuTrachToiDa,
             CONVERT(BIT, CASE WHEN tn.MaNV IS NULL THEN 0 ELSE 1 END) AS thuNgan,
             CONVERT(BIT, ISNULL(tn.DuocHuyHoaDon, 0)) AS duocHuyHoaDon,
             CONVERT(BIT, CASE WHEN ql.MaNV IS NULL THEN 0 ELSE 1 END) AS quanLy,
             CONVERT(BIT, ISNULL(ql.DuocDuyetKho, 0)) AS duocDuyetKho,
             (SELECT COUNT(*) FROM dbo.LAM_VIEC lv WHERE lv.MaNV = n.MaNV) AS soCaLam,
             (
               SELECT c.Loai AS loai, c.GiaTri AS giaTri
               FROM dbo.LIEN_HE_NHAN_VIEN AS c
               WHERE c.MaNV = n.MaNV
               ORDER BY c.Loai, c.GiaTri
               FOR JSON PATH
             ) AS lienHeJson
      FROM dbo.NHAN_VIEN AS n
      LEFT JOIN dbo.v_N2_LuongNhanVien AS l ON l.MaNV = n.MaNV
      LEFT JOIN dbo.PHUC_VU AS pv ON pv.MaNV = n.MaNV
      LEFT JOIN dbo.THU_NGAN AS tn ON tn.MaNV = n.MaNV
      LEFT JOIN dbo.QUAN_LY AS ql ON ql.MaNV = n.MaNV
      ORDER BY CASE WHEN n.TrangThaiLamViec = 'DangLam' THEN 0 ELSE 1 END, n.HoTen, n.MaNV;
    `);

    const data = recordset.map(({ lienHeJson, ...row }) => ({
      ...row,
      lienHe: lienHeJson ? JSON.parse(lienHeJson) : [],
    }));
    res.json({ data });
  });

  // 2. Tạo mới hoặc cập nhật đầy đủ thông tin nhân viên
  async function saveEmployee(req, res) {
    const isEdit = req.method === 'PUT';
    const b = req.body ?? {};
    const rawCode = isEdit ? req.params.maNV : b.maNV;
    const maNV = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    const hoTen = typeof b.hoTen === 'string' ? b.hoTen.trim() : '';
    const trangThaiLamViec = b.trangThaiLamViec ?? 'DangLam';
    const ngayVaoLam = parseIsoDate(b.ngayVaoLam);
    const ngaySinh = b.ngaySinh ? parseIsoDate(b.ngaySinh) : null;
    const ngayNghiViec = b.ngayNghiViec ? parseIsoDate(b.ngayNghiViec) : null;
    const gioiTinh = cleanOptionalText(b.gioiTinh, 30);

    if (!/^[A-Z0-9_-]{1,30}$/.test(maNV) || !hoTen || hoTen.length > 200) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập mã nhân viên (tối đa 30 ký tự ASCII) và họ tên hợp lệ.');
    }
    if (!['DangLam', 'DaNghi'].includes(trangThaiLamViec)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Trạng thái làm việc phải là DangLam hoặc DaNghi.');
    }
    if (!ngayVaoLam) {
      return sendError(res, 400, 'INVALID_INPUT', 'Nhập ngày vào làm hợp lệ.');
    }
    if (b.ngaySinh && !ngaySinh) {
      return sendError(res, 400, 'INVALID_INPUT', 'Ngày sinh không hợp lệ.');
    }
    if (b.ngayNghiViec && !ngayNghiViec) {
      return sendError(res, 400, 'INVALID_INPUT', 'Ngày nghỉ việc không hợp lệ.');
    }
    if (trangThaiLamViec === 'DaNghi' && !ngayNghiViec) {
      return sendError(res, 400, 'INVALID_INPUT', 'Cần nhập ngày nghỉ việc khi chuyển trạng thái sang Đã nghỉ.');
    }
    if (ngayNghiViec && ngayNghiViec < ngayVaoLam) {
      return sendError(res, 400, 'INVALID_INPUT', 'Ngày nghỉ việc không được trước ngày vào làm.');
    }
    if (gioiTinh !== null && !['Nam', 'Nu', 'Khac'].includes(gioiTinh)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Giới tính chỉ nhận Nam, Nu hoặc Khac.');
    }

    const diaChiChiTiet = cleanOptionalText(b.diaChiChiTiet);
    const diaChiPhuongXa = cleanOptionalText(b.diaChiPhuongXa);
    const diaChiQuanHuyen = cleanOptionalText(b.diaChiQuanHuyen);
    const diaChiTinhThanh = cleanOptionalText(b.diaChiTinhThanh);
    const tenNganHang = cleanOptionalText(b.tenNganHang);
    const soTaiKhoan = cleanOptionalText(b.soTaiKhoan);
    const chuTaiKhoan = cleanOptionalText(b.chuTaiKhoan);
    const soGiayToTuyThan = cleanOptionalText(b.soGiayToTuyThan);

    if ([diaChiChiTiet, diaChiPhuongXa, diaChiQuanHuyen, diaChiTinhThanh, tenNganHang, soTaiKhoan, chuTaiKhoan, soGiayToTuyThan].includes(undefined)) {
      return sendError(res, 400, 'INVALID_INPUT', 'Các trường địa chỉ, ngân hàng và giấy tờ không vượt quá 200 ký tự.');
    }

    const soGioLam = parseNumber(b.soGioLam ?? 0, { min: 0, max: 99999999.99 });
    const luongCoSo = parseNumber(b.luongCoSo ?? 0, { min: 0, max: 999999999999 });
    const heSoLuong = parseNumber(b.heSoLuong ?? 1, { min: 0.01, max: 999.99 });
    if (soGioLam === null || luongCoSo === null || heSoLuong === null) {
      return sendError(res, 400, 'INVALID_INPUT', 'Số giờ làm và lương cơ sở phải không âm; hệ số lương phải lớn hơn 0.');
    }

    const phucVu = Boolean(b.phucVu);
    const thuNgan = Boolean(b.thuNgan);
    const quanLy = Boolean(b.quanLy);
    if (!phucVu && !thuNgan && !quanLy) {
      return sendError(res, 400, 'INVALID_ROLES', 'Mỗi nhân viên phải thuộc ít nhất một vai trò (Phục vụ, Thu ngân hoặc Quản lý).');
    }

    const duocLapPhieuKho = Boolean(b.duocLapPhieuKho);
    const duocHuyHoaDon = Boolean(b.duocHuyHoaDon);
    const duocDuyetKho = Boolean(b.duocDuyetKho);

    const rawMaxTables = b.soBanPhuTrachToiDa;
    const soBanPhuTrachToiDa =
      rawMaxTables === '' || rawMaxTables === null || rawMaxTables === undefined
        ? null
        : parseNumber(rawMaxTables, { min: 0, max: 2147483647, integer: true });
    if (rawMaxTables !== '' && rawMaxTables !== null && rawMaxTables !== undefined && soBanPhuTrachToiDa === null) {
      return sendError(res, 400, 'INVALID_INPUT', 'Số bàn phụ trách tối đa phải là số nguyên.');
    }

    const rawContacts = Array.isArray(b.lienHe) ? b.lienHe : [];
    if (rawContacts.length === 0 || rawContacts.length > 20 || rawContacts.some((c) => !validContact(c))) {
      return sendError(res, 400, 'INVALID_CONTACTS', 'Cần ít nhất một số điện thoại (8–19 số) hoặc email hợp lệ.');
    }
    const normalizedContacts = rawContacts.map((c) => ({
      loai: c.loai,
      giaTri: c.loai === 'Email' ? c.giaTri.trim().toLowerCase() : c.giaTri.trim(),
    }));
    const uniqueKeys = new Set(normalizedContacts.map((c) => `${c.loai}:${c.giaTri}`));
    if (uniqueKeys.size !== normalizedContacts.length) {
      return sendError(res, 400, 'DUPLICATE_CONTACT', 'Không nhập trùng lặp cùng một số điện thoại hoặc email.');
    }

    const pool = await getPool();
    const request = pool.request()
      .input('maNV', sql.VarChar(30), maNV)
      .input('hoTen', sql.NVarChar(200), hoTen)
      .input('trangThai', sql.VarChar(30), trangThaiLamViec)
      .input('ngaySinh', sql.Date, ngaySinh)
      .input('gioiTinh', sql.VarChar(30), gioiTinh)
      .input('diaChiChiTiet', sql.NVarChar(200), diaChiChiTiet)
      .input('diaChiPhuongXa', sql.NVarChar(200), diaChiPhuongXa)
      .input('diaChiQuanHuyen', sql.NVarChar(200), diaChiQuanHuyen)
      .input('diaChiTinhThanh', sql.NVarChar(200), diaChiTinhThanh)
      .input('ngayVaoLam', sql.Date, ngayVaoLam)
      .input('ngayNghiViec', sql.Date, ngayNghiViec)
      .input('tenNganHang', sql.NVarChar(200), tenNganHang)
      .input('soTaiKhoan', sql.NVarChar(200), soTaiKhoan)
      .input('chuTaiKhoan', sql.NVarChar(200), chuTaiKhoan)
      .input('soGiayTo', sql.NVarChar(200), soGiayToTuyThan)
      .input('duocLapPhieuKho', sql.Bit, duocLapPhieuKho)
      .input('soGioLam', sql.Decimal(10, 2), soGioLam)
      .input('luongCoSo', sql.Decimal(18, 2), luongCoSo)
      .input('heSoLuong', sql.Decimal(5, 2), heSoLuong)
      .input('phucVu', sql.Bit, phucVu)
      .input('soBanToiDa', sql.Int, soBanPhuTrachToiDa)
      .input('thuNgan', sql.Bit, thuNgan)
      .input('duocHuyHoaDon', sql.Bit, duocHuyHoaDon)
      .input('quanLy', sql.Bit, quanLy)
      .input('duocDuyetKho', sql.Bit, duocDuyetKho)
      .input('contactsJson', sql.NVarChar(sql.MAX), JSON.stringify(normalizedContacts));

    const { recordset } = await request.query(`
      SET XACT_ABORT ON;
      BEGIN TRY
        BEGIN TRANSACTION;
        ${isEdit ? `
          IF NOT EXISTS (SELECT 1 FROM dbo.NHAN_VIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaNV = @maNV)
          BEGIN
            COMMIT TRANSACTION;
            SELECT 0 AS affected;
            RETURN;
          END;
          IF EXISTS (
            SELECT 1 FROM dbo.LAM_VIEC l JOIN dbo.CA_LAM c ON c.MaCa = l.MaCa
            WHERE l.MaNV = @maNV AND c.NgayLam < @ngayVaoLam
          )
            THROW 51408, N'Ngày vào làm không được sau ngày ca làm đã xếp của nhân viên.', 1;
          IF @trangThai = 'DaNghi' AND EXISTS (
            SELECT 1 FROM dbo.LAM_VIEC l JOIN dbo.CA_LAM c ON c.MaCa = l.MaCa
            WHERE l.MaNV = @maNV AND c.NgayLam > @ngayNghiViec
          )
            THROW 51409, N'Nhân viên vẫn còn ca làm sau ngày nghỉ việc.', 1;

          UPDATE dbo.NHAN_VIEN
          SET HoTen = @hoTen,
              TrangThaiLamViec = @trangThai,
              NgaySinh = @ngaySinh,
              GioiTinh = @gioiTinh,
              DiaChiChiTiet = @diaChiChiTiet,
              DiaChiPhuongXa = @diaChiPhuongXa,
              DiaChiQuanHuyen = @diaChiQuanHuyen,
              DiaChiTinhThanh = @diaChiTinhThanh,
              NgayVaoLam = @ngayVaoLam,
              NgayNghiViec = @ngayNghiViec,
              TenNganHang = @tenNganHang,
              SoTaiKhoan = @soTaiKhoan,
              ChuTaiKhoan = @chuTaiKhoan,
              SoGiayToTuyThan = @soGiayTo,
              DuocLapPhieuKho = @duocLapPhieuKho,
              SoGioLam = @soGioLam,
              LuongCoSo = @luongCoSo,
              HeSoLuong = @heSoLuong
          WHERE MaNV = @maNV;
        ` : `
          IF EXISTS (SELECT 1 FROM dbo.NHAN_VIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaNV = @maNV)
            THROW 51407, N'Mã nhân viên đã tồn tại.', 1;
          INSERT INTO dbo.NHAN_VIEN (
            MaNV, HoTen, TrangThaiLamViec, NgaySinh, GioiTinh,
            DiaChiChiTiet, DiaChiPhuongXa, DiaChiQuanHuyen, DiaChiTinhThanh,
            NgayVaoLam, NgayNghiViec, TenNganHang, SoTaiKhoan, ChuTaiKhoan,
            SoGiayToTuyThan, DuocLapPhieuKho, SoGioLam, LuongCoSo, HeSoLuong
          ) VALUES (
            @maNV, @hoTen, @trangThai, @ngaySinh, @gioiTinh,
            @diaChiChiTiet, @diaChiPhuongXa, @diaChiQuanHuyen, @diaChiTinhThanh,
            @ngayVaoLam, @ngayNghiViec, @tenNganHang, @soTaiKhoan, @chuTaiKhoan,
            @soGiayTo, @duocLapPhieuKho, @soGioLam, @luongCoSo, @heSoLuong
          );
        `}

        IF @phucVu = 1
        BEGIN
          DECLARE @coPhucVu BIT=0, @gioiHanCu INT;
          SELECT @coPhucVu=1, @gioiHanCu=SoBanPhuTrachToiDa
          FROM dbo.PHUC_VU WITH (UPDLOCK, HOLDLOCK) WHERE MaNV = @maNV;
          IF @soBanToiDa = 0 AND ISNULL(@gioiHanCu,-1) <> 0
            THROW 51411, N'Số bàn phụ trách tối đa phải lớn hơn 0.', 1;
          IF @soBanToiDa IS NOT NULL AND EXISTS (
            SELECT MaCa FROM dbo.PHAN_CONG
            WHERE MaNV = @maNV
            GROUP BY MaCa HAVING COUNT(*) > @soBanToiDa
          )
            THROW 51405, N'Giới hạn số bàn mới thấp hơn số bàn đã phân công.', 1;

          IF @coPhucVu = 0
            INSERT INTO dbo.PHUC_VU (MaNV, SoBanPhuTrachToiDa) VALUES (@maNV, @soBanToiDa);
          ELSE IF EXISTS (SELECT @gioiHanCu EXCEPT SELECT @soBanToiDa)
            UPDATE dbo.PHUC_VU SET SoBanPhuTrachToiDa = @soBanToiDa WHERE MaNV = @maNV;
        END
        ELSE DELETE FROM dbo.PHUC_VU WHERE MaNV = @maNV;

        IF @thuNgan = 1
        BEGIN
          UPDATE dbo.THU_NGAN SET DuocHuyHoaDon = @duocHuyHoaDon WHERE MaNV = @maNV;
          IF @@ROWCOUNT = 0 INSERT INTO dbo.THU_NGAN (MaNV, DuocHuyHoaDon) VALUES (@maNV, @duocHuyHoaDon);
        END
        ELSE DELETE FROM dbo.THU_NGAN WHERE MaNV = @maNV;

        IF @quanLy = 1
        BEGIN
          UPDATE dbo.QUAN_LY SET DuocDuyetKho = @duocDuyetKho WHERE MaNV = @maNV;
          IF @@ROWCOUNT = 0 INSERT INTO dbo.QUAN_LY (MaNV, DuocDuyetKho) VALUES (@maNV, @duocDuyetKho);
        END
        ELSE DELETE FROM dbo.QUAN_LY WHERE MaNV = @maNV;

        DELETE FROM dbo.LIEN_HE_NHAN_VIEN WHERE MaNV = @maNV;
        INSERT INTO dbo.LIEN_HE_NHAN_VIEN (MaNV, Loai, GiaTri)
        SELECT @maNV, loai, giaTri
        FROM OPENJSON(@contactsJson) WITH (loai VARCHAR(10), giaTri VARCHAR(254));

        COMMIT TRANSACTION;
        SELECT 1 AS affected;
      END TRY
      BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
      END CATCH;
    `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy nhân viên cần cập nhật.');
    }
    res.status(isEdit ? 200 : 201).json({ data: { maNV } });
  }

  router.post('/', saveEmployee);
  router.put('/:maNV', saveEmployee);

  // Giữ hồ sơ nhân viên đã có ca làm hoặc phân công.
  router.delete('/:maNV', async (req, res) => {
    const maNV = typeof req.params.maNV === 'string' ? req.params.maNV.trim().toUpperCase() : '';
    if (!maNV || maNV.length > 30) {
      return sendError(res, 400, 'INVALID_INPUT', 'Mã nhân viên không hợp lệ.');
    }

    const pool = await getPool();
    const { recordset } = await pool.request()
      .input('maNV', sql.VarChar(30), maNV)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRY
          BEGIN TRANSACTION;
          IF NOT EXISTS (SELECT 1 FROM dbo.NHAN_VIEN WITH (UPDLOCK, HOLDLOCK) WHERE MaNV = @maNV)
          BEGIN
            COMMIT TRANSACTION;
            SELECT 0 AS affected;
            RETURN;
          END;
          IF EXISTS (SELECT 1 FROM dbo.LAM_VIEC WHERE MaNV = @maNV)
             OR EXISTS (SELECT 1 FROM dbo.PHAN_CONG WHERE MaNV = @maNV)
            THROW 51410, N'Không thể xóa nhân viên đã có lịch làm hoặc phân công ca.', 1;
          DELETE FROM dbo.LIEN_HE_NHAN_VIEN WHERE MaNV = @maNV;
          DELETE FROM dbo.PHUC_VU WHERE MaNV = @maNV;
          DELETE FROM dbo.THU_NGAN WHERE MaNV = @maNV;
          DELETE FROM dbo.QUAN_LY WHERE MaNV = @maNV;
          DELETE FROM dbo.NHAN_VIEN WHERE MaNV = @maNV;
          COMMIT TRANSACTION;
          SELECT 1 AS affected;
        END TRY
        BEGIN CATCH
          IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
          THROW;
        END CATCH;
      `);

    if (!recordset[0]?.affected) {
      return sendError(res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy nhân viên cần xóa.');
    }
    res.status(204).end();
  });

  return router;
}
