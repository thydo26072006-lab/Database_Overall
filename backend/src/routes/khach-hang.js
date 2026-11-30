import { Router } from 'express';

const validId = value => typeof value === 'string' && /^[-A-Za-z0-9_]{1,30}$/.test(value);
const error = (res, status, code, message) => res.status(status).json({ error: { code, message } });
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value;
}
function validTime(value) {
  return typeof value === 'string' && /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value) && validDate(value.slice(0,10));
}
const invalid = res => error(res,400,'INVALID_INPUT','Kiểm tra các trường và thời gian hiệu lực.');
const missing = res => error(res,404,'NOT_FOUND','Không tìm thấy hồ sơ.');
const statuses = ['Nhap','KichHoat','Ngung'];
const customerFields = {
  hoTen: ['HoTen',200], ngaySinh: ['NgaySinh',10], gioiTinh: ['GioiTinh',30], email: ['Email',200],
  diaChiChiTiet: ['DiaChiChiTiet',200], diaChiTinhThanh: ['DiaChiTinhThanh',200],
  diaChiQuanHuyen: ['DiaChiQuanHuyen',200], diaChiPhuongXa: ['DiaChiPhuongXa',200],
  ghiChu: ['GhiChu',2000], soDienThoai: ['SoDienThoai',20],
};
const fields = Object.entries(customerFields);

