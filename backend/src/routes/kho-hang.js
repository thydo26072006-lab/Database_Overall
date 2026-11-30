import { Router } from 'express';

const goodsTypes = ['NguyenLieu', 'HangBanSan', 'CongCu'];
const goodsStates = ['DangSuDung', 'NgungSuDung'];
const manualTypes = ['NhapHang', 'KiemKe', 'XuatHuy', 'XuatDungNoiBo'];
const voucherStates = ['Nhap', 'DaGhiSo', 'DaHuy'];
const code = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 30;
const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
const decimal = (value, pattern = /^\d{1,12}(\.\d{1,6})?$/) => typeof value === 'string' && pattern.test(value);
const now = "CONVERT(datetime2(0),SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'SE Asia Standard Time')";
const reply = (res, status, code, message) => res.status(status).json({ error: { code, message } });
const invalid = res => reply(res, 400, 'INVALID_INVENTORY', 'Kiểm tra mã, loại hàng và số lượng hoặc số tiền.');
function validTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value) || value.startsWith('0000')) return false;
  const timestamp = value.length === 16 ? value + ':00' : value;
  const date = new Date(timestamp + 'Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 19) === timestamp;
}
const headerFields = `p.MaPhieuKho, p.LoaiPhieu, p.TrangThaiPhieu,
  CONVERT(varchar(19),p.ThoiDiemLap,126) AS ThoiDiemLap, CONVERT(varchar(19),p.ThoiDiemGhiSo,126) AS ThoiDiemGhiSo,
  p.NguoiLap, p.NguoiDuyet, p.MaPhieuGoc, p.LyDo, p.DoiTacGiaoNhan`;

