import { Router } from 'express';
import { atomic,date,error,id,integer,invalid,time,validStaffContact } from '../utils/level2-http.js';

const roles=['phucVu','thuNgan','quanLy'];
const missing=(res)=>error(res,404,'NOT_FOUND','Không tìm thấy dữ liệu.');
const validAmount=(value,max)=>typeof value==='string'&&/^\d{1,16}(\.\d{1,2})?$/.test(value)&&Number(value)<=max;

export function createEmployeeRouter(query){
  const router=Router();
  router.get('/',async(_req,res)=>{
    const rows=await query(`
      SELECT n.MaNV,n.HoTen,n.TrangThaiLamViec,n.DuocLapPhieuKho,CONVERT(varchar(10),n.NgayVaoLam,23) NgayVaoLam,
        CONVERT(varchar(10),n.NgaySinh,23) NgaySinh,n.GioiTinh,n.DiaChiChiTiet,n.DiaChiTinhThanh,n.DiaChiQuanHuyen,
        n.DiaChiPhuongXa,n.TenNganHang,n.SoTaiKhoan,n.ChuTaiKhoan,n.SoGiayToTuyThan,
        CONVERT(varchar(10),n.NgayNghiViec,23) NgayNghiViec,CONVERT(varchar(24),l.LuongCoSo) LuongCoSo,l.SoGioLam,l.HeSoLuong,
        CONVERT(varchar(30),l.Luong) Luong,p.SoBanPhuTrachToiDa,t.DuocHuyHoaDon,q.DuocDuyetKho,
        CONVERT(bit,CASE WHEN p.MaNV IS NULL THEN 0 ELSE 1 END) phucVu,
        CONVERT(bit,CASE WHEN t.MaNV IS NULL THEN 0 ELSE 1 END) thuNgan,
        CONVERT(bit,CASE WHEN q.MaNV IS NULL THEN 0 ELSE 1 END) quanLy,
        rating.SaoTrungBinh,rating.SoLuotDanhGia,
        (SELECT Loai,GiaTri FROM dbo.LIEN_HE_NHAN_VIEN c WHERE c.MaNV=n.MaNV ORDER BY Loai,GiaTri FOR JSON PATH) LienHe
      FROM dbo.NHAN_VIEN n JOIN dbo.v_N2_LuongNhanVien l ON l.MaNV=n.MaNV
      LEFT JOIN dbo.PHUC_VU p ON p.MaNV=n.MaNV LEFT JOIN dbo.THU_NGAN t ON t.MaNV=n.MaNV LEFT JOIN dbo.QUAN_LY q ON q.MaNV=n.MaNV
      OUTER APPLY (SELECT COUNT(*) SoLuotDanhGia,
        CAST(AVG(CONVERT(decimal(9,3),SoSao)) AS decimal(5,2)) SaoTrungBinh
        FROM dbo.DANH_GIA_NHAN_VIEN WHERE MaNV=n.MaNV) rating
      ORDER BY n.HoTen,n.MaNV`);
    res.json({data:rows.map(row=>({...row,LienHe:JSON.parse(row.LienHe||'[]')}))});
  });
  async function save(req,res){
    const b=req.body??{};
    const maNV=req.params.maNV??b.maNV;
    const edit=req.method==='PUT';
    const textFields = ['diaChiChiTiet','diaChiTinhThanh','diaChiQuanHuyen','diaChiPhuongXa',
      'tenNganHang','soTaiKhoan','chuTaiKhoan','soGiayToTuyThan'];
    const profileFields = [...textFields, 'ngaySinh', 'gioiTinh'];
    const profile = Object.fromEntries(profileFields.flatMap(key =>
      Object.hasOwn(b,key) ? [[key, typeof b[key]==='string' ? b[key].trim() || null : b[key]]] : []));
    if (textFields.some(key=>profile[key]!=null && (typeof profile[key]!=='string' || profile[key].length>200))
      || profile.ngaySinh!=null && !date(profile.ngaySinh)
      || profile.gioiTinh!=null && !['Nam','Nu','Khac'].includes(profile.gioiTinh)) return invalid(res,'Kiểm tra thông tin hồ sơ.');
    const {hoTen,ngayVaoLam,ngayNghiViec=null,trangThai,soGioLam,luongCoSo,heSoLuong,
      soBanToiDa=null,duocLapPhieuKho=false,duocDuyetKho=false,duocHuyHoaDon=false,lienHe}=b;
    if(!id(maNV)||typeof hoTen!=='string'||!hoTen.trim()||hoTen.length>200||!date(ngayVaoLam)
      ||!['DangLam','DaNghi'].includes(trangThai)||ngayNghiViec!==null&&(!date(ngayNghiViec)||ngayNghiViec<ngayVaoLam)
      ||trangThai==='DaNghi'&&!ngayNghiViec||!validAmount(soGioLam,99999999.99)||!validAmount(luongCoSo,Number.MAX_SAFE_INTEGER)
      ||!validAmount(heSoLuong,999.99)||Number(heSoLuong)<=0||soBanToiDa!==null&&!integer(soBanToiDa)
      ||roles.some(x=>typeof b[x]!=='boolean')||!roles.some(x=>b[x])
      ||[duocLapPhieuKho,duocDuyetKho,duocHuyHoaDon].some(x=>typeof x!=='boolean')
      ||!Array.isArray(lienHe)||lienHe.length<1||lienHe.length>20)return invalid(res);
    if(lienHe.some(contact=>!validStaffContact(contact))) return invalid(res,'Nhập ít nhất một số điện thoại hoặc email chữ thường hợp lệ.');
    const [row]=await query(atomic(`
      ${edit?`
        UPDATE dbo.NHAN_VIEN SET HoTen=@hoTen,NgayVaoLam=@ngayVaoLam,NgayNghiViec=@ngayNghiViec,TrangThaiLamViec=@trangThai,
          DuocLapPhieuKho=@duocLapPhieuKho,SoGioLam=@soGioLam,LuongCoSo=@luongCoSo,HeSoLuong=@heSoLuong WHERE MaNV=@maNV;
        IF @@ROWCOUNT=0 BEGIN SELECT 0 AS affected; COMMIT; RETURN; END;
      `:`
        INSERT dbo.NHAN_VIEN(MaNV,HoTen,NgayVaoLam,NgayNghiViec,TrangThaiLamViec,DuocLapPhieuKho,SoGioLam,LuongCoSo,HeSoLuong)
        VALUES(@maNV,@hoTen,@ngayVaoLam,@ngayNghiViec,@trangThai,@duocLapPhieuKho,@soGioLam,@luongCoSo,@heSoLuong);
      `}
      UPDATE n SET
        ${profileFields.map(key=>`${key}=CASE WHEN EXISTS(SELECT 1 FROM OPENJSON(@profile) WHERE [key]='${key}')
          THEN p.${key} ELSE n.${key} END`).join(',\n        ')}
      FROM dbo.NHAN_VIEN n CROSS JOIN OPENJSON(@profile) WITH(
        ${textFields.map(key=>key+' nvarchar(200)').join(',')},ngaySinh date,gioiTinh varchar(30)
      ) p WHERE n.MaNV=@maNV;
      IF @phucVu=1 BEGIN
        UPDATE dbo.PHUC_VU SET SoBanPhuTrachToiDa=@soBanToiDa WHERE MaNV=@maNV;
        IF @@ROWCOUNT=0 INSERT dbo.PHUC_VU (MaNV,SoBanPhuTrachToiDa) VALUES (@maNV,@soBanToiDa);
      END ELSE DELETE dbo.PHUC_VU WHERE MaNV=@maNV;
      IF @thuNgan=1 BEGIN
        UPDATE dbo.THU_NGAN SET DuocHuyHoaDon=@duocHuyHoaDon WHERE MaNV=@maNV;
        IF @@ROWCOUNT=0 INSERT dbo.THU_NGAN(MaNV,DuocHuyHoaDon) VALUES(@maNV,@duocHuyHoaDon);
      END ELSE DELETE dbo.THU_NGAN WHERE MaNV=@maNV;
      IF @quanLy=1 BEGIN
        UPDATE dbo.QUAN_LY SET DuocDuyetKho=@duocDuyetKho WHERE MaNV=@maNV;
        IF @@ROWCOUNT=0 INSERT dbo.QUAN_LY(MaNV,DuocDuyetKho) VALUES(@maNV,@duocDuyetKho);
      END ELSE DELETE dbo.QUAN_LY WHERE MaNV=@maNV;
      DELETE dbo.LIEN_HE_NHAN_VIEN WHERE MaNV=@maNV;
      INSERT dbo.LIEN_HE_NHAN_VIEN (MaNV,Loai,GiaTri)
        SELECT @maNV,loai,giaTri FROM OPENJSON(@contacts) WITH(loai varchar(10),giaTri varchar(254));
      SELECT 1 AS affected;
    `),{maNV,hoTen:hoTen.trim(),ngayVaoLam,ngayNghiViec,trangThai,duocLapPhieuKho,soGioLam,luongCoSo,heSoLuong,
      phucVu:b.phucVu,thuNgan:b.thuNgan,quanLy:b.quanLy,duocDuyetKho,duocHuyHoaDon,soBanToiDa,contacts:JSON.stringify(lienHe),
      profile:JSON.stringify(profile)});
    if(!row.affected)return missing(res);
    res.status(edit?200:201).json({data:{MaNV:maNV}});
  }
  router.post('/',save);
  router.put('/:maNV',save);
  return router;
}

