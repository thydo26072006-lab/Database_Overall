import { Router } from 'express';
import { date, id, invalid, vnNow } from '../utils/level2-http.js';

function range(query) {
  const { tuNgay, denNgay } = query;
  if (!date(tuNgay) || !date(denNgay) || tuNgay > denNgay) return null;
  const days = (Date.parse(denNgay) - Date.parse(tuNgay)) / 86400000;
  return days < 366 ? { tuNgay, denNgay } : null;
}

const limits = `
  DECLARE @start datetime2(0)=CONVERT(date,@tuNgay,23), @end datetime2(0)=NULL;
  IF @denNgay<>'9999-12-31' SET @end=DATEADD(day,1,CONVERT(datetime2(0),@denNgay,23));
`;
const rangeMessage = 'Chọn khoảng ngày hợp lệ, tối đa 366 ngày mỗi lần.';
const sellingPrices = `SELECT m.MaMon,m.TenMon,m.MaDanhMuc,s.GiaBan FROM dbo.MON m
  JOIN dbo.SIZE_MON s ON s.MaMon=m.MaMon WHERE m.TrangThaiKinhDoanh='DangBan' AND s.TrangThaiSize='DangBan'`;

export function createExtendedReportsRouter(query) {
  const router = Router();
  router.get('/cuoi-ngay', async (req, res) => {
    const params = range(req.query);
    if (!params) return invalid(res, rangeMessage);
    const [daily, transactions] = await Promise.all([
      query(`DECLARE @rows TABLE(NgayThanhToan date,SoGiaoDich bigint,SoGiaoDichThuTien bigint,
          SoGiaoDichKhongThuTien bigint,TongTienThucThu decimal(38,2));
        INSERT @rows EXEC dbo.usp_N4_TongHopThucThuTheoNgay @TuNgay=@tuNgay,@DenNgay=@denNgay;
        SELECT CONVERT(varchar(10),NgayThanhToan,23) NgayThanhToan,SoGiaoDich,SoGiaoDichThuTien,
          SoGiaoDichKhongThuTien,CONVERT(varchar(42),TongTienThucThu) TongTienThucThu FROM @rows ORDER BY NgayThanhToan;`, params),
      query(limits + `SELECT MaThanhToan,MaDonHang,CONVERT(varchar(19),ThoiGianThanhToan,126) ThoiGianThanhToan,
        PhuongThuc,CONVERT(varchar(24),SoTienThanhToan) SoTienThanhToan,MaNVThuNgan FROM dbo.THANH_TOAN
        WHERE ThoiGianThanhToan>=@start AND (@end IS NULL OR ThoiGianThanhToan<@end)
        ORDER BY ThoiGianThanhToan,MaThanhToan;`, params),
    ]);
    const group = key => Object.values(transactions.reduce((rows,row) => {
      const code = row[key];
      const current = rows[code] ??= { code, count: 0, total: 0n };
      current.count += 1;
      current.total += BigInt(row.SoTienThanhToan.split('.')[0]);
      return rows;
    }, Object.create(null))).map(row=>({...row,total:row.total.toString()}));
    res.json({ data: { daily, transactions, byMethod: group('PhuongThuc'), byCashier: group('MaNVThuNgan') } });
  });
  router.get('/bien-dong-kho', async (req, res) => {
    const params = range(req.query);
    const maHangHoa = req.query.maHangHoa ?? null;
    if (!params) return invalid(res, rangeMessage);
    if (maHangHoa !== null && !id(maHangHoa)) return invalid(res);
    const data = await query(limits + `SELECT h.MaHangHoa,h.TenHangHoa,h.DonViTinh,COUNT_BIG(*) SoPhieuDaGhiSo,
      CONVERT(varchar(46),SUM(CASE WHEN c.BienDongSoLuong>0 THEN c.BienDongSoLuong ELSE 0 END)) TongTangTrongKy,
      CONVERT(varchar(46),SUM(CASE WHEN c.BienDongSoLuong<0 THEN -c.BienDongSoLuong ELSE 0 END)) TongGiamTrongKy,
      CONVERT(varchar(46),SUM(c.BienDongSoLuong)) BienDongRongTrongKy
      FROM dbo.HANG_HOA h JOIN dbo.CHI_TIET_PHIEU_KHO c ON c.MaHangHoa=h.MaHangHoa
      JOIN dbo.PHIEU_KHO p ON p.MaPhieuKho=c.MaPhieuKho
      WHERE p.TrangThaiPhieu='DaGhiSo' AND p.ThoiDiemGhiSo>=@start AND (@end IS NULL OR p.ThoiDiemGhiSo<@end)
        AND (@maHangHoa IS NULL OR h.MaHangHoa=@maHangHoa)
      GROUP BY h.MaHangHoa,h.TenHangHoa,h.DonViTinh ORDER BY h.MaHangHoa;`, { ...params, maHangHoa });
    res.json({ data });
  });
  router.get('/thuc-don', async (_req, res) => {
    const [categories, aboveAverage] = await Promise.all([
      query(`WITH selling AS (${sellingPrices})
        SELECT d.MaDanhMuc,d.TenDanhMuc,COUNT(DISTINCT s.MaMon) SoMonDangBan,COUNT_BIG(*) SoLuaChonSize,
          MIN(s.GiaBan) GiaThapNhat,MAX(s.GiaBan) GiaCaoNhat,CAST(AVG(s.GiaBan) AS decimal(18,2)) GiaTrungBinhMoiSize
        FROM selling s JOIN dbo.DANH_MUC_MON d ON d.MaDanhMuc=s.MaDanhMuc
        GROUP BY d.MaDanhMuc,d.TenDanhMuc ORDER BY SoLuaChonSize DESC,d.MaDanhMuc;`),
      query(`WITH selling AS (${sellingPrices}), prices AS (
        SELECT MaMon,TenMon,COUNT_BIG(*) SoSizeDangBan,AVG(GiaBan) AveragePrice FROM selling GROUP BY MaMon,TenMon)
        SELECT MaMon,TenMon,SoSizeDangBan,CAST(AveragePrice AS decimal(18,2)) GiaTrungBinhMon
        FROM prices WHERE AveragePrice>(SELECT AVG(AveragePrice) FROM prices)
        ORDER BY GiaTrungBinhMon DESC,MaMon;`),
    ]);
    res.json({ data: { categories, aboveAverage } });
  });
  router.get('/tong-quan', async (_req, res) => {
    const [data] = await query(`DECLARE @now datetime2(0)=${vnNow}, @day date=CONVERT(date,${vnNow});
      SELECT (SELECT COUNT(*) FROM dbo.v_N1_TrangThaiBan WHERE TrangThaiBan='DangPhucVu') BanDangPhucVu,
        (SELECT COUNT(*) FROM dbo.HANG_HOA h WHERE h.TrangThaiSuDung='DangSuDung'
          AND h.TonToiThieu IS NOT NULL AND dbo.fn_N5_TonKhoDenThoiDiem(h.MaHangHoa,@now)<h.TonToiThieu) HangSapHet,
        (SELECT COUNT(*) FROM dbo.KHUYEN_MAI WHERE KichHoat=1 AND BatDau<=@now AND @now<KetThuc) KhuyenMaiDangChay,
        (SELECT COUNT(*) FROM dbo.DANH_GIA WHERE ThoiDiemPhanHoi IS NULL) DanhGiaChoPhanHoi,
        (SELECT CONVERT(varchar(42),COALESCE(SUM(SoTienThanhToan),0)) FROM dbo.THANH_TOAN
          WHERE ThoiGianThanhToan>=@day AND ThoiGianThanhToan<DATEADD(day,1,@day)) ThucThuHomNay;`);
    res.json({ data });
  });
  router.get('/khach-hang', async (req, res) => {
    const { thang } = req.query;
    if (thang !== undefined && (typeof thang !== 'string' || !/^(?:[1-9]|1[0-2])$/.test(thang))) return invalid(res);
    const data = await query(`SELECT k.MaKH,k.HoTen,k.DiemHienCo,CONVERT(varchar(10),k.NgaySinh,23) NgaySinh,
      a.SoDon,CONVERT(varchar(42),COALESCE(a.ChiTieu,0)) ChiTieu
      FROM dbo.KHACH_HANG k OUTER APPLY (
        SELECT COUNT(*) SoDon,SUM(t.SoTienThanhToan) ChiTieu
        FROM dbo.DON_HANG d JOIN dbo.THANH_TOAN t ON t.MaDonHang=d.MaDonHang WHERE d.MaKH=k.MaKH
      ) a WHERE @thang IS NULL OR MONTH(k.NgaySinh)=@thang
      ORDER BY COALESCE(a.ChiTieu,0) DESC,a.SoDon DESC,k.MaKH;`, { thang: thang ? Number(thang) : null });
    res.json({ data });
  });
  return router;
}
