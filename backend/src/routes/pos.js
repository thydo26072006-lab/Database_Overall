import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { atomic, date, error, id, integer, invalid, localTime, vnNow } from '../utils/level2-http.js';
import { promotionRoutes } from './pos-promotions.js';

const dbId=prefix=>prefix+randomUUID().replaceAll('-','').slice(0,26);
const sizes=['S','M','L','TC'];
const notFound=res=>error(res,404,'NOT_FOUND','Không tìm thấy dữ liệu.');
const cashTypes=['TienMat','ChuyenKhoan','ViDienTu','The'];
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const openOrder=`
  DECLARE @state varchar(30);
  SELECT @state=TrangThaiDonHang FROM dbo.DON_HANG WITH(UPDLOCK,HOLDLOCK) WHERE MaDonHang=@maDH;
  IF ISNULL(@state,'')<>'DangPhucVu' THROW 51451,N'Đơn không còn mở.',1;
`;

export function createTableRouter(query){
  const router=Router();
  router.get('/',async(_req,res)=>{
    const data=await query(`
      SELECT b.*,d.MaDonHang,d.MaNVTao
      FROM dbo.v_N1_TrangThaiBan b OUTER APPLY(
        SELECT TOP 1 MaDonHang,MaNVTao FROM dbo.DON_HANG d WHERE d.MaBan=b.MaBan AND d.TrangThaiDonHang='DangPhucVu'
      ) d ORDER BY b.SoThuTu,b.MaBan`);
    res.json({data});
  });
  async function save(req,res){
    const {tenBan,soGhe=null,soThuTu=null,ghiChu=null,trangThaiHoatDong}=req.body??{};
    const maBan=req.params.maBan??req.body?.maBan;
    const editing=req.method==='PUT';
    if(!id(maBan)||!text(tenBan,200)||!tenBan.trim()||soGhe!==null&&!integer(soGhe,1)||soThuTu!==null&&!integer(soThuTu)
      ||ghiChu!==null&&!text(ghiChu,2000)||!['HoatDong','TamNgung'].includes(trangThaiHoatDong))return invalid(res);
    const [row]=await query(atomic(`
      ${editing?`
        IF @trangThaiHoatDong='TamNgung' AND EXISTS(SELECT 1 FROM dbo.DON_HANG WITH(UPDLOCK,HOLDLOCK)
          WHERE MaBan=@maBan AND TrangThaiDonHang='DangPhucVu') THROW 51453,N'Bàn đang có đơn mở.',1;
        UPDATE dbo.BAN SET TenBan=@tenBan,SoGhe=@soGhe,SoThuTu=@soThuTu,GhiChu=@ghiChu,TrangThaiHoatDong=@trangThaiHoatDong WHERE MaBan=@maBan;`:
        'INSERT dbo.BAN(MaBan,TenBan,SoGhe,SoThuTu,GhiChu,TrangThaiHoatDong) VALUES (@maBan,@tenBan,@soGhe,@soThuTu,@ghiChu,@trangThaiHoatDong);'}
      SELECT @@ROWCOUNT AS affected;
    `),{maBan,tenBan:tenBan.trim(),soGhe,soThuTu,ghiChu,trangThaiHoatDong});
    if(!row.affected)return notFound(res);
    res.status(editing?200:201).json({data:{MaBan:maBan}});
  }
  router.post('/',save);
  router.put('/:maBan',save);
  return router;
}

