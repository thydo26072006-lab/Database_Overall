-- BTL2 Người 3. Demo hàm 1 từ Người 5.
SET NOCOUNT ON;
IF OBJECT_ID(N'dbo.fn_N5_TinhTongTienHang', N'FN') IS NULL
    THROW 51991, N'CSDL hiện tại chưa có Hàm 1 tính tổng tiền hàng.', 1;

IF @@TRANCOUNT<>0 THROW 51990,N'Demo cần giao dịch riêng.',1;
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT dbo.DON_HANG(MaDonHang,ThoiDiemTao,MaBan,MaNVTao,STTDongKeTiep)
    VALUES('N5_DON','20261113 09:00','B01','NV01',4);
    DECLARE @KQ TABLE
    (
        STT INT IDENTITY PRIMARY KEY,
        Ca NVARCHAR(100),
        DauVao NVARCHAR(40),
        KyVong DECIMAL(18,2),
        ThucTe DECIMAL(18,2)
    );
    SELECT DB_NAME() AS CSDL, MaDonHang, ThoiDiemTao, MaBan, MaNVTao
    FROM dbo.DON_HANG WHERE MaDonHang = 'N5_DON';
    SELECT COUNT(*) AS SoDongTruocKhiThemMon
    FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang = 'N5_DON';
    INSERT @KQ VALUES(N'Đơn rỗng',N'N5_DON',0,dbo.fn_N5_TinhTongTienHang('N5_DON'));
    INSERT dbo.CHI_TIET_DON_HANG(MaDonHang,STT,SoLuong,DonGiaTaiThoiDiemBan,TenMonTaiThoiDiemBan,MaCongThucApDung,MaSizeChon,LoaiDong,MaMon,STTDongMonChinh)
    VALUES('N5_DON',1,2,30000,N'Trà sữa','CT_TRA_SUA_M','M','Mua','TRA_SUA',NULL),
          ('N5_DON',3,2,5000,N'Trân châu','CT_TP_TRANCHAU_TC','TC','Topping','TP_TRANCHAU',1);
    SELECT MaDonHang, STT, LoaiDong, TenMonTaiThoiDiemBan, MaSizeChon,
           STTDongMonChinh, SoLuong, DonGiaTaiThoiDiemBan,
           SoLuong * DonGiaTaiThoiDiemBan AS ThanhTien
    FROM dbo.CHI_TIET_DON_HANG
    WHERE MaDonHang = 'N5_DON'
    ORDER BY STT;

    INSERT @KQ VALUES
      (N'Món mua và topping, STT không liên tục',N'N5_DON',70000,dbo.fn_N5_TinhTongTienHang('N5_DON')),
      (N'Mã không tồn tại',N'KHONG_CO',NULL,dbo.fn_N5_TinhTongTienHang('KHONG_CO')),
      (N'Mã NULL',N'NULL',NULL,dbo.fn_N5_TinhTongTienHang(NULL)),
      (N'Mã chỉ có khoảng trắng',N'<2 dấu cách>',NULL,dbo.fn_N5_TinhTongTienHang('  '));
    SELECT STT, Ca, DauVao, KyVong, ThucTe,
           CASE WHEN KyVong = ThucTe OR (KyVong IS NULL AND ThucTe IS NULL)
                THEN 'PASS' ELSE 'FAIL' END AS KetQua
    FROM @KQ ORDER BY STT;

    IF EXISTS (SELECT STT, KyVong FROM @KQ EXCEPT SELECT STT, ThucTe FROM @KQ)
       THROW 51993,N'Demo Hàm 1 không khớp kỳ vọng.',1;
    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
