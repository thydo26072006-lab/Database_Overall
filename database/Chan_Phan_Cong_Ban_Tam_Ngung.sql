CREATE OR ALTER TRIGGER dbo.trg_PhanCong_BanHoatDong
ON dbo.PHAN_CONG AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted i
        JOIN dbo.BAN b WITH (UPDLOCK, HOLDLOCK) ON b.MaBan = i.MaBan
        WHERE b.TrangThaiHoatDong = 'TamNgung'
          AND NOT EXISTS (
              SELECT 1 FROM deleted d WHERE d.MaNV = i.MaNV AND d.MaBan = i.MaBan AND d.MaCa = i.MaCa
          )
    )
        THROW 51406, N'Bàn tạm ngưng không thể nhận phân công mới.', 1;
END;
GO
