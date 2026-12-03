/* Người 3 nhận demo Hàm 1; Người 5 bàn giao kỳ vọng.
   Dùng dữ liệu chung, không thay đổi dữ liệu sau demo. */
IF @@TRANCOUNT<>0 THROW 51990,N'Demo cần giao dịch riêng.',1;
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT dbo.DON_HANG(MaDonHang,ThoiDiemTao,MaBan,MaNVTao,STTDongKeTiep)
    VALUES('N5_DON','20261113 09:00','B01','NV01',4);
    DECLARE @KQ TABLE(Ca NVARCHAR(100),KyVong DECIMAL(18,2),ThucTe DECIMAL(18,2));
    INSERT @KQ VALUES(N'Đơn rỗng',0,dbo.fn_N5_TinhTongTienHang('N5_DON'));
    INSERT dbo.CHI_TIET_DON_HANG(MaDonHang,STT,SoLuong,DonGiaTaiThoiDiemBan,TenMonTaiThoiDiemBan,MaCongThucApDung,MaSizeChon,LoaiDong,MaMon,STTDongMonChinh)
    VALUES('N5_DON',1,2,30000,N'Trà sữa','CT_TRA_SUA_M','M','Mua','TRA_SUA',NULL),
          ('N5_DON',3,2,5000,N'Trân châu','CT_TP_TRANCHAU_TC','TC','Topping','TP_TRANCHAU',1);
    INSERT @KQ VALUES
      (N'Món mua và topping, STT không liên tục',70000,dbo.fn_N5_TinhTongTienHang('N5_DON')),
      (N'Mã không tồn tại',NULL,dbo.fn_N5_TinhTongTienHang('KHONG_CO')),
      (N'Mã NULL',NULL,dbo.fn_N5_TinhTongTienHang(NULL)),
      (N'Mã rỗng',NULL,dbo.fn_N5_TinhTongTienHang('  '));
    SELECT *,CASE WHEN KyVong=ThucTe OR (KyVong IS NULL AND ThucTe IS NULL) THEN 'PASS' ELSE 'FAIL' END AS KetQua FROM @KQ;
    IF EXISTS(SELECT KyVong FROM @KQ EXCEPT SELECT ThucTe FROM @KQ)
       OR EXISTS(SELECT 1 FROM @KQ WHERE KyVong<>ThucTe OR (KyVong IS NULL AND ThucTe IS NOT NULL) OR (KyVong IS NOT NULL AND ThucTe IS NULL))
       THROW 51993,N'Demo Hàm 1 không khớp kỳ vọng.',1;
    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