export function createCustomerRouter(query) {
  const router = Router();
  router.get('/', async (req,res) => {
    const {thang} = req.query;
    if (thang !== undefined && (typeof thang !== 'string' || !/^(?:[1-9]|1[0-2])$/.test(thang))) return invalid(res);
    const data = await query(`
      SELECT k.MaKH,k.HoTen,k.SoDienThoai,CONVERT(varchar(10),k.NgaySinh,23) AS NgaySinh,k.GioiTinh,k.Email,
        k.DiaChiChiTiet,k.DiaChiTinhThanh,k.DiaChiQuanHuyen,k.DiaChiPhuongXa,k.GhiChu,k.DiemHienCo,
        CONVERT(varchar(20),o.soDon) AS SoDon, CONVERT(varchar(50),ISNULL(o.chiTieu,0)) AS ChiTieu
      FROM dbo.KHACH_HANG k
      OUTER APPLY (SELECT COUNT_BIG(*) AS soDon,SUM(t.SoTienThanhToan) AS chiTieu
        FROM dbo.DON_HANG d LEFT JOIN dbo.THANH_TOAN t ON t.MaDonHang=d.MaDonHang WHERE d.MaKH=k.MaKH) o
      WHERE @thang IS NULL OR MONTH(k.NgaySinh)=@thang
      ORDER BY k.HoTen,k.MaKH
    `,{thang:thang ? Number(thang) : null});
    res.json({ data });
  });
  router.get('/:maKH/lich-su', async (req,res) => {
    const { maKH } = req.params;
    if(!validId(maKH)) return invalid(res);
    const data = await query(`
      SELECT d.MaDonHang,CONVERT(varchar(19),d.ThoiDiemTao,126) AS ThoiDiemTao,
        d.TrangThaiDonHang,d.DiemDuocCong,d.DiemSuDung,CONVERT(varchar(24),t.SoTienThanhToan) AS SoTienThanhToan
      FROM dbo.DON_HANG d LEFT JOIN dbo.THANH_TOAN t ON t.MaDonHang=d.MaDonHang
      WHERE d.MaKH=@maKH ORDER BY d.ThoiDiemTao DESC,d.MaDonHang
    `, { maKH });
    res.json({ data });
  });
  async function save(req,res) {
    const body=req.body ?? {};
    const maKH=req.params.maKH ?? body.maKH;
    const data={};
    for (const [key,[,max]] of fields) {
      const value=body[key];
      if (value != null && (typeof value !== 'string' || value.length>max)) return invalid(res);
      data[key]=value?.trim() || null;
    }
    if (!validId(maKH) || !data.hoTen || !data.soDienThoai || data.ngaySinh && !validDate(data.ngaySinh) ||
        data.gioiTinh && !['Nam','Nu','Khac'].includes(data.gioiTinh) ||
        data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return invalid(res);
    const editing=req.method==='PUT';
    try {
      const [result]=await query(`
        ${editing ? 'UPDATE dbo.KHACH_HANG SET '+fields.map(([key,[col]])=>col+'=@'+key).join(',')+' WHERE MaKH=@maKH;'
          : 'INSERT dbo.KHACH_HANG (MaKH,'+fields.map(([,value])=>value[0]).join(',')+') VALUES (@maKH,'+fields.map(([key])=>'@'+key).join(',')+');'}
        SELECT @@ROWCOUNT AS affected;`, { maKH, ...data });
      if (!result.affected) return missing(res);
      res.status(editing ? 200 : 201).json({ data:{ MaKH:maKH } });
    } catch (e) {
      if (e.number===2627 && /UQ_KHACH_HANG_1/.test(e.message)) return error(res,409,'DUPLICATE_PHONE','Số điện thoại đã thuộc một khách hàng.');
      throw e;
    }
  }
  router.post('/',save);
  router.put('/:maKH',save);
  return router;
}

export function createPointsRouter(query) {
  const router = Router();
  router.get('/', async (_req,res) => {
    const data=await query(`SELECT MaChinhSachDiem,CONVERT(varchar(19),TuNgay,126) AS TuNgay,
      CONVERT(varchar(19),DenNgay,126) AS DenNgay,SoDongMoiDiemCong,GiaTriVNDMoiDiemDoi,
      CONVERT(varchar(8),TyLeSuDungToiDa) AS TyLeSuDungToiDa,TrangThai
      FROM dbo.CHINH_SACH_DIEM ORDER BY TuNgay DESC,MaChinhSachDiem`);
    res.json({ data });
  });
  async function save(req,res) {
    const { tuNgay,denNgay,tyLe }=req.body ?? {};
    const maCSD=req.params.maCSD ?? req.body?.maCSD;
    const editing=req.method==='PUT';
    if (!validId(maCSD)||!validTime(tuNgay)||!validTime(denNgay)||
      tuNgay.padEnd(19,':00') >= denNgay.padEnd(19,':00') ||
      typeof tyLe!=='string'||! /^(?:0(?:\.\d{1,4})?|1(?:\.0{1,4})?)$/.test(tyLe)) return invalid(res);
    const [result]=await query(`
      ${editing ? `UPDATE dbo.CHINH_SACH_DIEM SET TuNgay=CONVERT(datetime2(0),@tuNgay,126),DenNgay=CONVERT(datetime2(0),@denNgay,126),TyLeSuDungToiDa=CONVERT(decimal(5,4),@tyLe) WHERE MaChinhSachDiem=@maCSD;` :
      `INSERT dbo.CHINH_SACH_DIEM (MaChinhSachDiem,TuNgay,DenNgay,TyLeSuDungToiDa,TrangThai) VALUES (@maCSD,CONVERT(datetime2(0),@tuNgay,126),CONVERT(datetime2(0),@denNgay,126),CONVERT(decimal(5,4),@tyLe),'Nhap');`}
      SELECT @@ROWCOUNT AS affected;`, { maCSD,tuNgay: tuNgay.padEnd(19,':00'),denNgay: denNgay.padEnd(19,':00'),tyLe });
    if (!result.affected) return missing(res);
    res.status(editing ? 200 : 201).json({ data:{ MaChinhSachDiem:maCSD } });
  }
  router.post('/',save);
  router.put('/:maCSD',save);
  router.patch('/:maCSD/trang-thai', async (req,res) => {
    const { maCSD }=req.params;
    const { trangThai }=req.body ?? {};
    if (!validId(maCSD) || !statuses.includes(trangThai)) return invalid(res);
    const [result]=await query(`UPDATE dbo.CHINH_SACH_DIEM SET TrangThai=@trangThai WHERE MaChinhSachDiem=@maCSD; SELECT @@ROWCOUNT AS affected;`,
      { maCSD,trangThai });
    if (!result.affected) return missing(res);
    res.json({ data:{ MaChinhSachDiem:maCSD,TrangThai:trangThai } });
  });
  return router;
}