const validShift = d=>d&&id(d.maCa)&&date(d.ngayLam)&&time(d.gioBatDau)&&time(d.gioKetThuc)&&d.gioBatDau<d.gioKetThuc;
export function createScheduleRouter(query){
  const router=Router();
  router.get('/tuan',async(req,res)=>{
    const {tuNgay,denNgay}=req.query;
    if(!date(tuNgay)||!date(denNgay)||tuNgay>denNgay||(Date.parse(denNgay)-Date.parse(tuNgay))/86400000>6)return invalid(res,'Chọn khoảng ngày tối đa bảy ngày.');
    const [shifts,staff,work,assignments,tables]=await Promise.all([
      query(`SELECT MaCa,CONVERT(varchar(10),NgayLam,23) NgayLam,CONVERT(varchar(5),GioBatDau,108) GioBatDau,
        CONVERT(varchar(5),GioKetThuc,108) GioKetThuc FROM dbo.CA_LAM WHERE NgayLam BETWEEN @tuNgay AND @denNgay ORDER BY NgayLam,GioBatDau,MaCa`,{tuNgay,denNgay}),
      query("SELECT MaNV,HoTen,TrangThaiLamViec,CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.PHUC_VU p WHERE p.MaNV=n.MaNV) THEN 1 ELSE 0 END) phucVu FROM dbo.NHAN_VIEN n ORDER BY HoTen,MaNV"),
      query('SELECT l.MaCa,l.MaNV FROM dbo.LAM_VIEC l JOIN dbo.CA_LAM c ON c.MaCa=l.MaCa WHERE c.NgayLam BETWEEN @tuNgay AND @denNgay',{tuNgay,denNgay}),
      query('SELECT p.MaCa,p.MaNV,p.MaBan FROM dbo.PHAN_CONG p JOIN dbo.CA_LAM c ON c.MaCa=p.MaCa WHERE c.NgayLam BETWEEN @tuNgay AND @denNgay',{tuNgay,denNgay}),
      query("SELECT MaBan,TenBan,TrangThaiHoatDong FROM dbo.BAN ORDER BY SoThuTu,MaBan"),
    ]);
    res.json({data:{shifts,staff,work,assignments,tables}});
  });
  router.post('/ca-lam',async(req,res)=>{
    const rows=Array.isArray(req.body?.shifts)?req.body.shifts:[req.body];
    if(!rows.length||rows.length>21||rows.some(d=>!validShift(d))||new Set(rows.map(d=>d.maCa.toUpperCase())).size!==rows.length)return invalid(res);
    const [saved]=await query(atomic(`
      DECLARE @r TABLE(maCa varchar(30) PRIMARY KEY,ngayLam date,gioBatDau time(0),gioKetThuc time(0));
      INSERT @r SELECT maCa,ngayLam,gioBatDau,gioKetThuc FROM OPENJSON(@rows)
        WITH(maCa varchar(30),ngayLam date,gioBatDau time(0),gioKetThuc time(0));
      IF EXISTS (SELECT 1 FROM @r r JOIN dbo.CA_LAM c WITH(UPDLOCK,HOLDLOCK) ON c.MaCa=r.maCa
        WHERE r.ngayLam<>c.NgayLam OR r.gioBatDau<>c.GioBatDau OR r.gioKetThuc<>c.GioKetThuc)
        THROW 51402,N'Mã ca đã có giờ hoặc ngày khác.',1;
      INSERT dbo.CA_LAM(MaCa,NgayLam,GioBatDau,GioKetThuc)
        SELECT maCa,ngayLam,gioBatDau,gioKetThuc FROM @r r
        WHERE NOT EXISTS(SELECT 1 FROM dbo.CA_LAM c WITH(UPDLOCK,HOLDLOCK) WHERE c.MaCa=r.maCa);
      SELECT @@ROWCOUNT AS created;
    `),{rows:JSON.stringify(rows)});
    res.status(201).json({data:saved});
  });
  router.put('/ca-lam/:maCa',async(req,res)=>{
    const {maCa}=req.params;
    const {ngayLam,gioBatDau,gioKetThuc}=req.body??{};
    if(!validShift({maCa,ngayLam,gioBatDau,gioKetThuc}))return invalid(res);
    const [row]=await query('UPDATE dbo.CA_LAM SET NgayLam=@ngayLam,GioBatDau=@gioBatDau,GioKetThuc=@gioKetThuc WHERE MaCa=@maCa; SELECT @@ROWCOUNT AS affected;', {maCa,ngayLam,gioBatDau,gioKetThuc});
    if(!row.affected)return missing(res);
    res.json({data:row});
  });
  router.delete('/ca-lam/:maCa',async(req,res)=>{
    const {maCa}=req.params;
    if(!id(maCa))return invalid(res);
    const [row]=await query('DELETE dbo.CA_LAM WHERE MaCa=@maCa; SELECT @@ROWCOUNT AS affected;', {maCa});
    if(!row.affected)return missing(res);
    res.status(204).end();
  });
  async function addWork(req,res){
    const rows=Array.isArray(req.body?.rows)?req.body.rows:[req.body];
    if(!rows.length||rows.length>100||rows.some(d=>!d||!id(d.maNV)||!id(d.maCa)))return invalid(res);
    const [result]=await query(atomic(`
      INSERT dbo.LAM_VIEC(MaNV,MaCa)
      SELECT DISTINCT r.maNV,r.maCa FROM OPENJSON(@rows) WITH(maNV varchar(30),maCa varchar(30)) r
      WHERE NOT EXISTS(SELECT 1 FROM dbo.LAM_VIEC w WITH(UPDLOCK,HOLDLOCK) WHERE w.MaNV=r.maNV AND w.MaCa=r.maCa);
      SELECT @@ROWCOUNT AS created;`),{rows:JSON.stringify(rows)});
    res.status(201).json({data:result});
  }
  router.post('/lam-viec',addWork);
  router.delete('/lam-viec',async(req,res)=>{
    const {maCa,maNV}=req.body??{};
    if(!id(maCa)||!id(maNV))return invalid(res);
    const [result]=await query('DELETE dbo.LAM_VIEC WHERE MaCa=@maCa AND MaNV=@maNV; SELECT @@ROWCOUNT AS affected;', {maCa,maNV});
    if(!result.affected)return missing(res);
    res.status(204).end();
  });
  for(const method of ['post','delete']) router[method]('/phan-cong',async(req,res)=>{
    const {maCa,maNV,maBan}=req.body??{};
    if(!id(maCa)||!id(maNV)||!id(maBan))return invalid(res);
    const [row]=await query((method==='post'
      ? 'INSERT dbo.PHAN_CONG(MaCa,MaNV,MaBan) VALUES (@maCa,@maNV,@maBan);'
      : 'DELETE dbo.PHAN_CONG WHERE MaCa=@maCa AND MaNV=@maNV AND MaBan=@maBan;')+' SELECT @@ROWCOUNT AS affected;', {maCa,maNV,maBan});
    if(!row.affected)return missing(res);
    if(method==='delete')return res.status(204).end();
    res.status(201).json({data:row});
  });
  return router;
}
