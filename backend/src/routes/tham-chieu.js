import { Router } from 'express';

export function createReferenceRouter(query) {
  const router = Router();
  router.get('/nhan-vien-vai-tro', async (_req, res) => {
    const data = await query(`
      SELECT n.MaNV AS maNV, n.HoTen AS hoTen,
        CONVERT(bit, CASE WHEN pv.MaNV IS NULL THEN 0 ELSE 1 END) AS phucVu,
        CONVERT(bit, CASE WHEN tn.MaNV IS NULL THEN 0 ELSE 1 END) AS thuNgan,
        CONVERT(bit, CASE WHEN ql.MaNV IS NULL THEN 0 ELSE 1 END) AS quanLy,
        n.DuocLapPhieuKho AS duocLapPhieuKho, ISNULL(ql.DuocDuyetKho, 0) AS duocDuyetKho
      FROM dbo.NHAN_VIEN n
      LEFT JOIN dbo.PHUC_VU pv ON pv.MaNV = n.MaNV
      LEFT JOIN dbo.THU_NGAN tn ON tn.MaNV = n.MaNV
      LEFT JOIN dbo.QUAN_LY ql ON ql.MaNV = n.MaNV
      WHERE n.TrangThaiLamViec = 'DangLam'
      ORDER BY n.HoTen, n.MaNV
    `);
    res.json({ data });
  });
  return router;
}
