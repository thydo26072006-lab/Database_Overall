-- Chạy trên CSDL demo đã nạp SQL tổng hợp; không chạy lại script tạo CSDL.
SELECT DB_NAME() AS CSDL, name, is_disabled FROM sys.triggers
WHERE name IN ('trg_N1_CongThuc_PhienBan','trg_N1_ChiTietCongThuc_NguyenLieu');
SELECT c.MaCongThuc,c.TrangThai,d.MaHangHoa,d.DinhLuongCoSo,h.DonViTinh,d.LoaiDinhLuong
FROM dbo.CONG_THUC c JOIN dbo.CHI_TIET_CONG_THUC d ON d.MaCongThuc=c.MaCongThuc
JOIN dbo.HANG_HOA h ON h.MaHangHoa=d.MaHangHoa WHERE c.MaCongThuc='CT_TRA_SUA_M';
GO
-- Mỗi ca dùng món, size và hàng hóa gốc; phiên bản thử được rollback.
EXEC dbo.usp_FIX_Test N'Không dùng công cụ', N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CT_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
INSERT dbo.CHI_TIET_CONG_THUC(MaCongThuc,MaHangHoa,DinhLuongCoSo)
VALUES(''N5_CT_TEST'',''HH_CONGCU'',1);',51414;
GO
EXEC dbo.usp_FIX_Test N'Chồng hiệu lực', N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CT_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
INSERT dbo.CHI_TIET_CONG_THUC(MaCongThuc,MaHangHoa,DinhLuongCoSo)
VALUES(''N5_CT_TEST'',''HH_TRA'',10);
UPDATE dbo.CONG_THUC SET TrangThai=''KichHoat'' WHERE MaCongThuc=''N5_CT_TEST'';',51411;
GO
EXEC dbo.usp_FIX_Test N'Công thức rỗng', N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CT_TEST'',''TRA_SUA'',''M'',''20261001'',''20261002'',''Nhap'');
UPDATE dbo.CONG_THUC SET TrangThai=''KichHoat'' WHERE MaCongThuc=''N5_CT_TEST'';',51412;
GO
EXEC dbo.usp_FIX_Test N'Thêm sửa xóa hợp lệ', N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CT_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
INSERT dbo.CHI_TIET_CONG_THUC(MaCongThuc,MaHangHoa,DinhLuongCoSo)
VALUES(''N5_CT_TEST'',''HH_TRA'',10);
UPDATE dbo.CHI_TIET_CONG_THUC SET DinhLuongCoSo=12 WHERE MaCongThuc=''N5_CT_TEST'' AND MaHangHoa=''HH_TRA'';
SELECT * FROM dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=''N5_CT_TEST'';
DELETE dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=''N5_CT_TEST'';',0;
GO