export function createPosRouter(query){
  const router=Router();
  router.get('/don-hang',async(req,res)=>{
    const {maBan=null,trangThai=null,maNV=null,tuNgay=null,denNgay=null,phuongThuc=null}=req.query;
    if ([maBan,maNV].some(code=>code!==null&&!id(code)) || [tuNgay,denNgay].some(day=>day!==null&&!date(day))
      || tuNgay&&denNgay&&tuNgay>denNgay || phuongThuc!==null&&![...cashTypes,'KhongThuTien'].includes(phuongThuc)
      || trangThai!==null&&!['DangPhucVu','DaThanhToan','DaHuy'].includes(trangThai))return invalid(res);
    const data=await query(`
      SELECT TOP(100) d.MaDonHang,d.MaBan,d.MaNVTao,d.MaKH,d.TrangThaiDonHang,d.TrangThaiUuDai,
        CONVERT(varchar(19),d.ThoiDiemTao,126) AS ThoiDiemTao,k.HoTen,t.PhuongThuc,t.SoTienThanhToan
      FROM dbo.DON_HANG d LEFT JOIN dbo.KHACH_HANG k ON k.MaKH=d.MaKH LEFT JOIN dbo.THANH_TOAN t ON t.MaDonHang=d.MaDonHang
      WHERE (@maBan IS NULL OR d.MaBan=@maBan) AND (@trangThai IS NULL OR d.TrangThaiDonHang=@trangThai)
        AND (@maNV IS NULL OR d.MaNVTao=@maNV) AND (@phuongThuc IS NULL OR t.PhuongThuc=@phuongThuc)
        AND (@tuNgay IS NULL OR CONVERT(date,d.ThoiDiemTao)>=@tuNgay)
        AND (@denNgay IS NULL OR CONVERT(date,d.ThoiDiemTao)<=@denNgay)
      ORDER BY CASE WHEN d.TrangThaiDonHang='DangPhucVu' AND @maBan IS NOT NULL THEN 0 ELSE 1 END,
        d.ThoiDiemTao DESC,d.MaDonHang`,{maBan,trangThai,maNV,tuNgay,denNgay,phuongThuc});
    res.json({data});
  });
  router.get('/don-hang/:maDH',async(req,res)=>{
    const {maDH}=req.params;
    if(!id(maDH))return invalid(res);
    const [head]=await query(`SELECT d.MaDonHang,d.MaBan,d.MaNVTao,d.MaKH,d.TrangThaiDonHang,d.TrangThaiUuDai,
      d.DiemSuDung,d.DiemDuocCong,d.SoKhach,k.DiemHienCo,k.HoTen,CONVERT(varchar(19),d.ThoiDiemTao,126) AS ThoiDiemTao
      FROM dbo.DON_HANG d LEFT JOIN dbo.KHACH_HANG k ON k.MaKH=d.MaKH WHERE d.MaDonHang=@maDH`,{maDH});
    if(!head)return notFound(res);
    const [lines,offers,invoices,reviews,variableDoses,consumption,staffReviews]=await Promise.all([
      query('SELECT * FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH ORDER BY STT',{maDH}),
      query('SELECT STTApDung,MaKM,STTDieuKien,STTDong,SoTienGiam,SoLuongHuongUuDai,TrangThaiApDung FROM dbo.AP_DUNG_KM WHERE MaDonHang=@maDH ORDER BY STTApDung',{maDH}),
      query(`SELECT t.PhuongThuc,t.SoTienThanhToan,h.MaHoaDon,h.TrangThaiHoaDon,h.LyDoHuy,
        CONVERT(varchar(19),h.ThoiGianLap,126) AS ThoiGianLap FROM dbo.THANH_TOAN t JOIN dbo.HOA_DON h ON h.MaThanhToan=t.MaThanhToan
        WHERE t.MaDonHang=@maDH ORDER BY h.ThoiGianLap,h.MaHoaDon`,{maDH}),
      query('SELECT MaDanhGia,DiemDanhGia,NoiDung,PhanHoiQuanLy,MaNVQuanLyPhanHoi FROM dbo.DANH_GIA WHERE MaDonHang=@maDH',{maDH}),
      query(`SELECT l.STT,c.MaHangHoa,h.TenHangHoa,h.DonViTinh,CONVERT(varchar(24),c.DinhLuongCoSo) AS DinhLuongCoSo
        FROM dbo.CHI_TIET_DON_HANG l JOIN dbo.CHI_TIET_CONG_THUC c ON c.MaCongThuc=l.MaCongThucApDung
        JOIN dbo.HANG_HOA h ON h.MaHangHoa=c.MaHangHoa WHERE l.MaDonHang=@maDH AND c.LoaiDinhLuong='CoTheThayDoi'`,{maDH}),
      query('SELECT STTDong,MaHangHoa,DinhLuongApDung,SoLuongTieuHao,DonViTinhApDung FROM dbo.TIEU_HAO_DON_HANG WHERE MaDonHang=@maDH ORDER BY STTDong,MaHangHoa',{maDH}),
      query('SELECT MaNV,SoSao,NhanXet,KenhDanhGia FROM dbo.DANH_GIA_NHAN_VIEN WHERE MaDonHang=@maDH ORDER BY MaNV',{maDH}),
    ]);
    res.json({data:{...head,lines,offers,invoices,reviews,variableDoses,consumption,staffReviews}});
  });
  router.get('/ban/:maBan/phan-cong-kha-dung',async(req,res)=>{
    const {maBan}=req.params;
    const stamp=req.query.thoiDiem===undefined?null:localTime(req.query.thoiDiem);
    if(!id(maBan)||req.query.thoiDiem!==undefined&&!stamp)return invalid(res);
    const data=await query(`
      DECLARE @stamp datetime2(0)=COALESCE(CONVERT(datetime2(0),@time,126),${vnNow});
      SELECT p.MaNV,n.HoTen,p.MaCa,CONVERT(varchar(5),c.GioBatDau,108) GioBatDau,CONVERT(varchar(5),c.GioKetThuc,108) GioKetThuc
      FROM dbo.PHAN_CONG p JOIN dbo.CA_LAM c ON c.MaCa=p.MaCa JOIN dbo.NHAN_VIEN n ON n.MaNV=p.MaNV
      JOIN dbo.BAN b ON b.MaBan=p.MaBan AND b.TrangThaiHoatDong='HoatDong'
      WHERE p.MaBan=@maBan AND c.NgayLam=CONVERT(date,@stamp) AND CONVERT(time(0),@stamp)>=c.GioBatDau
        AND CONVERT(time(0),@stamp)<c.GioKetThuc AND n.TrangThaiLamViec='DangLam' ORDER BY n.HoTen,p.MaNV
    `,{maBan,time:stamp});
    res.json({data});
  });
  router.post('/ban/:maBan/phan-cong-hom-nay',async(req,res)=>{
    const {maBan}=req.params;
    const {maNV}=req.body??{};
    if(!id(maBan)||!id(maNV))return invalid(res);
    const ca=dbId('CA_');
    const [result]=await query(atomic(`
      DECLARE @stamp datetime2(0)=${vnNow};
      DECLARE @today date=CONVERT(date,@stamp), @hour time(0)=CONVERT(time(0),@stamp), @active varchar(30);
      IF NOT EXISTS(SELECT 1 FROM dbo.PHUC_VU p JOIN dbo.NHAN_VIEN n ON n.MaNV=p.MaNV
        WHERE p.MaNV=@maNV AND n.TrangThaiLamViec='DangLam') THROW 51404,N'Chọn nhân viên phục vụ đang làm.',1;
      IF NOT EXISTS(SELECT 1 FROM dbo.BAN WHERE MaBan=@maBan AND TrangThaiHoatDong='HoatDong')
        THROW 51406,N'Bàn không hoạt động, không thể nhận phân công mới.',1;
      SELECT @active=c.MaCa FROM dbo.LAM_VIEC l JOIN dbo.CA_LAM c ON c.MaCa=l.MaCa
        WHERE l.MaNV=@maNV AND c.NgayLam=@today AND @hour>=c.GioBatDau AND @hour<c.GioKetThuc;
      IF @active IS NULL
      BEGIN
        IF @hour>='23:59:59' THROW 51402,N'Không còn thời gian tạo ca trong ngày.',1;
        DECLARE @end time(0)='23:59:59';
        SELECT @end=MIN(c.GioBatDau) FROM dbo.CA_LAM c JOIN dbo.LAM_VIEC l ON l.MaCa=c.MaCa
          WHERE l.MaNV=@maNV AND c.NgayLam=@today AND c.GioBatDau>@hour;
        INSERT dbo.CA_LAM(MaCa,NgayLam,GioBatDau,GioKetThuc) VALUES(@ca,@today,@hour,COALESCE(@end,CONVERT(time(0),'23:59:59')));
        INSERT dbo.LAM_VIEC(MaNV,MaCa) VALUES(@maNV,@ca);
        SET @active=@ca;
      END;
      IF NOT EXISTS(SELECT 1 FROM dbo.PHAN_CONG WITH(UPDLOCK,HOLDLOCK) WHERE MaNV=@maNV AND MaCa=@active AND MaBan=@maBan)
        INSERT dbo.PHAN_CONG(MaNV,MaCa,MaBan) VALUES(@maNV,@active,@maBan);
      SELECT @active AS MaCa;
    `),{maBan,maNV,ca});
    res.status(201).json({data:result});
  });
  router.post('/don-hang',async(req,res)=>{
    const {maBan,maNV,maKH=null,soKhach=null}=req.body??{};
    if(!id(maBan)||!id(maNV)||maKH!==null&&!id(maKH)||soKhach!==null&&!integer(soKhach,1))return invalid(res);
    const maDH=dbId('DH_');
    await query(`
      INSERT dbo.DON_HANG(MaDonHang,ThoiDiemTao,MaBan,MaNVTao,MaKH,SoKhach)
        VALUES (@maDH,${vnNow},@maBan,@maNV,@maKH,@soKhach);`,{maDH,maBan,maNV,maKH,soKhach});
    res.status(201).json({data:{MaDonHang:maDH}});
  });
  router.patch('/don-hang/:maDH/khach-hang',async(req,res)=>{
    const {maDH}=req.params;const {maKH}=req.body??{};
    if(!id(maDH)||maKH!==null&&!id(maKH))return invalid(res);
    await query(atomic(openOrder+`
      IF EXISTS(SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiUuDai='DaXacNhan')
        THROW 51454,N'Hủy xác nhận khuyến mại trước khi đổi khách.',1;
      UPDATE dbo.DON_HANG SET MaKH=@maKH WHERE MaDonHang=@maDH;
    `),{maDH,maKH});
    res.json({data:{MaDonHang:maDH}});
  });
  router.patch('/don-hang/:maDH',async(req,res)=>{
    const {maDH}=req.params;
    const body=req.body??{};
    const {maKH=null,soKhach=null}=body;
    const updateCustomer=Object.hasOwn(body,'maKH');
    const updateGuests=Object.hasOwn(body,'soKhach');
    if(!id(maDH)||!updateCustomer&&!updateGuests||maKH!==null&&!id(maKH)||soKhach!==null&&!integer(soKhach,1))return invalid(res);
    await query(atomic(openOrder+`
      IF @updateCustomer=1 AND EXISTS(SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiUuDai='DaXacNhan')
        THROW 51454,N'Hủy xác nhận khuyến mại trước khi đổi khách.',1;
      UPDATE dbo.DON_HANG SET MaKH=CASE WHEN @updateCustomer=1 THEN @maKH ELSE MaKH END,
        SoKhach=CASE WHEN @updateGuests=1 THEN @soKhach ELSE SoKhach END WHERE MaDonHang=@maDH;
    `),{maDH,maKH,soKhach,updateCustomer,updateGuests});
    res.json({data:{MaDonHang:maDH}});
  });
  router.post('/don-hang/:maDH/dong-mon',async(req,res)=>{
    const {maDH}=req.params;const {maMon,maSize,soLuong,sttCha=null,ghiChu=null}=req.body??{};
    if(!id(maDH)||!id(maMon)||!sizes.includes(maSize)||!integer(soLuong,1,10000)||
      sttCha!==null&&!integer(sttCha,1)||ghiChu!==null&&!text(ghiChu,2000))return invalid(res);
    const [row]=await query(atomic(openOrder+`
      DECLARE @stamp datetime2(0)=${vnNow};
      DECLARE @stt int,@ct varchar(30),@ten nvarchar(200),@gia decimal(18,2),@loai varchar(30);
      SELECT @ct=c.MaCongThuc,@ten=m.TenMon,@gia=s.GiaBan,@loai=m.LoaiMon
        FROM dbo.MON m JOIN dbo.SIZE_MON s ON s.MaMon=m.MaMon JOIN dbo.CONG_THUC c ON c.MaMon=s.MaMon AND c.MaSize=s.MaSize
        WHERE m.MaMon=@maMon AND s.MaSize=@maSize AND m.TrangThaiKinhDoanh='DangBan' AND s.TrangThaiSize='DangBan'
          AND c.TrangThai='KichHoat' AND @stamp>=c.TuLuc AND @stamp<c.DenLuc;
      IF @ct IS NULL THROW 51457,N'Món hoặc size chưa bán hay thiếu công thức đang hiệu lực.',1;
      IF (@loai='Topping' AND @sttCha IS NULL) OR (@loai<>'Topping' AND @sttCha IS NOT NULL)
        THROW 51456,N'Topping cần gắn với một dòng đồ uống.',1;
      SELECT @stt=STTDongKeTiep FROM dbo.DON_HANG WHERE MaDonHang=@maDH;
      UPDATE dbo.DON_HANG SET STTDongKeTiep=STTDongKeTiep+1 WHERE MaDonHang=@maDH;
      INSERT dbo.CHI_TIET_DON_HANG(STT,SoLuong,DonGiaTaiThoiDiemBan,TenMonTaiThoiDiemBan,MaCongThucApDung,GhiChu,
        MaSizeChon,LoaiDong,MaDonHang,MaMon,STTDongMonChinh)
      VALUES (@stt,@soLuong,@gia,@ten,@ct,@ghiChu,@maSize,CASE WHEN @loai='Topping' THEN 'Topping' ELSE 'Mua' END,@maDH,@maMon,@sttCha);
      SELECT @stt AS STT;`),{maDH,maMon,maSize,soLuong,sttCha,ghiChu});
    res.status(201).json({data:row});
  });
  router.patch('/don-hang/:maDH/dong-mon/:stt',async(req,res)=>{
    const {maDH}=req.params;const stt=Number(req.params.stt);
    const {soLuong,ghiChu=null}=req.body??{};
    if(!id(maDH)||!integer(stt,1)||!integer(soLuong,1,10000)||ghiChu!==null&&!text(ghiChu,2000))return invalid(res);
    const [updated]=await query(atomic(openOrder+`
      UPDATE dbo.CHI_TIET_DON_HANG SET SoLuong=@soLuong,GhiChu=@ghiChu WHERE MaDonHang=@maDH AND STT=@stt;
      SELECT @@ROWCOUNT AS affected;`),{maDH,stt,soLuong,ghiChu});
    if(!updated.affected)return notFound(res);
    res.json({data:updated});
  });
  router.delete('/don-hang/:maDH/dong-mon/:stt',async(req,res)=>{
    const {maDH}=req.params;const stt=Number(req.params.stt);
    if(!id(maDH)||!integer(stt,1))return invalid(res);
    const [removed]=await query(atomic(openOrder+`
      DELETE dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH AND STTDongMonChinh=@stt;
      DELETE dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH AND STT=@stt; SELECT @@ROWCOUNT AS affected;`),{maDH,stt});
    if(!removed.affected)return notFound(res);
    res.status(204).end();
  });

  promotionRoutes(router,query,openOrder);

  router.post('/don-hang/:maDH/thanh-toan',async(req,res)=>{
    const {maDH}=req.params;
    const {maNV,phuongThuc,diemSuDung=0,doses=[]}=req.body??{};
    if(!id(maDH)||!id(maNV)||!cashTypes.includes(phuongThuc)||!integer(diemSuDung)||
      !Array.isArray(doses)||doses.length>300||doses.some(d=>!d||!integer(d.stt,1)||!id(d.maHangHoa)||
        typeof d.dinhLuong!=='string'||!/^\d{1,12}(\.\d{1,6})?$/.test(d.dinhLuong)))return invalid(res);
    const [row]=await query(atomic(checkout),{
      maDH,maNV,phuongThuc,diemSuDung,custom:JSON.stringify(doses),tt:dbId('TT_'),hd:dbId('HD_'),pk:dbId('PK_'),
    });
    res.json({data:row});
  });
  router.post('/don-hang/:maDH/huy',async(req,res)=>{
    const {maDH}=req.params;
    if(!id(maDH))return invalid(res);
    await query(atomic(openOrder+`
      IF EXISTS(SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiUuDai='DaXacNhan')
        THROW 51454,N'Hủy xác nhận khuyến mại trước khi hủy đơn.',1;
      UPDATE dbo.DON_HANG SET TrangThaiDonHang='DaHuy' WHERE MaDonHang=@maDH;`),{maDH});
    res.json({data:{MaDonHang:maDH}});
  });
  router.post('/hoa-don/:maHD/phat-hanh-lai',async(req,res)=>{
    const {maHD}=req.params;const {maNV,lyDo}=req.body??{};
    if(!id(maHD)||!id(maNV)||!text(lyDo,2000)||!lyDo.trim())return invalid(res);
    const newId=dbId('HD_');
    const [row]=await query(atomic(`
      IF NOT EXISTS(SELECT 1 FROM dbo.THU_NGAN t JOIN dbo.NHAN_VIEN n ON n.MaNV=t.MaNV
        WHERE t.MaNV=@maNV AND t.DuocHuyHoaDon=1 AND n.TrangThaiLamViec='DangLam') THROW 51454,N'Thu ngân thiếu quyền hủy hóa đơn.',1;
      DECLARE @tt varchar(30),@created datetime2(0),@stamp datetime2(0)=${vnNow};
      SELECT @tt=MaThanhToan,@created=ThoiGianLap FROM dbo.HOA_DON WITH(UPDLOCK,HOLDLOCK) WHERE MaHoaDon=@maHD AND TrangThaiHoaDon='HieuLuc';
      IF @tt IS NULL THROW 51451,N'Hóa đơn đã hủy hoặc không tồn tại.',1;
      SET @stamp=CASE WHEN @stamp<@created THEN @created ELSE @stamp END;
      UPDATE dbo.HOA_DON SET TrangThaiHoaDon='DaHuy',LyDoHuy=@lyDo,ThoiGianHuy=@stamp WHERE MaHoaDon=@maHD;
      INSERT dbo.HOA_DON(MaHoaDon,ThoiGianLap,TrangThaiHoaDon,MaThanhToan) VALUES(@newId,@stamp,'HieuLuc',@tt);
      SELECT @newId AS MaHoaDon;`),{maHD,maNV,lyDo:lyDo.trim(),newId});
    res.status(201).json({data:row});
  });
  router.post('/don-hang/:maDH/danh-gia',async(req,res)=>{
    const {maDH}=req.params;const {diem,noiDung=null,maQuanLy=null,phanHoi=null}=req.body??{};
    if(!id(maDH)||!integer(diem,1,5)||noiDung!==null&&!text(noiDung,2000)
      ||(maQuanLy!==null||phanHoi!==null)&&(!id(maQuanLy)||!text(phanHoi,2000)||!phanHoi.trim()))return invalid(res);
    const [row]=await query(atomic(`
      IF NOT EXISTS(SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiDonHang='DaThanhToan')
        THROW 51451,N'Chỉ đánh giá đơn đã thanh toán.',1;
      IF @maQuanLy IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.QUAN_LY q JOIN dbo.NHAN_VIEN n ON n.MaNV=q.MaNV
        WHERE q.MaNV=@maQuanLy AND n.TrangThaiLamViec='DangLam') THROW 51454,N'Cần quản lý đang làm để phản hồi.',1;
      DECLARE @stamp datetime2(0)=${vnNow};
      DECLARE @existing varchar(30);
      SELECT @existing=MaDanhGia FROM dbo.DANH_GIA WITH(UPDLOCK,HOLDLOCK) WHERE MaDonHang=@maDH;
      IF @existing IS NULL
        INSERT dbo.DANH_GIA(MaDanhGia,DiemDanhGia,NoiDung,ThoiDiemDanhGia,MaDonHang,MaNVQuanLyPhanHoi,PhanHoiQuanLy,ThoiDiemPhanHoi)
        VALUES(@code,@diem,@noiDung,@stamp,@maDH,@maQuanLy,@phanHoi,CASE WHEN @maQuanLy IS NOT NULL THEN @stamp END);
      ELSE IF @maQuanLy IS NOT NULL
      BEGIN
        UPDATE dbo.DANH_GIA SET MaNVQuanLyPhanHoi=@maQuanLy,PhanHoiQuanLy=@phanHoi,ThoiDiemPhanHoi=@stamp
          WHERE MaDanhGia=@existing AND ThoiDiemPhanHoi IS NULL;
        IF @@ROWCOUNT=0 THROW 51451,N'Đánh giá này đã được phản hồi.',1;
      END
      ELSE THROW 51451,N'Đơn này đã có đánh giá.',1;
      SELECT COALESCE(@existing,@code) AS MaDanhGia;`),
      {maDH,diem,noiDung,maQuanLy,phanHoi,code:dbId('DG_')});
    res.status(201).json({data:row});
  });
  return router;
}

