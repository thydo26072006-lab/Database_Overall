/* Demo 2.1 bổ sung — chạy trên CSDL thử, mỗi ca tự rollback. */
EXEC dbo.usp_FIX_Test N'N5 CRUD hợp lệ',N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CRUD_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
EXEC dbo.usp_N5_ThemChiTietCongThuc ''N5_CRUD_TEST'',''HH_TRA'',10,''CoDinh'';
IF NOT EXISTS(SELECT 1 FROM dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=''N5_CRUD_TEST'' AND MaHangHoa=''HH_TRA'' AND DinhLuongCoSo=10) THROW 51992,N''INSERT sai'',1;
EXEC dbo.usp_N5_CapNhatChiTietCongThuc ''N5_CRUD_TEST'',''HH_TRA'',12,''CoTheThayDoi'';
IF NOT EXISTS(SELECT 1 FROM dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=''N5_CRUD_TEST'' AND MaHangHoa=''HH_TRA'' AND DinhLuongCoSo=12 AND LoaiDinhLuong=''CoTheThayDoi'') THROW 51992,N''UPDATE sai'',1;
EXEC dbo.usp_N5_XoaChiTietCongThuc ''N5_CRUD_TEST'',''HH_TRA'';
IF EXISTS(SELECT 1 FROM dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=''N5_CRUD_TEST'') THROW 51992,N''DELETE sai'',1;',0;
GO
EXEC dbo.usp_FIX_Test N'N5 định lượng không hợp lệ',N'EXEC dbo.usp_N5_ThemChiTietCongThuc ''CT_TRA_SUA_M'',''HH_TRA'',0,''CoDinh'';',51520;
GO
EXEC dbo.usp_FIX_Test N'N5 thời gian hiệu lực không hợp lệ',N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CRUD_TEST'',''TRA_SUA'',''M'',''20261201'',''20261110'',''Nhap'');',547;
GO
EXEC dbo.usp_FIX_Test N'N5 xóa dòng không có',N'EXEC dbo.usp_N5_XoaChiTietCongThuc ''CT_TRA_SUA_M'',''KHONG_CO'';',51521;
GO
EXEC dbo.usp_FIX_Test N'N5 trigger chặn công cụ',N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CRUD_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
EXEC dbo.usp_N5_ThemChiTietCongThuc ''N5_CRUD_TEST'',''HH_CONGCU'',1,''CoDinh'';',51414;
GO
EXEC dbo.usp_FIX_Test N'N5 trùng khóa chi tiết',N'
INSERT dbo.CONG_THUC(MaCongThuc,MaMon,MaSize,TuLuc,DenLuc,TrangThai)
VALUES(''N5_CRUD_TEST'',''TRA_SUA'',''M'',''20261110'',''20261201'',''Nhap'');
EXEC dbo.usp_N5_ThemChiTietCongThuc ''N5_CRUD_TEST'',''HH_TRA'',10,''CoDinh'';
EXEC dbo.usp_N5_ThemChiTietCongThuc ''N5_CRUD_TEST'',''HH_TRA'',10,''CoDinh'';',2627;
GO
