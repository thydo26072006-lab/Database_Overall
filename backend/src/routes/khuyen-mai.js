import { Router } from 'express';
import { atomic, error, id, integer, invalid, localTime, time, vnNow } from '../utils/level2-http.js';

const types = ['GiamDon','GiamMon','MuaTang'];
const discounts = ['GiamTien','GiamPhanTram','DongGia','TangMon'];
const sizeCodes = ['S','M','L','TC'];
const money = value => integer(value,0,Number.MAX_SAFE_INTEGER);
const pair = (mon,size) => mon==null && size==null || id(mon) && sizeCodes.includes(size);
const optionalMoney = value => value==null || money(value);

export function createPromotionRouter(query) {
  const router=Router();
  router.get('/',async (_req,res)=>{
    const data=await query(`
      SELECT k.MaKM,k.TenKM,k.HinhThuc,k.KichHoat,k.NguoiTao,k.MaKMTruoc,k.GhiChu,k.ChiApDungThanhVien,k.TuDongApDung,
        k.ThuTuUuTien,k.SoLanToiDaMoiKhach,CONVERT(varchar(24),k.NganSachToiDa) AS NganSachToiDa,
        CONVERT(varchar(19),k.BatDau,126) AS BatDau,CONVERT(varchar(19),k.KetThuc,126) AS KetThuc,
        CASE WHEN ${vnNow}<k.BatDau THEN 'Future' WHEN ${vnNow}>=k.KetThuc THEN 'Ended' ELSE 'Current' END AS HieuLuc,
        CONVERT(varchar(50),COALESCE(n.Tong,0)) AS NganSachDaDung,
        n.SoLuotApDung,n.SoLuotHuy,
        CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.AP_DUNG_KM a WHERE a.MaKM=k.MaKM) THEN 1 ELSE 0 END) AS DaApDung,
        (SELECT d.* FROM dbo.DIEU_KIEN_KM d WHERE d.MaKM=k.MaKM ORDER BY d.ThuTuUuTien,d.STTDieuKien FOR JSON PATH) AS DieuKien,
        (SELECT c.* FROM dbo.COMBO c WHERE c.MaKM=k.MaKM FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) AS Combo
      FROM dbo.KHUYEN_MAI k
      OUTER APPLY (SELECT SUM(CASE WHEN a.TrangThaiApDung IN ('DaXacNhan','DaChot') THEN a.SoTienGiam END) AS Tong,
        COUNT(DISTINCT CASE WHEN a.TrangThaiApDung IN ('DaXacNhan','DaChot') THEN a.MaDonHang END) SoLuotApDung,
        COUNT(DISTINCT CASE WHEN a.TrangThaiApDung='DaHuy' THEN a.MaDonHang END) SoLuotHuy
        FROM dbo.AP_DUNG_KM a WHERE a.MaKM=k.MaKM) n
      ORDER BY k.ThuTuUuTien,k.BatDau DESC,k.MaKM;
    `);
    res.json({data:data.map(k=>({...k,DieuKien:JSON.parse(k.DieuKien||'[]'),Combo:k.Combo?JSON.parse(k.Combo):null}))});
  });
  async function save(req,res){
    const b=req.body ?? {};
    const maKM=req.params.maKM ?? b.maKM;
    const editing=req.method==='PUT';
    const { tenKM,hinhThuc,nguoiTao,chiApDungThanhVien=false,tuDongApDung=false,kichHoat=false,
      nganSachToiDa=null,soLanToiDaMoiKhach=null,thuTuUuTien=0,maKMTruoc=null,ghiChu=null,combo=null,conditions }=b;
    const start=localTime(b.batDau),end=localTime(b.ketThuc);
    if(!id(maKM)||typeof tenKM!=='string'||!tenKM.trim()||tenKM.length>200||!types.includes(hinhThuc)||!id(nguoiTao)
      ||[chiApDungThanhVien,tuDongApDung,kichHoat].some(value=>typeof value!=='boolean')
      ||!start||!end||start>=end||!optionalMoney(nganSachToiDa)||!integer(thuTuUuTien)
      ||soLanToiDaMoiKhach!==null&&!integer(soLanToiDaMoiKhach,1)||maKMTruoc!==null&&!id(maKMTruoc)
      ||ghiChu!==null&&(typeof ghiChu!=='string'||ghiChu.length>2000)
      ||!Array.isArray(conditions)||conditions.length<1||conditions.length>80) return invalid(res);
    if(conditions.some(d=>!d||!discounts.includes(d.kieuUuDai)||!money(d.nguongTienDon)||!money(d.giaTriUuDai)
      ||!integer(d.soLuongMuaToiThieu)||!optionalMoney(d.tienGiamToiDa)
      ||d.soLuongUuDaiToiDa!=null&&!integer(d.soLuongUuDaiToiDa,1)
      ||!pair(d.maMonMua,d.maSizeMua)||!pair(d.maMonNhan,d.maSizeNhan)))return invalid(res,'Điều kiện ưu đãi chưa đầy đủ.');
    if(combo && (!id(combo.maMonMua)||!id(combo.maMonTang)||!sizeCodes.includes(combo.maSizeMua)||!sizeCodes.includes(combo.maSizeTang)
      ||!integer(combo.dieuKienCombo,1,7)||!time(combo.gioBatDau)||!time(combo.gioKetThuc)||combo.gioBatDau>=combo.gioKetThuc
      ||typeof combo.lapLai!=='boolean'))return invalid(res,'Kiểm tra món, size và lịch áp dụng combo.');
    const fields={maKM,tenKM:tenKM.trim(),hinhThuc,nguoiTao,chiApDungThanhVien,tuDongApDung,kichHoat,
      nganSachToiDa:nganSachToiDa?.toString()??null,soLanToiDaMoiKhach,thuTuUuTien,maKMTruoc,ghiChu,start,end,
      combo:combo?JSON.stringify(combo):null, conditions:JSON.stringify(conditions)};
    const [saved]=await query(atomic(`
      IF NOT EXISTS (SELECT 1 FROM dbo.QUAN_LY q JOIN dbo.NHAN_VIEN n ON n.MaNV=q.MaNV
        WHERE n.MaNV=@nguoiTao AND n.TrangThaiLamViec='DangLam') THROW 51444,N'Cần chọn quản lý đang làm việc.',1;
      ${editing?`
        IF NOT EXISTS (SELECT 1 FROM dbo.KHUYEN_MAI WITH(UPDLOCK,HOLDLOCK) WHERE MaKM=@maKM) BEGIN SELECT 0 AS affected; COMMIT; RETURN; END;
        IF EXISTS (SELECT 1 FROM dbo.AP_DUNG_KM WHERE MaKM=@maKM) THROW 51444,N'Chương trình đã áp dụng. Hãy tắt hoặc tạo phiên bản mới.',1;
        DELETE dbo.DIEU_KIEN_KM WHERE MaKM=@maKM;
        DELETE dbo.COMBO WHERE MaKM=@maKM;
        UPDATE dbo.KHUYEN_MAI SET TenKM=@tenKM,HinhThuc=@hinhThuc,BatDau=CONVERT(datetime2(0),@start,126),
          KetThuc=CONVERT(datetime2(0),@end,126),KichHoat=@kichHoat,ChiApDungThanhVien=@chiApDungThanhVien,
          TuDongApDung=@tuDongApDung,NganSachToiDa=@nganSachToiDa,SoLanToiDaMoiKhach=@soLanToiDaMoiKhach,
          ThuTuUuTien=@thuTuUuTien,MaKMTruoc=@maKMTruoc,GhiChu=@ghiChu WHERE MaKM=@maKM;
      `:`
        INSERT dbo.KHUYEN_MAI(MaKM,TenKM,HinhThuc,BatDau,KetThuc,KichHoat,ChiApDungThanhVien,TuDongApDung,
          NganSachToiDa,SoLanToiDaMoiKhach,ThuTuUuTien,MaKMTruoc,GhiChu,NguoiTao,ThoiDiemTao)
        VALUES(@maKM,@tenKM,@hinhThuc,CONVERT(datetime2(0),@start,126),CONVERT(datetime2(0),@end,126),@kichHoat,
          @chiApDungThanhVien,@tuDongApDung,@nganSachToiDa,@soLanToiDaMoiKhach,@thuTuUuTien,@maKMTruoc,@ghiChu,@nguoiTao,${vnNow});
      `}
      IF @combo IS NOT NULL
        INSERT dbo.COMBO(MaKM,LapLaiTheoSoLuongMua,DieuKienCombo,GioBatDau,GioKetThuc,MaMonMua,MaSizeMua,MaMonTang,MaSizeTang)
        SELECT @maKM,lapLai,dieuKienCombo,gioBatDau,gioKetThuc,maMonMua,maSizeMua,maMonTang,maSizeTang
        FROM OPENJSON(@combo) WITH (lapLai bit,dieuKienCombo tinyint,gioBatDau time(0),gioKetThuc time(0),
          maMonMua varchar(30),maSizeMua varchar(2),maMonTang varchar(30),maSizeTang varchar(2));
      INSERT dbo.DIEU_KIEN_KM(STTDieuKien,MaKM,NguongTienDon,SoLuongMuaToiThieu,KieuUuDai,GiaTriUuDai,
        TienGiamToiDa,SoLuongUuDaiToiDa,ThuTuUuTien,MaMonMua,MaSizeMua,MaMonNhan,MaSizeNhan)
      SELECT CONVERT(int,j.[key])+1,@maKM,d.nguongTienDon,d.soLuongMuaToiThieu,d.kieuUuDai,d.giaTriUuDai,
        d.tienGiamToiDa,d.soLuongUuDaiToiDa,CONVERT(int,j.[key])+1,d.maMonMua,d.maSizeMua,d.maMonNhan,d.maSizeNhan
      FROM OPENJSON(@conditions) j CROSS APPLY OPENJSON(j.value) WITH
        (nguongTienDon decimal(18,2),soLuongMuaToiThieu int,kieuUuDai varchar(30),giaTriUuDai decimal(18,2),
         tienGiamToiDa decimal(18,2),soLuongUuDaiToiDa int,maMonMua varchar(30),maSizeMua varchar(2),
         maMonNhan varchar(30),maSizeNhan varchar(2)) d;
      SELECT 1 AS affected;
    `),fields);
    if(!saved.affected)return error(res,404,'PROMOTION_NOT_FOUND','Không tìm thấy chương trình.');
    res.status(editing?200:201).json({data:{MaKM:maKM}});
  }
  router.post('/',save);
  router.post('/:maKM/phien-ban-moi', async (req, res) => {
    const parent=req.params.maKM;
    if(!id(parent)||!req.body||!id(req.body.maKM)||parent===req.body.maKM)return invalid(res);
    req.body.maKMTruoc=parent;
    delete req.params.maKM;
    return save(req,res);
  });
  router.get('/:maKM/lich-su-ap-dung', async (req,res)=>{
    const {maKM}=req.params;
    if(!id(maKM))return invalid(res);
    const data=await query(`
      WITH usage AS (
        SELECT d.MaKH,COUNT(DISTINCT a.MaDonHang) SoLuot
        FROM dbo.AP_DUNG_KM a JOIN dbo.DON_HANG d ON d.MaDonHang=a.MaDonHang
        WHERE a.MaKM=@maKM AND a.TrangThaiApDung IN ('DaXacNhan','DaChot') AND d.MaKH IS NOT NULL GROUP BY d.MaKH
      )
      SELECT a.MaDonHang,a.STTApDung,d.MaKH,a.TrangThaiApDung,a.SoTienGiam,a.NguoiHuy,a.LyDoHuy,
        CONVERT(varchar(19),a.ThoiDiemApDung,126) ThoiDiemApDung,u.SoLuot,k.SoLanToiDaMoiKhach
      FROM dbo.AP_DUNG_KM a JOIN dbo.DON_HANG d ON d.MaDonHang=a.MaDonHang
      JOIN dbo.KHUYEN_MAI k ON k.MaKM=a.MaKM LEFT JOIN usage u ON u.MaKH=d.MaKH
      WHERE a.MaKM=@maKM ORDER BY a.ThoiDiemApDung DESC,a.MaDonHang,a.STTApDung;`,{maKM});
    res.json({data});
  });
  router.put('/:maKM',save);
  router.patch('/:maKM/kich-hoat',async(req,res)=>{
    const {maKM}=req.params;
    const {kichHoat}=req.body??{};
    if(!id(maKM)||typeof kichHoat!=='boolean')return invalid(res);
    const [row]=await query(`UPDATE dbo.KHUYEN_MAI SET KichHoat=@kichHoat WHERE MaKM=@maKM;
      SELECT @@ROWCOUNT AS affected;`,{maKM,kichHoat});
    if(!row.affected)return error(res,404,'PROMOTION_NOT_FOUND','Không tìm thấy chương trình.');
    res.json({data:{MaKM:maKM,KichHoat:kichHoat}});
  });
  return router;
}