const checkout=`
  DECLARE @state varchar(30),@customer varchar(30),@stamp datetime2(0)=${vnNow};
  SELECT @state=TrangThaiDonHang,@customer=MaKH FROM dbo.DON_HANG WITH(UPDLOCK,HOLDLOCK) WHERE MaDonHang=@maDH;
  IF @state='DaThanhToan'
  BEGIN
    SELECT t.MaThanhToan,t.SoTienThanhToan,h.MaHoaDon
    FROM dbo.THANH_TOAN t JOIN dbo.HOA_DON h ON h.MaThanhToan=t.MaThanhToan AND h.TrangThaiHoaDon='HieuLuc'
    WHERE t.MaDonHang=@maDH;
    COMMIT; RETURN;
  END;
  IF ISNULL(@state,'')<>'DangPhucVu' THROW 51451,N'Đơn không còn mở.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.THU_NGAN t JOIN dbo.NHAN_VIEN n ON n.MaNV=t.MaNV
    WHERE t.MaNV=@maNV AND n.TrangThaiLamViec='DangLam') THROW 51454,N'Chọn thu ngân đang làm.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH) THROW 51454,N'Cần thêm món trước khi thanh toán.',1;
  DECLARE @override TABLE(STT int,MaHangHoa varchar(30),DinhLuong decimal(18,6),PRIMARY KEY(STT,MaHangHoa));
  INSERT @override SELECT stt,maHangHoa,dinhLuong FROM OPENJSON(@custom)
    WITH(stt int,maHangHoa varchar(30),dinhLuong decimal(18,6));
  IF EXISTS(SELECT 1 FROM @override x WHERE NOT EXISTS(
    SELECT 1 FROM dbo.CHI_TIET_DON_HANG d JOIN dbo.CHI_TIET_CONG_THUC r ON r.MaCongThuc=d.MaCongThucApDung
    WHERE d.MaDonHang=@maDH AND d.STT=x.STT AND r.MaHangHoa=x.MaHangHoa AND r.LoaiDinhLuong='CoTheThayDoi'))
    THROW 51460,N'Chỉ thay định lượng linh hoạt của dòng món trong đơn.',1;
  INSERT dbo.TIEU_HAO_DON_HANG(MaCongThuc,DinhLuongApDung,SoLuongMonApDung,SoLuongTieuHao,DonViTinhApDung,MaDonHang,STTDong,MaHangHoa)
    SELECT d.MaCongThucApDung,COALESCE(x.DinhLuong,r.DinhLuongCoSo),d.SoLuong,
      ROUND(COALESCE(x.DinhLuong,r.DinhLuongCoSo)*d.SoLuong,6),h.DonViTinh,@maDH,d.STT,r.MaHangHoa
    FROM dbo.CHI_TIET_DON_HANG d JOIN dbo.CHI_TIET_CONG_THUC r ON r.MaCongThuc=d.MaCongThucApDung
    JOIN dbo.HANG_HOA h ON h.MaHangHoa=r.MaHangHoa LEFT JOIN @override x ON x.STT=d.STT AND x.MaHangHoa=r.MaHangHoa
    WHERE d.MaDonHang=@maDH;
  IF EXISTS(SELECT 1 FROM dbo.CHI_TIET_DON_HANG d WHERE d.MaDonHang=@maDH AND NOT EXISTS(
    SELECT 1 FROM dbo.TIEU_HAO_DON_HANG t WHERE t.MaDonHang=d.MaDonHang AND t.STTDong=d.STT))
    THROW 51457,N'Một dòng món chưa có nguyên liệu.',1;
  IF EXISTS(SELECT 1 FROM dbo.TIEU_HAO_DON_HANG WHERE MaDonHang=@maDH AND SoLuongTieuHao>0)
  BEGIN
    INSERT dbo.PHIEU_KHO(MaPhieuKho,LoaiPhieu,ThoiDiemLap,TrangThaiPhieu,MaDonHang,NguonTao)
      VALUES(@pk,'XuatBan',@stamp,'Nhap',@maDH,'HeThong');
    INSERT dbo.CHI_TIET_PHIEU_KHO(MaPhieuKho,STT,MaHangHoa,BienDongSoLuong)
      SELECT @pk, ROW_NUMBER() OVER(ORDER BY MaHangHoa), MaHangHoa,-SUM(SoLuongTieuHao)
      FROM dbo.TIEU_HAO_DON_HANG WHERE MaDonHang=@maDH GROUP BY MaHangHoa HAVING SUM(SoLuongTieuHao)>0;
    UPDATE dbo.PHIEU_KHO SET ThoiDiemGhiSo=@stamp,TrangThaiPhieu='DaGhiSo' WHERE MaPhieuKho=@pk;
  END;
  DECLARE @subtotal decimal(28,2),@discount decimal(28,2),@due decimal(28,2),@redeem decimal(28,2)=0,@earn int=0,
    @balance int,@policy varchar(30),@pRate decimal(18,2),@pValue decimal(18,2),@maxRate decimal(5,4);
  SELECT @subtotal=SUM(SoLuong*DonGiaTaiThoiDiemBan) FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH;
  SELECT @discount=COALESCE(SUM(SoTienGiam),0) FROM dbo.AP_DUNG_KM WHERE MaDonHang=@maDH AND TrangThaiApDung='DaXacNhan';
  SET @due=CASE WHEN @discount>@subtotal THEN 0 ELSE @subtotal-@discount END;
  IF @customer IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiUuDai='DaXacNhan')
  BEGIN
    SELECT @balance=DiemHienCo FROM dbo.KHACH_HANG WITH(UPDLOCK,HOLDLOCK) WHERE MaKH=@customer;
    SELECT @policy=MaChinhSachDiem,@pRate=SoDongMoiDiemCong,@pValue=GiaTriVNDMoiDiemDoi,@maxRate=TyLeSuDungToiDa
      FROM dbo.CHINH_SACH_DIEM WHERE TrangThai='KichHoat' AND TuNgay<=@stamp AND @stamp<DenNgay;
  END;
  IF @diemSuDung>0
  BEGIN
    IF @policy IS NULL OR @diemSuDung>ISNULL(@balance,0) OR @diemSuDung*@pValue>FLOOR(@due*@maxRate)
      THROW 51454,N'Điểm vượt số dư hoặc mức áp dụng của chính sách.',1;
    SET @redeem=@diemSuDung*@pValue;
    SET @due=@due-@redeem;
  END;
  IF @policy IS NOT NULL
  BEGIN
    SET @earn=CONVERT(int,FLOOR(@due/@pRate));
    UPDATE dbo.KHACH_HANG SET DiemHienCo=DiemHienCo-@diemSuDung+@earn WHERE MaKH=@customer;
  END;
  INSERT dbo.THANH_TOAN(MaThanhToan,ThoiGianThanhToan,PhuongThuc,SoTienThanhToan,MaDonHang,MaNVThuNgan)
    VALUES(@tt,@stamp,CASE WHEN @due=0 THEN 'KhongThuTien' ELSE @phuongThuc END,@due,@maDH,@maNV);
  INSERT dbo.HOA_DON(MaHoaDon,ThoiGianLap,TrangThaiHoaDon,MaThanhToan) VALUES(@hd,@stamp,'HieuLuc',@tt);
  UPDATE dbo.AP_DUNG_KM SET TrangThaiApDung='DaChot' WHERE MaDonHang=@maDH AND TrangThaiApDung='DaXacNhan';
  UPDATE dbo.DON_HANG SET TrangThaiDonHang='DaThanhToan',MaChinhSachDiem=@policy,SoDongMoiDiemCongApDung=@pRate,
    TyLeSuDungDiemToiDaApDung=@maxRate,DiemSuDung=@diemSuDung,DiemDuocCong=@earn,GiaTriDoiDiemApDung=@redeem,
    TrangThaiUuDai=CASE WHEN TrangThaiUuDai='DaXacNhan' THEN 'DaChot' ELSE TrangThaiUuDai END WHERE MaDonHang=@maDH;
  SELECT @tt AS MaThanhToan,@hd AS MaHoaDon,@due AS SoTienThanhToan;
`;
