/* Người 5 — Hàm 1: tính tổng tiền hàng của đơn (BR15, BR19).
   Gồm Mua, TangKM, Topping theo giá lưu lúc bán; chưa trừ ưu đãi/điểm.
   Đơn rỗng trả 0; mã sai hoặc tổng vượt DECIMAL(18,2) trả NULL.
   IF và WHILE; chỉ sửa biến bảng cục bộ. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
CREATE OR ALTER FUNCTION dbo.fn_N5_TinhTongTienHang
(@MaDonHang VARCHAR(30))
RETURNS DECIMAL(18,2)
AS
BEGIN
    IF NULLIF(LTRIM(RTRIM(@MaDonHang)), '') IS NULL RETURN NULL;
    IF NOT EXISTS (SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@MaDonHang)
        RETURN NULL;

    DECLARE @Dong TABLE(STT INT PRIMARY KEY, ThanhTien DECIMAL(30,2));
    INSERT @Dong
    SELECT STT,SoLuong*DonGiaTaiThoiDiemBan
    FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@MaDonHang;

    DECLARE @STT INT,@Tien DECIMAL(30,2),@Tong DECIMAL(37,2)=0;
    WHILE EXISTS(SELECT 1 FROM @Dong)
    BEGIN
        SELECT TOP (1) @STT=STT,@Tien=ThanhTien FROM @Dong ORDER BY STT;
        SET @Tong=@Tong+@Tien;
        IF @Tong>9999999999999999.99 RETURN NULL;
        DELETE FROM @Dong WHERE STT=@STT;
    END;
    RETURN CONVERT(DECIMAL(18,2),@Tong);
END;
GO
