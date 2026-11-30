import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { atomic, error, id, integer, invalid, vnNow } from '../utils/level2-http.js';

const channels = ['TaiQuay', 'QR', 'TrucTiep'];
const note = value => value === null || typeof value === 'string' && value.length <= 2000;
const eligible = `
  SELECT DISTINCT p.MaNV, n.HoTen
  FROM dbo.DON_HANG d
  JOIN dbo.THANH_TOAN t ON t.MaDonHang=d.MaDonHang
  JOIN dbo.PHAN_CONG p ON p.MaBan=d.MaBan
  JOIN dbo.CA_LAM c ON c.MaCa=p.MaCa
  JOIN dbo.NHAN_VIEN n ON n.MaNV=p.MaNV
  WHERE d.MaDonHang=@maDH AND d.TrangThaiDonHang='DaThanhToan'
    AND c.NgayLam BETWEEN CONVERT(date,d.ThoiDiemTao) AND CONVERT(date,t.ThoiGianThanhToan)
    AND (c.NgayLam<CONVERT(date,t.ThoiGianThanhToan) OR c.GioBatDau<=CONVERT(time(0),t.ThoiGianThanhToan))
    AND (c.NgayLam>CONVERT(date,d.ThoiDiemTao) OR c.GioKetThuc>CONVERT(time(0),d.ThoiDiemTao))
`;

function stars(value) {
  return value === undefined ? null : typeof value === 'string' && /^[1-5]$/.test(value) ? Number(value) : NaN;
}

