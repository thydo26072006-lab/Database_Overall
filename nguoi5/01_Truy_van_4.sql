/* Người 5 — Truy vấn 4: thống kê tiêu hao nguyên liệu khi bán hàng.
   BR21, BR63, BR87: dùng lượng đã chốt, không tính lại công thức.
   Chỉ đơn đã thanh toán; gồm món mua, món tặng, topping. */
DECLARE @TuNgay DATE='20261101', @DenNgay DATE='20261130';
IF @TuNgay IS NULL OR @DenNgay IS NULL OR @TuNgay>@DenNgay
    THROW 51501,N'Khoảng ngày không hợp lệ.',1;
DECLARE @DenLoaiTru DATETIME2(0)=NULL;
IF @DenNgay<CONVERT(DATE,'99991231')
    SET @DenLoaiTru=DATEADD(DAY,1,CONVERT(DATETIME2(0),@DenNgay));

SELECT h.MaHangHoa,h.TenHangHoa,th.DonViTinhApDung AS DonViTinh,
       COUNT(DISTINCT th.MaDonHang) AS SoDonHang,
       SUM(CASE WHEN ct.LoaiDong='Mua' THEN th.SoLuongTieuHao ELSE 0 END) AS TieuHaoMonMua,
       SUM(CASE WHEN ct.LoaiDong='TangKM' THEN th.SoLuongTieuHao ELSE 0 END) AS TieuHaoMonTang,
       SUM(CASE WHEN ct.LoaiDong='Topping' THEN th.SoLuongTieuHao ELSE 0 END) AS TieuHaoTopping,
       SUM(th.SoLuongTieuHao) AS TongTieuHao
FROM dbo.TIEU_HAO_DON_HANG th
JOIN dbo.HANG_HOA h ON h.MaHangHoa=th.MaHangHoa
JOIN dbo.CHI_TIET_DON_HANG ct ON ct.MaDonHang=th.MaDonHang AND ct.STT=th.STTDong
JOIN dbo.DON_HANG dh ON dh.MaDonHang=th.MaDonHang
JOIN dbo.THANH_TOAN tt ON tt.MaDonHang=th.MaDonHang
WHERE h.LoaiHang='NguyenLieu' AND dh.TrangThaiDonHang='DaThanhToan'
  AND th.SoLuongTieuHao>0
  AND tt.ThoiGianThanhToan>=@TuNgay
  AND (@DenLoaiTru IS NULL OR tt.ThoiGianThanhToan<@DenLoaiTru)
GROUP BY h.MaHangHoa,h.TenHangHoa,th.DonViTinhApDung
ORDER BY th.DonViTinhApDung,TongTieuHao DESC,h.MaHangHoa;
GO
