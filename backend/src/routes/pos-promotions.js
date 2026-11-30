import { atomic,id,integer,invalid,vnNow } from '../utils/level2-http.js';

const sql=`
  IF EXISTS(SELECT 1 FROM dbo.DON_HANG WHERE MaDonHang=@maDH AND TrangThaiUuDai='DaXacNhan')
    THROW 51454,N'Hủy xác nhận cũ trước khi áp dụng khuyến mại khác.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.THU_NGAN t JOIN dbo.NHAN_VIEN n ON n.MaNV=t.MaNV
    WHERE t.MaNV=@maNV AND n.TrangThaiLamViec='DangLam') THROW 51454,N'Cần thu ngân đang làm để xác nhận.',1;
  DECLARE @stamp datetime2(0)=${vnNow},@kind varchar(30),@reward varchar(30),@member bit,@customer varchar(30),
    @budget decimal(28,2),@used decimal(28,2),@maxUses int,@threshold decimal(18,2),@minimum int,
    @value decimal(18,2),@cap decimal(18,2),@maxItems int,@buy varchar(30),@buySize varchar(2),@gift varchar(30),@giftSize varchar(2),
    @subtotal decimal(28,2),@units bigint=0,@giftLimit bigint=2147483647,@repeat bit=1,@combo bit=0;
  SELECT @customer=MaKH FROM dbo.DON_HANG WHERE MaDonHang=@maDH;
  SELECT @kind=k.HinhThuc,@member=k.ChiApDungThanhVien,@budget=k.NganSachToiDa,@maxUses=k.SoLanToiDaMoiKhach
    FROM dbo.KHUYEN_MAI k WITH(UPDLOCK,HOLDLOCK)
    WHERE MaKM=@maKM AND KichHoat=1 AND BatDau<=@stamp AND @stamp<KetThuc;
  SELECT @reward=KieuUuDai,@threshold=NguongTienDon,@minimum=SoLuongMuaToiThieu,@value=GiaTriUuDai,@cap=TienGiamToiDa,
    @maxItems=SoLuongUuDaiToiDa,@buy=MaMonMua,@buySize=MaSizeMua,@gift=MaMonNhan,@giftSize=MaSizeNhan
  FROM dbo.DIEU_KIEN_KM WHERE MaKM=@maKM AND STTDieuKien=@stt;
  IF @kind IS NULL OR @reward IS NULL OR @member=1 AND @customer IS NULL OR @maxUses IS NOT NULL AND @customer IS NULL
    THROW 51454,N'Khuyến mại chưa hiệu lực hoặc yêu cầu chọn khách hàng.',1;
  IF @maxUses IS NOT NULL AND (
    SELECT COUNT(DISTINCT a.MaDonHang) FROM dbo.AP_DUNG_KM a JOIN dbo.DON_HANG d ON d.MaDonHang=a.MaDonHang
    WHERE a.MaKM=@maKM AND d.MaKH=@customer AND a.TrangThaiApDung IN('DaXacNhan','DaChot')
  )>=@maxUses THROW 51454,N'Khách hàng đã dùng hết lượt khuyến mại.',1;
  SELECT @subtotal=SUM(SoLuong*DonGiaTaiThoiDiemBan) FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH AND LoaiDong<>'TangKM';
  IF @subtotal IS NULL OR @subtotal<@threshold THROW 51454,N'Giá trị đơn chưa đủ điều kiện.',1;
  IF EXISTS(SELECT 1 FROM dbo.COMBO WHERE MaKM=@maKM)
  BEGIN
    SET @combo=1;
    SELECT @buy=MaMonMua,@buySize=MaSizeMua,@gift=MaMonTang,@giftSize=MaSizeTang,@repeat=LapLaiTheoSoLuongMua
      FROM dbo.COMBO WHERE MaKM=@maKM AND DieuKienCombo=(DATEDIFF(day,'19000101',CONVERT(date,@stamp))%7)+1
        AND CONVERT(time(0),@stamp)>=GioBatDau AND CONVERT(time(0),@stamp)<GioKetThuc;
    IF @buy IS NULL THROW 51454,N'Combo chưa áp dụng trong ngày hoặc khung giờ hiện tại.',1;
  END;
  IF @buy IS NOT NULL
  BEGIN
    SELECT @units=COALESCE(SUM(CONVERT(bigint,SoLuong)),0) FROM dbo.CHI_TIET_DON_HANG
    WHERE MaDonHang=@maDH AND MaMon=@buy AND MaSizeChon=@buySize AND LoaiDong='Mua';
    IF @units<@minimum THROW 51454,N'Số lượng món mua chưa đạt điều kiện.',1;
  END;
  IF @kind='MuaTang' AND @buy IS NOT NULL
  BEGIN
    SET @giftLimit=@units/NULLIF(@minimum,0);
    IF @repeat=0 AND @giftLimit>1 SET @giftLimit=1;
  END;
  IF @maxItems IS NOT NULL AND @giftLimit>@maxItems SET @giftLimit=@maxItems;

  DECLARE @benefit TABLE(STT int NULL,Qty int NOT NULL,Amount decimal(18,2) NOT NULL);
  IF @kind='GiamDon'
  BEGIN
    DECLARE @amount decimal(28,2)=CASE WHEN @reward='GiamPhanTram' THEN FLOOR(@subtotal*@value/100) ELSE @value END;
    IF @cap IS NOT NULL AND @amount>@cap SET @amount=@cap;
    INSERT @benefit VALUES(NULL,0,CASE WHEN @amount>@subtotal THEN @subtotal ELSE @amount END);
  END ELSE IF @kind='MuaTang' BEGIN
    DECLARE @giftCT varchar(30), @giftName nvarchar(200), @giftPrice decimal(18,2), @giftSTT int;
    SELECT @giftCT=c.MaCongThuc,@giftName=m.TenMon,@giftPrice=s.GiaBan
      FROM dbo.MON m JOIN dbo.SIZE_MON s ON s.MaMon=m.MaMon
      JOIN dbo.CONG_THUC c ON c.MaMon=s.MaMon AND c.MaSize=s.MaSize
      WHERE m.MaMon=@gift AND s.MaSize=@giftSize AND m.LoaiMon='DoUong' AND m.TrangThaiKinhDoanh='DangBan'
        AND s.TrangThaiSize='DangBan' AND c.TrangThai='KichHoat' AND c.TuLuc<=@stamp AND @stamp<c.DenLuc;
    IF @giftCT IS NULL THROW 51457,N'Món tặng chưa bán hoặc chưa có công thức hiệu lực.',1;
    IF @buy IS NULL AND @maxItems IS NULL SET @giftLimit=1;
    IF @giftLimit IS NULL OR @giftLimit NOT BETWEEN 1 AND 10000 THROW 51454,N'Số phần tặng không hợp lệ.',1;
    SELECT @giftSTT=STTDongKeTiep FROM dbo.DON_HANG WHERE MaDonHang=@maDH;
    UPDATE dbo.DON_HANG SET STTDongKeTiep=STTDongKeTiep+1 WHERE MaDonHang=@maDH;
    INSERT dbo.CHI_TIET_DON_HANG(STT,SoLuong,DonGiaTaiThoiDiemBan,TenMonTaiThoiDiemBan,MaCongThucApDung,
      MaSizeChon,LoaiDong,MaDonHang,MaMon)
    VALUES (@giftSTT,@giftLimit,@giftPrice,@giftName,@giftCT,@giftSize,'TangKM',@maDH,@gift);
    INSERT @benefit VALUES (@giftSTT,@giftLimit,@giftPrice*@giftLimit);
  END ELSE BEGIN
    ;WITH qualifying AS (
      SELECT STT,SoLuong,DonGiaTaiThoiDiemBan AS Price,
        SUM(CONVERT(bigint,SoLuong)) OVER (ORDER BY STT ROWS UNBOUNDED PRECEDING)-SoLuong AS BeforeQty
      FROM dbo.CHI_TIET_DON_HANG WHERE MaDonHang=@maDH AND MaMon=@gift AND MaSizeChon=@giftSize AND LoaiDong='Mua'
    ), discounted AS (
      SELECT STT,Price,CONVERT(int,CASE WHEN @giftLimit-BeforeQty<SoLuong THEN @giftLimit-BeforeQty ELSE SoLuong END) AS Qty
      FROM qualifying WHERE BeforeQty<@giftLimit
    )
    INSERT @benefit
    SELECT STT,Qty,CASE WHEN @reward='TangMon' THEN Qty*Price
      WHEN @reward='GiamPhanTram' THEN FLOOR(Qty*Price*@value/100)
      WHEN @reward='DongGia' THEN Qty*CASE WHEN Price>@value THEN Price-@value ELSE 0 END
      ELSE Qty*CASE WHEN Price>@value THEN @value ELSE Price END END
    FROM discounted;
    IF NOT EXISTS(SELECT 1 FROM @benefit) THROW 51454,N'Thêm đủ món nhận ưu đãi vào đơn.',1;
    IF @cap IS NOT NULL
    BEGIN
      ;WITH totals AS (SELECT STT,SUM(Amount) OVER(ORDER BY STT ROWS UNBOUNDED PRECEDING)-Amount BeforeAmount FROM @benefit)
      UPDATE b SET Amount=CASE WHEN t.BeforeAmount>=@cap THEN 0 ELSE @cap-t.BeforeAmount END
        FROM @benefit b JOIN totals t ON t.STT=b.STT WHERE b.Amount+t.BeforeAmount>@cap;
    END;
  END;
  DECLARE @discount decimal(28,2)=(SELECT SUM(Amount) FROM @benefit);
  IF @discount<=0 AND @kind<>'MuaTang' THROW 51454,N'Đơn này không phát sinh số tiền ưu đãi.',1;
  SELECT @used=COALESCE(SUM(SoTienGiam),0) FROM dbo.AP_DUNG_KM
    WHERE MaKM=@maKM AND TrangThaiApDung IN('DaXacNhan','DaChot');
  IF @budget IS NOT NULL AND @used+@discount>@budget THROW 51454,N'Ngân sách khuyến mại không đủ.',1;
  DECLARE @next int=(SELECT ISNULL(MAX(STTApDung),0) FROM dbo.AP_DUNG_KM WHERE MaDonHang=@maDH);
  INSERT dbo.AP_DUNG_KM(STTApDung,SoLuongHuongUuDai,SoTienGiam,NoiDungApDung,ThoiDiemApDung,LoaiApDung,TrangThaiApDung,
     STTDongLucXacNhan,MaDonHang,MaKM,STTDieuKien,STTDong)
    SELECT @next+ROW_NUMBER() OVER (ORDER BY STT),Qty,Amount,N'Khuyến mại '+@maKM,@stamp,
    CASE WHEN STT IS NULL THEN 'ToanDon' ELSE 'DongMon' END,'DaXacNhan',STT,@maDH,@maKM,@stt,STT FROM @benefit;
  UPDATE dbo.DON_HANG SET TrangThaiUuDai='DaXacNhan',MaKMChot=@maKM,STTDieuKienChot=@stt,
    ThoiDiemXacNhanKM=@stamp,MaNVXacNhanKM=@maNV WHERE MaDonHang=@maDH;
  SELECT @discount AS SoTienGiam;
`;
export function promotionRoutes(router,query,openOrder){
  const url='/don-hang/:maDH/xac-nhan-km';
  router.post(url,async(req,res)=>{
    const {maDH}=req.params;const {maKM,maNV,stt}=req.body??{};
    if(!id(maDH)||!id(maKM)||!id(maNV)||!integer(stt,1))return invalid(res);
    const [row]=await query(atomic(openOrder+sql),{maDH,maKM,maNV,stt});
    res.json({data:row});
  });
  async function cancelPromotion(req,res) {
    const {maDH}=req.params;const {maNV,lyDo}=req.body??{};
    if(!id(maDH)||!id(maNV)||typeof lyDo!=='string'||!lyDo.trim()||lyDo.length>2000)return invalid(res);
    await query(atomic(openOrder+`
      IF NOT EXISTS(SELECT 1 FROM dbo.QUAN_LY q JOIN dbo.NHAN_VIEN n ON n.MaNV=q.MaNV
        WHERE q.MaNV=@maNV AND n.TrangThaiLamViec='DangLam') THROW 51454,N'Cần quản lý đang làm và lý do hủy xác nhận.',1;
      DECLARE @gifts TABLE(STT int PRIMARY KEY);
      INSERT @gifts
        SELECT DISTINCT l.STT FROM dbo.AP_DUNG_KM a JOIN dbo.CHI_TIET_DON_HANG l ON l.MaDonHang=a.MaDonHang AND l.STT=a.STTDong
        WHERE a.MaDonHang=@maDH AND a.TrangThaiApDung='DaXacNhan' AND l.LoaiDong='TangKM';
      UPDATE dbo.AP_DUNG_KM SET TrangThaiApDung='DaHuy',ThoiDiemHuy=${vnNow},NguoiHuy=@maNV,LyDoHuy=@lyDo,
        STTDong=NULL,STTDongMuaCanCu=NULL WHERE MaDonHang=@maDH AND TrangThaiApDung='DaXacNhan';
      UPDATE dbo.DON_HANG SET TrangThaiUuDai='KhongApDung',MaKMChot=NULL,STTDieuKienChot=NULL,
        ThoiDiemXacNhanKM=NULL,MaNVXacNhanKM=NULL WHERE MaDonHang=@maDH;
      DELETE l FROM dbo.CHI_TIET_DON_HANG l JOIN @gifts g ON g.STT=l.STT WHERE l.MaDonHang=@maDH;
    `),{maDH,maNV,lyDo:lyDo.trim()});
    res.status(204).end();
  }
  router.delete(url,cancelPromotion);
  router.post('/don-hang/:maDH/huy-xac-nhan-km',cancelPromotion);
}