export function createReviewsRouter(query) {
  const router = Router();
  router.get('/don-hang', async (req, res) => {
    const sao = stars(req.query.sao);
    const phanHoi = req.query.phanHoi ?? null;
    if (Number.isNaN(sao) || phanHoi !== null && !['pending', 'answered'].includes(phanHoi)) return invalid(res);
    const data = await query(`
      SELECT g.MaDanhGia,g.MaDonHang,g.DiemDanhGia,g.NoiDung,g.PhanHoiQuanLy,g.MaNVQuanLyPhanHoi,
        CONVERT(varchar(19),g.ThoiDiemDanhGia,126) ThoiDiemDanhGia,
        CONVERT(varchar(19),g.ThoiDiemPhanHoi,126) ThoiDiemPhanHoi,b.TenBan,n.HoTen NguoiPhanHoi
      FROM dbo.DANH_GIA g JOIN dbo.DON_HANG d ON d.MaDonHang=g.MaDonHang JOIN dbo.BAN b ON b.MaBan=d.MaBan
      LEFT JOIN dbo.NHAN_VIEN n ON n.MaNV=g.MaNVQuanLyPhanHoi
      WHERE (@sao IS NULL OR g.DiemDanhGia=@sao)
        AND (@phanHoi IS NULL OR @phanHoi='pending' AND g.ThoiDiemPhanHoi IS NULL
          OR @phanHoi='answered' AND g.ThoiDiemPhanHoi IS NOT NULL)
      ORDER BY g.ThoiDiemDanhGia DESC,g.MaDanhGia;`, { sao, phanHoi });
    res.json({ data });
  });

  router.post('/don-hang', async (req, res) => {
    const { maDH, diem, noiDung = null } = req.body ?? {};
    if (!id(maDH) || !integer(diem, 1, 5) || !note(noiDung)) return invalid(res);
    const maDG = 'DG_' + randomUUID().replaceAll('-', '').slice(0, 26);
    await query(atomic(`
      IF NOT EXISTS (SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiDonHang='DaThanhToan')
        THROW 51451,N'Chỉ đánh giá đơn đã thanh toán.',1;
      IF EXISTS (SELECT 1 FROM dbo.DANH_GIA WITH(UPDLOCK,HOLDLOCK) WHERE MaDonHang=@maDH)
        THROW 51451,N'Đơn này đã có đánh giá.',1;
      INSERT dbo.DANH_GIA(MaDanhGia,MaDonHang,DiemDanhGia,NoiDung,ThoiDiemDanhGia)
        VALUES (@maDG,@maDH,@diem,@noiDung,${vnNow});
    `), { maDG, maDH, diem, noiDung: noiDung?.trim() || null });
    res.status(201).json({ data: { MaDanhGia: maDG } });
  });

  router.patch('/don-hang/:maDG/phan-hoi', async (req, res) => {
    const { maDG } = req.params;
    const { maQuanLy, phanHoi } = req.body ?? {};
    if (!id(maDG) || !id(maQuanLy) || !note(phanHoi) || !phanHoi?.trim()) return invalid(res);
    const [row] = await query(atomic(`
      IF NOT EXISTS (SELECT 1 FROM dbo.QUAN_LY q JOIN dbo.NHAN_VIEN n ON n.MaNV=q.MaNV
        WHERE q.MaNV=@maQuanLy AND n.TrangThaiLamViec='DangLam')
        THROW 51454,N'Chọn quản lý đang làm để phản hồi.',1;
      UPDATE dbo.DANH_GIA SET PhanHoiQuanLy=@phanHoi,MaNVQuanLyPhanHoi=@maQuanLy,ThoiDiemPhanHoi=${vnNow}
        WHERE MaDanhGia=@maDG AND ThoiDiemPhanHoi IS NULL;
      IF @@ROWCOUNT=1 SELECT 1 AS affected;
      ELSE IF EXISTS (SELECT 1 FROM dbo.DANH_GIA WHERE MaDanhGia=@maDG)
        THROW 51451,N'Đánh giá này đã được phản hồi.',1;
      ELSE SELECT 0 AS affected;
    `), { maDG, maQuanLy, phanHoi: phanHoi.trim() });
    if (!row.affected) return error(res, 404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá.');
    res.json({ data: { MaDanhGia: maDG } });
  });

  router.get('/don-hang/:maDH/nhan-vien-du-dieu-kien', async (req, res) => {
    const { maDH } = req.params;
    if (!id(maDH)) return invalid(res);
    const data = await query(eligible + ' ORDER BY n.HoTen,p.MaNV;', { maDH });
    res.json({ data });
  });

  router.get('/nhan-vien', async (req, res) => {
    const sao = stars(req.query.sao);
    const { maNV = null, kenh = null } = req.query;
    if (Number.isNaN(sao) || maNV !== null && !id(maNV) || kenh !== null && !channels.includes(kenh)) return invalid(res);
    const params = { sao, maNV, kenh };
    const from = `FROM dbo.DANH_GIA_NHAN_VIEN g JOIN dbo.NHAN_VIEN n ON n.MaNV=g.MaNV
      WHERE (@sao IS NULL OR g.SoSao=@sao) AND (@maNV IS NULL OR g.MaNV=@maNV)
        AND (@kenh IS NULL OR g.KenhDanhGia=@kenh)`;
    const [reviews, ranking] = await Promise.all([
      query(`SELECT g.MaDonHang,g.MaNV,n.HoTen,g.SoSao,g.NhanXet,g.KenhDanhGia,
        CONVERT(varchar(19),g.ThoiDiemDanhGia,126) ThoiDiemDanhGia ${from}
        ORDER BY g.ThoiDiemDanhGia DESC,g.MaDonHang,g.MaNV;`, params),
      query(`SELECT g.MaNV,n.HoTen,COUNT(*) SoLuot,CAST(AVG(CONVERT(decimal(9,3),g.SoSao)) AS decimal(5,2)) SaoTrungBinh
        ${from} GROUP BY g.MaNV,n.HoTen ORDER BY SaoTrungBinh DESC,SoLuot DESC,g.MaNV;`, params),
    ]);
    res.json({ data: { reviews, ranking } });
  });

  router.post('/nhan-vien', async (req, res) => {
    const { maDH, maNV, sao, kenh, nhanXet = null } = req.body ?? {};
    if (!id(maDH) || !id(maNV) || !integer(sao, 1, 5) || !channels.includes(kenh) || !note(nhanXet)) return invalid(res);
    await query(atomic(`
      IF NOT EXISTS (SELECT 1 FROM (${eligible}) eligible WHERE eligible.MaNV=@maNV)
        THROW 51451,N'Chỉ đánh giá nhân viên được phân công đúng bàn và ca trong thời gian phục vụ đơn đã thanh toán.',1;
      IF EXISTS (SELECT 1 FROM dbo.DANH_GIA_NHAN_VIEN WITH(UPDLOCK,HOLDLOCK) WHERE MaDonHang=@maDH AND MaNV=@maNV)
        THROW 51451,N'Đơn này đã có đánh giá cho nhân viên đã chọn.',1;
      INSERT dbo.DANH_GIA_NHAN_VIEN(MaDonHang,MaNV,SoSao,KenhDanhGia,NhanXet,ThoiDiemDanhGia)
        VALUES (@maDH,@maNV,@sao,@kenh,@nhanXet,${vnNow});
    `), { maDH, maNV, sao, kenh, nhanXet: nhanXet?.trim() || null });
    res.status(201).json({ data: { MaDonHang: maDH, MaNV: maNV } });
  });

  return router;
}
