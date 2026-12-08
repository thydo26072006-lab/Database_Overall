/* ============================================================================
   BỔ SUNG TRIGGER BẢO VỆ NHÓM NHÂN SỰ (NHAN_VIEN, PHUC_VU)
   - Chạy bổ sung trên CSDL hiện có (idempotent với CREATE OR ALTER TRIGGER).
   - Bổ sung cho bộ trigger phân ca/phân công sẵn có:
       + dbo.trg_N2_LamViec_HopLe (LAM_VIEC)
       + dbo.trg_N2_CaLam_KiemLai (CA_LAM)
       + dbo.trg_N2_PhanCong_GioiHan (PHAN_CONG)
       + dbo.trg_PhanCong_BanHoatDong (PHAN_CONG)
   ============================================================================ */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* 1. Bảo vệ cập nhật trên dbo.NHAN_VIEN (NgayVaoLam, TrangThaiLamViec/NgayNghiViec) */
CREATE OR ALTER TRIGGER dbo.trg_N4_NhanVien_HopLe
ON dbo.NHAN_VIEN
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- 1a. Khi cập nhật NgayVaoLam: không được muộn hơn ngày của các ca làm đã xếp
    IF UPDATE(NgayVaoLam)
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM inserted AS i
            JOIN dbo.LAM_VIEC AS l ON l.MaNV = i.MaNV
            JOIN dbo.CA_LAM AS c ON c.MaCa = l.MaCa
            WHERE c.NgayLam < i.NgayVaoLam
        )
            THROW 51408, N'Ngày vào làm không được sau ngày ca làm đã xếp của nhân viên.', 1;
    END;

    -- 1b. Khi chuyển sang DaNghi: không được còn ca làm sau NgayNghiViec
    IF UPDATE(TrangThaiLamViec) OR UPDATE(NgayNghiViec)
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM inserted AS i
            JOIN dbo.LAM_VIEC AS l ON l.MaNV = i.MaNV
            JOIN dbo.CA_LAM AS c ON c.MaCa = l.MaCa
            WHERE i.TrangThaiLamViec = 'DaNghi'
              AND i.NgayNghiViec IS NOT NULL
              AND c.NgayLam > i.NgayNghiViec
        )
            THROW 51409, N'Nhân viên vẫn còn ca làm sau ngày nghỉ việc.', 1;
    END;
END;
GO

/* 2. Chặn xóa dbo.NHAN_VIEN trước kiểm tra FK nếu nhân viên còn lịch làm hoặc phân công */
CREATE OR ALTER TRIGGER dbo.trg_N4_NhanVien_ChanXoa
ON dbo.NHAN_VIEN
INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM deleted) RETURN;

    IF EXISTS (
        SELECT 1
        FROM deleted AS d
        WHERE EXISTS (SELECT 1 FROM dbo.LAM_VIEC AS l WHERE l.MaNV = d.MaNV)
           OR EXISTS (SELECT 1 FROM dbo.PHAN_CONG AS p WHERE p.MaNV = d.MaNV)
    )
        THROW 51410, N'Không thể xóa nhân viên đã có lịch làm hoặc phân công ca.', 1;

    DELETE n
    FROM dbo.NHAN_VIEN AS n
    JOIN deleted AS d ON d.MaNV = n.MaNV;
END;
GO

/* 3. Bảo vệ giới hạn số bàn tối đa mỗi ca trên dbo.PHUC_VU */
CREATE OR ALTER TRIGGER dbo.trg_N4_PhucVu_GiamGioiHanBan
ON dbo.PHUC_VU
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- 3a. Nếu có đặt giới hạn số bàn tối đa thì bắt buộc > 0 (NULL = không giới hạn)
    IF EXISTS (
        SELECT 1
        FROM inserted AS i
        WHERE i.SoBanPhuTrachToiDa IS NOT NULL
          AND i.SoBanPhuTrachToiDa <= 0
    )
        THROW 51411, N'Số bàn phụ trách tối đa phải lớn hơn 0 (hoặc để trống nếu không giới hạn).', 1;

    -- 3b. Khi hạ giới hạn số bàn tối đa: kiểm tra lại mọi ca nhân viên đang được phân công
    IF EXISTS (
        SELECT 1
        FROM dbo.PHAN_CONG AS p
        JOIN inserted AS i ON i.MaNV = p.MaNV
        WHERE i.SoBanPhuTrachToiDa IS NOT NULL
        GROUP BY p.MaNV, p.MaCa, i.SoBanPhuTrachToiDa
        HAVING COUNT(*) > i.SoBanPhuTrachToiDa
    )
        THROW 51405, N'Giới hạn số bàn mới thấp hơn số bàn nhân viên đang được phân công trong ca.', 1;
END;
GO
