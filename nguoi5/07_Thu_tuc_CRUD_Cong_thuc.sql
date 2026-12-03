/* Người 5 — mục 2.1 bổ sung: CRUD chi tiết công thức.
   Cả ba thủ tục ghi đúng một bảng CHI_TIET_CONG_THUC.
   Trigger hiện có kiểm tra nghiệp vụ; không tắt trigger hoặc FK.
   Kết quả thành công: recordset affected=1; lỗi SQL chuyển về ứng dụng. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
CREATE OR ALTER PROCEDURE dbo.usp_N5_ThemChiTietCongThuc
    @MaCongThuc NVARCHAR(MAX), @MaHangHoa NVARCHAR(MAX),
    @DinhLuong DECIMAL(18,6), @LoaiDinhLuong NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @MaCongThuc IS NULL OR LEN(TRIM(@MaCongThuc)) NOT BETWEEN 1 AND 30
           OR @MaHangHoa IS NULL OR LEN(TRIM(@MaHangHoa)) NOT BETWEEN 1 AND 30
           OR @DinhLuong IS NULL OR @DinhLuong<=0
           OR @LoaiDinhLuong IS NULL OR @LoaiDinhLuong NOT IN ('CoDinh','CoTheThayDoi')
            THROW 51520,N'Mã, định lượng hoặc loại định lượng không hợp lệ.',1;
        INSERT dbo.CHI_TIET_CONG_THUC(MaCongThuc,MaHangHoa,DinhLuongCoSo,LoaiDinhLuong)
        VALUES(@MaCongThuc,@MaHangHoa,@DinhLuong,@LoaiDinhLuong);
        SELECT 1 AS affected;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_N5_CapNhatChiTietCongThuc
    @MaCongThuc NVARCHAR(MAX), @MaHangHoa NVARCHAR(MAX),
    @DinhLuong DECIMAL(18,6), @LoaiDinhLuong NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @MaCongThuc IS NULL OR LEN(TRIM(@MaCongThuc)) NOT BETWEEN 1 AND 30
           OR @MaHangHoa IS NULL OR LEN(TRIM(@MaHangHoa)) NOT BETWEEN 1 AND 30
           OR @DinhLuong IS NULL OR @DinhLuong<=0
           OR @LoaiDinhLuong IS NULL OR @LoaiDinhLuong NOT IN ('CoDinh','CoTheThayDoi')
            THROW 51520,N'Mã, định lượng hoặc loại định lượng không hợp lệ.',1;
        UPDATE dbo.CHI_TIET_CONG_THUC
        SET DinhLuongCoSo=@DinhLuong, LoaiDinhLuong=@LoaiDinhLuong
        WHERE MaCongThuc=@MaCongThuc AND MaHangHoa=@MaHangHoa;
        IF @@ROWCOUNT=0 THROW 51521,N'Không tìm thấy chi tiết công thức.',1;
        SELECT 1 AS affected;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
CREATE OR ALTER PROCEDURE dbo.usp_N5_XoaChiTietCongThuc
    @MaCongThuc NVARCHAR(MAX), @MaHangHoa NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @MaCongThuc IS NULL OR LEN(TRIM(@MaCongThuc)) NOT BETWEEN 1 AND 30
           OR @MaHangHoa IS NULL OR LEN(TRIM(@MaHangHoa)) NOT BETWEEN 1 AND 30
            THROW 51520,N'Mã công thức hoặc hàng hóa không hợp lệ.',1;
        DELETE dbo.CHI_TIET_CONG_THUC
        WHERE MaCongThuc=@MaCongThuc AND MaHangHoa=@MaHangHoa;
        IF @@ROWCOUNT=0 THROW 51521,N'Không tìm thấy chi tiết công thức.',1;
        SELECT 1 AS affected;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