export function createInventoryRouter(query) {
  const router = Router();
  router.get('/hang-hoa', async (req, res) => {
    const { denThoiDiem = null } = req.query;
    if (denThoiDiem !== null && !validTime(denThoiDiem)) return invalid(res);
    const data = await query(`
      DECLARE @moc datetime2(0) = COALESCE(CONVERT(datetime2(0),@denThoiDiem,126), ${now});
      SELECT h.MaHangHoa, h.TenHangHoa, h.LoaiHang, h.DonViTinh, h.TrangThaiSuDung, h.ViTri,
        CONVERT(varchar(24),h.TonToiThieu) AS TonToiThieu, CONVERT(varchar(24),h.TonToiDa) AS TonToiDa,
        CONVERT(varchar(24),t.ton) AS Ton, CONVERT(varchar(19),@moc,126) AS DenThoiDiem,
        CASE WHEN t.ton IS NULL THEN 'Unknown' WHEN t.ton<h.TonToiThieu THEN 'Low'
             WHEN t.ton>h.TonToiDa THEN 'High' ELSE 'Normal' END AS MucTon
      FROM dbo.HANG_HOA h CROSS APPLY (VALUES (dbo.fn_N5_TonKhoDenThoiDiem(h.MaHangHoa,@moc))) t(ton)
      ORDER BY h.TenHangHoa, h.MaHangHoa;
    `, { denThoiDiem });
    res.json({ data });
  });

  async function saveGood(req, res) {
    const { tenHangHoa, loaiHang, donViTinh, trangThaiSuDung, viTri = null, tonToiThieu, tonToiDa = null } = req.body ?? {};
    const maHangHoa = req.params.maHangHoa ?? req.body?.maHangHoa;
    if (!code(maHangHoa) || !text(tenHangHoa,200) || !text(donViTinh,200) || !goodsTypes.includes(loaiHang) ||
        !goodsStates.includes(trangThaiSuDung) || !(viTri === null || typeof viTri === 'string' && viTri.length <= 200) ||
        !decimal(tonToiThieu) || !(tonToiDa === null || decimal(tonToiDa))) return invalid(res);
    const editing = req.method === 'PUT';
    const [{ affected }] = await query(`
      IF CONVERT(decimal(18,6),@tonToiDa)<CONVERT(decimal(18,6),@tonToiThieu)
      BEGIN SELECT -1 AS affected; RETURN; END;
      ${editing ? `UPDATE dbo.HANG_HOA SET TenHangHoa=@tenHangHoa, LoaiHang=@loaiHang, DonViTinh=@donViTinh,
      TrangThaiSuDung=@trangThaiSuDung, ViTri=@viTri, TonToiThieu=@tonToiThieu, TonToiDa=@tonToiDa
      WHERE MaHangHoa=@maHangHoa;` : `
        INSERT dbo.HANG_HOA(MaHangHoa,TenHangHoa,LoaiHang,DonViTinh,TrangThaiSuDung,ViTri,TonToiThieu,TonToiDa)
        VALUES (@maHangHoa,@tenHangHoa,@loaiHang,@donViTinh,@trangThaiSuDung,@viTri,@tonToiThieu,@tonToiDa);`}
      SELECT @@ROWCOUNT AS affected;
    `, { maHangHoa, tenHangHoa: tenHangHoa.trim(), loaiHang, donViTinh: donViTinh.trim(), trangThaiSuDung, viTri, tonToiThieu, tonToiDa });
    if (affected < 0) return reply(res,400,'INVALID_STOCK_LIMIT','Tồn tối đa phải từ mức tồn tối thiểu trở lên.');
    if (!affected) return reply(res,404,'GOOD_NOT_FOUND','Không tìm thấy hàng hóa.');
    res.status(editing ? 200 : 201).json({ data: { MaHangHoa: maHangHoa } });
  }
  router.post('/hang-hoa', saveGood);
  router.put('/hang-hoa/:maHangHoa', saveGood);

  router.get('/hang-hoa/:maHangHoa/the-kho', async (req, res) => {
    const { maHangHoa } = req.params;
    const { denThoiDiem = null } = req.query;
    if (!code(maHangHoa) || denThoiDiem !== null && !validTime(denThoiDiem)) return invalid(res);
    const data = await query(`
      DECLARE @moc datetime2(0) = COALESCE(CONVERT(datetime2(0),@denThoiDiem,126), ${now});
      SELECT p.MaPhieuKho, p.LoaiPhieu, p.DoiTacGiaoNhan, CONVERT(varchar(19),p.ThoiDiemGhiSo,126) AS ThoiDiemGhiSo,
        CONVERT(varchar(24),d.DonGiaNhap) AS DonGiaNhap, CONVERT(varchar(24),d.BienDongSoLuong) AS BienDongSoLuong,
        CONVERT(varchar(50),SUM(d.BienDongSoLuong) OVER (ORDER BY p.ThoiDiemGhiSo,p.MaPhieuKho ROWS UNBOUNDED PRECEDING)) AS TonCuoi
      FROM dbo.CHI_TIET_PHIEU_KHO d JOIN dbo.PHIEU_KHO p ON p.MaPhieuKho=d.MaPhieuKho
      WHERE d.MaHangHoa=@maHangHoa AND p.TrangThaiPhieu='DaGhiSo' AND p.ThoiDiemGhiSo<=@moc
      ORDER BY p.ThoiDiemGhiSo DESC, p.MaPhieuKho DESC
    `, { maHangHoa, denThoiDiem });
    res.json({ data });
  });

  router.get('/phieu-kho', async (req,res) => {
    const { loaiPhieu = null, trangThaiPhieu = null } = req.query;
    if (loaiPhieu !== null && ![...manualTypes,'XuatBan'].includes(loaiPhieu) ||
        trangThaiPhieu !== null && !voucherStates.includes(trangThaiPhieu)) return invalid(res);
    const data = await query(`SELECT ${headerFields} FROM dbo.PHIEU_KHO p
      WHERE (@loaiPhieu IS NULL OR p.LoaiPhieu=@loaiPhieu) AND (@trangThaiPhieu IS NULL OR p.TrangThaiPhieu=@trangThaiPhieu)
      ORDER BY p.ThoiDiemLap DESC,p.MaPhieuKho`, { loaiPhieu, trangThaiPhieu });
    res.json({ data });
  });
  router.get('/phieu-kho/:maPhieuKho', async (req,res) => {
    const { maPhieuKho } = req.params;
    if (!code(maPhieuKho)) return invalid(res);
    const [voucher] = await query(`SELECT ${headerFields} FROM dbo.PHIEU_KHO p WHERE p.MaPhieuKho=@maPhieuKho`, { maPhieuKho });
    if (!voucher) return reply(res,404,'VOUCHER_NOT_FOUND','Không tìm thấy phiếu kho.');
    const lines = await query(`SELECT d.MaHangHoa,h.TenHangHoa,h.DonViTinh,
        CONVERT(varchar(24),d.BienDongSoLuong) AS BienDongSoLuong,CONVERT(varchar(24),d.SoLuongThucTe) AS SoLuongThucTe,
        CONVERT(varchar(24),d.TonTruocGhiSo) AS TonTruocGhiSo,CONVERT(varchar(24),d.DonGiaNhap) AS DonGiaNhap
      FROM dbo.CHI_TIET_PHIEU_KHO d JOIN dbo.HANG_HOA h ON h.MaHangHoa=d.MaHangHoa
      WHERE d.MaPhieuKho=@maPhieuKho ORDER BY d.STT`, { maPhieuKho });
    res.json({ data: { ...voucher, lines } });
  });

  async function saveVoucher(req,res) {
    const { loaiPhieu, nguoiLap, maPhieuGoc = null, lyDo = null, doiTac = null, lines } = req.body ?? {};
    const maPhieuKho = req.params.maPhieuKho ?? req.body?.maPhieuKho;
    if (!code(maPhieuKho) || !manualTypes.includes(loaiPhieu) || !code(nguoiLap) || maPhieuGoc !== null && !code(maPhieuGoc) ||
        lyDo !== null && !text(lyDo,2000) || doiTac !== null && !text(doiTac,200) ||
        !Array.isArray(lines) || !lines.length || lines.length > 300) return invalid(res);
    if (lines.some(line => !line || !code(line.maHangHoa) || !decimal(line.soLuong) ||
        (loaiPhieu !== 'KiemKe' && Number(line.soLuong) === 0) ||
        (loaiPhieu === 'NhapHang' && !decimal(line.donGiaNhap,/^\d{1,16}(\.\d{1,2})?$/)))) return invalid(res);
    const rows = lines.map(({ maHangHoa, soLuong, donGiaNhap }) => ({
      maHangHoa, soLuong, donGiaNhap: loaiPhieu === 'NhapHang' ? donGiaNhap : null,
    }));
    const editing = req.method === 'PUT';
    const [result] = await query(`
      SET XACT_ABORT ON;
      BEGIN TRY
        BEGIN TRANSACTION;
        ${editing ? `
          DECLARE @state varchar(30);
          SELECT @state=TrangThaiPhieu FROM dbo.PHIEU_KHO WITH(UPDLOCK,HOLDLOCK) WHERE MaPhieuKho=@maPhieuKho;
          IF ISNULL(@state,'')<>'Nhap' THROW 51422,N'Chỉ sửa phiếu nháp.',1;
          DELETE dbo.CHI_TIET_PHIEU_KHO WHERE MaPhieuKho=@maPhieuKho;
          UPDATE dbo.PHIEU_KHO SET LoaiPhieu=@loaiPhieu, NguoiLap=@nguoiLap, MaPhieuGoc=@maPhieuGoc,
            LyDo=@lyDo,DoiTacGiaoNhan=@doiTac WHERE MaPhieuKho=@maPhieuKho;` : `
          INSERT dbo.PHIEU_KHO (MaPhieuKho,LoaiPhieu,ThoiDiemLap,TrangThaiPhieu,NguoiLap,MaPhieuGoc,LyDo,DoiTacGiaoNhan,NguonTao)
          VALUES (@maPhieuKho,@loaiPhieu,${now},'Nhap',@nguoiLap,@maPhieuGoc,@lyDo,@doiTac,'ThuCong');`}
        INSERT dbo.CHI_TIET_PHIEU_KHO(STT,BienDongSoLuong,TonTruocGhiSo,SoLuongThucTe,DonGiaNhap,MaPhieuKho,MaHangHoa)
        SELECT CONVERT(int,j.[key])+1, CASE WHEN @loaiPhieu IN ('XuatHuy','XuatDungNoiBo') THEN -x.soLuong ELSE x.soLuong END,
          CASE WHEN @loaiPhieu='KiemKe' THEN 0 END, CASE WHEN @loaiPhieu='KiemKe' THEN x.soLuong END, x.donGiaNhap,@maPhieuKho,x.maHangHoa
        FROM OPENJSON(@json) j CROSS APPLY OPENJSON(j.value) WITH
          (maHangHoa varchar(30),soLuong decimal(18,6),donGiaNhap decimal(18,2)) x;
        COMMIT TRANSACTION;
        SELECT @maPhieuKho AS MaPhieuKho;
      END TRY BEGIN CATCH
        IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
        THROW;
      END CATCH;
    `, { maPhieuKho, loaiPhieu, nguoiLap, maPhieuGoc, lyDo, doiTac, json: JSON.stringify(rows) });
    res.status(editing ? 200 : 201).json({ data: result });
  }
  router.post('/phieu-kho', saveVoucher);
  router.put('/phieu-kho/:maPhieuKho', saveVoucher);
  router.patch('/phieu-kho/:maPhieuKho/huy', async (req,res) => {
    const { maPhieuKho } = req.params;
    if (!code(maPhieuKho)) return invalid(res);
    const [result] = await query(`UPDATE dbo.PHIEU_KHO SET TrangThaiPhieu='DaHuy'
      WHERE MaPhieuKho=@maPhieuKho AND TrangThaiPhieu='Nhap'; SELECT @@ROWCOUNT AS affected;`, { maPhieuKho });
    if (!result.affected) return reply(res,409,51422,'Chỉ hủy phiếu nháp.');
    res.json({ data: { MaPhieuKho: maPhieuKho } });
  });
  router.post('/phieu-kho/:maPhieuKho/ghi-so', async (req,res) => {
    const { maPhieuKho } = req.params;
    const { nguoiDuyet } = req.body ?? {};
    if (!code(maPhieuKho) || !code(nguoiDuyet)) return invalid(res);
    await query(`DECLARE @ThoiDiem datetime2(0)=${now};
      EXEC dbo.usp_N2_GhiSoPhieuKho @MaPhieuKho=@maPhieuKho,@NguoiDuyet=@nguoiDuyet,@ThoiDiem=@ThoiDiem;`,
      { maPhieuKho, nguoiDuyet });
    res.json({ data: { MaPhieuKho: maPhieuKho } });
  });
  return router;
}
