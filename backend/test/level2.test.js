import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { loadEnv } from '../src/config/load-env.js';
import { createQuery } from '../src/config/sql-server.js';

test('Mức 2 — tra vai trò, đếm lựa chọn và công thức, kho, khách hàng, tích điểm, khuyến mại, lịch ca, POS và báo cáo', async () => {
  const config = loadEnv();
  assert.match(config.db.name, /^BTL2_P3_DEMO(?:_[A-Za-z0-9_]{1,40})?$/, 'Chọn CSDL mẫu BTL2_P3_DEMO.');
  const origin = 'http://127.0.0.1:' + config.appPort;
  const query = createQuery();
  try {
    await assert.rejects(fetch(origin + '/api/health'));
  } catch (error) {
    if (error.code === 'ERR_ASSERTION') throw new Error('Chọn cổng APP_PORT chưa được sử dụng.');
    throw error;
  }
  let finished = false;
  const backend = import('../src/server.js').finally(() => { finished = true; });
  const maCongThuc = 'L2_' + randomBytes(8).toString('hex');
  const base = '/api/cong-thuc';
  const detail = base + '/' + maCongThuc;
  let exists = false;
  async function http(method, url, status, body) {
    const response = await fetch(origin + url, {
      method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const payload = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, method + ' ' + url + ' ' + JSON.stringify(payload));
    return payload;
  }
  try {
    for (let i = 0; i < 60; i++) {
      if (finished) throw new Error('Backend không khởi động được.');
      if (await fetch(origin + '/api/health').then(response => response.ok).catch(() => false)) break;
      await delay(100);
    }
    const role = await http('GET', '/api/tham-chieu/nhan-vien-vai-tro', 200);
    assert.equal(role.data.find(row => row.maNV === 'NV01').phucVu, true);
    const counts = await http('GET', '/api/danh-muc-mon/thong-ke', 200);
    assert.ok(counts.data.some(row => row.maDanhMuc === 'DM_TRA' && /^\d+$/.test(row.soLuaChon)));
    const goods = await http('GET', base + '/nguyen-lieu', 200);
    assert.ok(!goods.data.some(row => row.MaHangHoa === 'HH_CONGCU'));

    const recipe = { maCongThuc, maMon: 'TRA_CHANH', maSize: 'S', tuLuc: '2099-08-01T08:00', denLuc: '2099-08-02T08:00' };
    await http('POST', base, 201, recipe);
    exists = true;
    const activate = { trangThai: 'KichHoat' };
    assert.equal((await http('PATCH', detail + '/trang-thai', 422, activate)).error.code, 51412);
    const ingredient = { maHangHoa: 'HH_CONGCU', dinhLuong: '0.125', loaiDinhLuong: 'CoDinh' };
    assert.equal((await http('POST', detail + '/nguyen-lieu', 422, ingredient)).error.code, 51414);
    await http('POST', detail + '/nguyen-lieu', 201, { ...ingredient, maHangHoa: 'HH_SUA' });
    await http('PUT', detail + '/nguyen-lieu/HH_SUA', 200, { dinhLuong: '0.500001', loaiDinhLuong: 'CoTheThayDoi' });
    await http('PATCH', detail + '/trang-thai', 200, activate);
    const versions = await http('GET', base + '?maMon=TRA_CHANH&maSize=S', 200);
    const saved = versions.data.find(row => row.MaCongThuc === maCongThuc);
    assert.equal(saved.TrangThai, 'KichHoat');
    assert.equal(saved.ingredients[0].DinhLuongCoSo, '0.500001');
    await http('PATCH', detail + '/trang-thai', 200, { trangThai: 'Ngung' });
    await http('DELETE', detail + '/nguyen-lieu/HH_SUA', 204);
    if (config.db.name.startsWith('BTL2_P3_DEMO_L2_VERIFY_')) {
      const stock = '/api/kho';
      const goodsPath = stock + '/hang-hoa';
      const voucherPath = stock + '/phieu-kho';
      const wh = 'WH_' + randomBytes(8).toString('hex');
      const pk = 'PK_' + randomBytes(8).toString('hex');
      const phieu = voucherPath + '/' + pk;
      const good = { maHangHoa: wh, tenHangHoa: 'Hàng kiểm tra', loaiHang: 'NguyenLieu', donViTinh: 'kg',
        trangThaiSuDung: 'DangSuDung', tonToiThieu: '1', tonToiDa: '4' };
      const readGood = async () => (await http('GET', goodsPath, 200)).data.find(row => row.MaHangHoa === wh);
      await http('POST', goodsPath, 201, good);
      await http('PUT', goodsPath + '/' + wh, 200, { ...good, viTri:'Kệ 2' });
      assert.equal((await readGood()).MucTon,'Low');
      const fields = { maPhieuKho: pk, loaiPhieu:'XuatHuy', nguoiLap:'NVKHO', lines: [{ maHangHoa: wh, soLuong:'1' }] };
      await http('POST', voucherPath, 201, fields);
      const detailBefore = await http('GET', phieu, 200);
      assert.equal(detailBefore.data.lines[0].BienDongSoLuong,'-1.000000');
      await http('POST', phieu + '/ghi-so', 409, { nguoiDuyet:'NVKHO' });
      const insufficient = await http('POST', phieu + '/ghi-so',409,{ nguoiDuyet:'QL01' });
      assert.equal(insufficient.error.code,51428);
      await http('PUT', phieu, 200, { ...fields, loaiPhieu:'NhapHang', lines: [{ maHangHoa:wh, soLuong:'3.25', donGiaNhap:'12300.25' }] });
      await http('POST', phieu + '/ghi-so',200,{ nguoiDuyet:'QL01' });
      await http('PATCH', phieu + '/huy',409);
      const card = await http('GET', goodsPath + '/' + wh + '/the-kho', 200);
      assert.equal(card.data[0].TonCuoi,'3.250000');
      assert.equal((await readGood()).Ton,'3.250000');
      const checkCode=pk+'_K';
      await http('POST',voucherPath,201,{...fields,maPhieuKho:checkCode,loaiPhieu:'KiemKe',lines:[{maHangHoa:wh,soLuong:'4.125'}]});
      await http('POST',voucherPath+'/'+checkCode+'/ghi-so',200,{nguoiDuyet:'QL01'});
      const countResult=await http('GET',voucherPath+'/'+checkCode,200);
      assert.equal(countResult.data.lines[0].TonTruocGhiSo,'3.250000');
      assert.equal(countResult.data.lines[0].BienDongSoLuong,'0.875000');
      assert.equal((await readGood()).Ton,'4.125000');
      const kh = 'KH_' + randomBytes(7).toString('hex');
      const phone = '09' + String(Date.now()).slice(-8);
      const cPath = '/api/khach-hang';
      const pPath = '/api/chinh-sach-diem';
      const customer = { maKH: kh, hoTen:'Khách dùng thử', soDienThoai: phone, ngaySinh:'2005-02-28', email:'test@example.test' };
      await http('POST',cPath,201,customer);
      assert.equal((await http('POST',cPath,409,{...customer,maKH:kh+'_2'})).error.code,'DUPLICATE_PHONE');
      await http('PUT',cPath+'/'+kh,200,{...customer,diaChiTinhThanh:'TP. Hồ Chí Minh'});
      assert.ok((await http('GET',cPath,200)).data.some(row=>row.MaKH===kh&&row.DiaChiTinhThanh==='TP. Hồ Chí Minh'));
      assert.deepEqual((await http('GET',cPath+'/'+kh+'/lich-su',200)).data,[]);

      const policy = { maCSD:'CS_' + randomBytes(7).toString('hex'),tuNgay:'2099-10-10T08:00',denNgay:'2099-10-11T17:00',tyLe:'0.50' };
      const second = {...policy, maCSD:policy.maCSD+'_2'};
      await http('POST',pPath,201,policy);
      await http('POST',pPath,201,second);
      await http('PATCH',pPath+'/'+policy.maCSD+'/trang-thai',200,{trangThai:'KichHoat'});
      assert.equal((await http('PATCH',pPath+'/'+second.maCSD+'/trang-thai',409,{trangThai:'KichHoat'})).error.code,51416);
      const savedPolicy = (await http('GET',pPath,200)).data.find(row=>row.MaChinhSachDiem===policy.maCSD);
      assert.equal(savedPolicy.SoDongMoiDiemCong,10000);
      assert.equal(savedPolicy.GiaTriVNDMoiDiemDoi,500);

      const kmPath = '/api/khuyen-mai';
      const analysis = (await http('GET','/api/trigger-mon/mon-phan-tich',200)).data;
      assert.ok(analysis.some(row=>row.MaMon==='TRA_SUA' && row.MaSize==='S' && row.GiaVon>0));
      const km = { maKM:'L2KM_' + randomBytes(5).toString('hex'), tenKM:'Ưu đãi kiểm thử', hinhThuc:'GiamDon',
        nguoiTao:'QL01', batDau:'2026-11-01T00:00', ketThuc:'2030-01-01T00:00', kichHoat:true, nganSachToiDa:10000,
        conditions:[{ nguongTienDon:10000, soLuongMuaToiThieu:0, kieuUuDai:'GiamTien', giaTriUuDai:1000 }] };
      await http('POST',kmPath,201,km);
      await http('POST',kmPath+'/'+km.maKM+'/phien-ban-moi',201,{...km,maKM:km.maKM+'_V2',kichHoat:false});
      const combo = { ...km, maKM:km.maKM+'_C', hinhThuc:'MuaTang', kichHoat:false,
        conditions:[{ nguongTienDon:0, soLuongMuaToiThieu:1, kieuUuDai:'TangMon', giaTriUuDai:0, soLuongUuDaiToiDa:2 }],
        combo:{ maMonMua:'TRA_SUA', maSizeMua:'M', maMonTang:'CF_SUA', maSizeTang:'S',
          dieuKienCombo:5, gioBatDau:'07:00', gioKetThuc:'11:00', lapLai:true } };
      await http('POST',kmPath,201,combo);
      const invalidCombo = { ...combo, maKM:km.maKM+'_BAD', combo:{ ...combo.combo, maMonTang:'BANH_QUY' } };
      assert.equal((await http('POST',kmPath,409,invalidCombo)).error.code,51440);
      const promotions = (await http('GET',kmPath,200)).data;
      assert.equal(promotions.find(p=>p.MaKM===combo.maKM).Combo.MaMonTang,'CF_SUA');

      const staffPath = '/api/nhan-vien';
      assert.ok((await http('GET',staffPath,200)).data.some(row=>row.MaNV==='NV01'));
      const profile = {maNV:'L2NV_'+randomBytes(5).toString('hex'),hoTen:'Nhân viên thử',ngayVaoLam:'2026-11-01',
        trangThai:'DangLam',soGioLam:'8',luongCoSo:'20000',heSoLuong:'1',phucVu:true,thuNgan:false,quanLy:false,
        lienHe:[{loai:'Email',giaTri:randomBytes(8).toString('hex')+'@example.test'}],
        ngaySinh:'2000-05-20',gioiTinh:'Nu',tenNganHang:'Ngân hàng mẫu',diaChiTinhThanh:'TP. Hồ Chí Minh'};
      await http('POST',staffPath,201,profile);
      const updateProfile = {...profile,ngaySinh:null};
      delete updateProfile.tenNganHang;
      await http('PUT',staffPath+'/'+profile.maNV,200,updateProfile);
      const savedStaff = (await http('GET',staffPath,200)).data.find(row=>row.MaNV===profile.maNV);
      assert.equal(savedStaff.NgaySinh,null);
      assert.equal(savedStaff.TenNganHang,profile.tenNganHang);
      const schedule = '/api/lich-ca';
      const maCa = 'L2CA_'+randomBytes(5).toString('hex');
      const s = { maCa, ngayLam:'2099-10-13', gioBatDau:'08:00', gioKetThuc:'12:00' };
      await http('POST',schedule+'/ca-lam',201,{shifts:[s,{...s,maCa:maCa+'_2',gioBatDau:'11:00',gioKetThuc:'15:00'}]});
      await http('POST',schedule+'/lam-viec',201,{rows:[{maCa,maNV:'NV01'}]});
      assert.equal((await http('POST',schedule+'/lam-viec',409,{maCa:maCa+'_2',maNV:'NV01'})).error.code,51402);
      for (const maBan of ['B01','B02']) await http('POST',schedule+'/phan-cong',201,{maCa,maNV:'NV01',maBan});
      const tableId = 'L2BAN_'+randomBytes(5).toString('hex');
      await http('POST','/api/ban',201,{maBan:tableId,tenBan:'Bàn test',trangThaiHoatDong:'HoatDong',soGhe:4});
      assert.equal((await http('POST',schedule+'/phan-cong',409,{maCa,maNV:'NV01',maBan:tableId})).error.code,51405);
      const scheduleData = (await http('GET',schedule+'/tuan?tuNgay=2099-10-13&denNgay=2099-10-19',200)).data;
      assert.ok(scheduleData.assignments.some(row=>row.MaCa===maCa && row.MaBan==='B02'));

      const pos = '/api/pos';
      const day = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
      const reports = '/api/bao-cao';
      const interval = '?tuNgay='+day+'&denNgay='+day;
      const before = (await http('GET',reports+'/cuoi-ngay'+interval,200)).data.daily[0];
      await http('POST',pos+'/ban/'+tableId+'/phan-cong-hom-nay',201,{maNV:'NV01'});
      assert.equal((await http('GET',pos+'/ban/'+tableId+'/phan-cong-kha-dung',200)).data[0].MaNV,'NV01');
      const created = await http('POST',pos+'/don-hang',201,{maBan:tableId,maNV:'NV01',maKH:'KH01',soKhach:2});
      const maDH = created.data.MaDonHang;
      const orderPath = pos+'/don-hang/'+maDH;
      await http('PATCH',orderPath,200,{soKhach:3});
      const line = (await http('POST',orderPath+'/dong-mon',201,{maMon:'TRA_SUA',maSize:'S',soLuong:1})).data.STT;
      const topping = (await http('POST',orderPath+'/dong-mon',201,{maMon:'TP_TRANCHAU',maSize:'TC',soLuong:1,sttCha:line})).data.STT;
      await http('PATCH',orderPath+'/dong-mon/'+line,200,{soLuong:2,ghiChu:'Ít đường'});
      let state = (await http('GET',orderPath,200)).data;
      assert.equal(state.lines.find(row=>row.STT===topping).SoLuong,2);
      assert.ok(state.variableDoses.some(row=>row.STT===line&&row.MaHangHoa==='HH_DUONG'));
      const subtotal = state.lines.reduce((sum,row)=>sum+row.SoLuong*row.DonGiaTaiThoiDiemBan,0);
      assert.equal(state.SoKhach,3);
      const gift = {...combo,maKM:km.maKM+'_GIFT',combo:null,kichHoat:true,
        conditions:[{...combo.conditions[0],maMonMua:'TRA_SUA',maSizeMua:'S',maMonNhan:'CF_SUA',maSizeNhan:'S'}],
        nganSachToiDa:null};
      await http('POST',kmPath,201,gift);
      await http('POST',orderPath+'/xac-nhan-km',200,{maKM:gift.maKM,maNV:'NV02',stt:1});
      assert.ok((await http('GET',orderPath,200)).data.lines.some(row=>row.LoaiDong==='TangKM'));
      await http('POST',orderPath+'/huy-xac-nhan-km',204,{maNV:'QL01',lyDo:'Kiểm tra hủy quà'});
      assert.ok(!(await http('GET',orderPath,200)).data.lines.some(row=>row.LoaiDong==='TangKM'));
      assert.equal((await http('GET',kmPath+'/'+gift.maKM+'/lich-su-ap-dung',200)).data[0].TrangThaiApDung,'DaHuy');
      await http('POST',orderPath+'/xac-nhan-km',200,{maKM:km.maKM,maNV:'NV02',stt:1});
      const paid = (await http('POST',orderPath+'/thanh-toan',200,{maNV:'NV02',phuongThuc:'TienMat',
        doses:[{stt:line,maHangHoa:'HH_DUONG',dinhLuong:'0'}]})).data;
      assert.equal(Number(paid.SoTienThanhToan),subtotal-1000);
      state = (await http('GET',orderPath,200)).data;
      assert.equal(state.TrangThaiDonHang,'DaThanhToan');
      assert.equal(state.DiemDuocCong,0);
      assert.equal(state.invoices.length,1);
      assert.equal(state.offers.find(row=>row.MaKM===km.maKM).TrangThaiApDung,'DaChot');
      const [stockEvidence] = await query(`SELECT
        (SELECT COUNT(*) FROM dbo.TIEU_HAO_DON_HANG WHERE MaDonHang=@maDH) consumption,
        (SELECT COUNT(*) FROM dbo.PHIEU_KHO WHERE MaDonHang=@maDH AND LoaiPhieu='XuatBan' AND TrangThaiPhieu='DaGhiSo') vouchers,
        (SELECT DinhLuongApDung FROM dbo.TIEU_HAO_DON_HANG WHERE MaDonHang=@maDH AND MaHangHoa='HH_DUONG') sugar,
        (SELECT DiemHienCo FROM dbo.KHACH_HANG WHERE MaKH='KH01') points`,{maDH});
      assert.ok(stockEvidence.consumption>=4);
      assert.equal(stockEvidence.vouchers,1);
      assert.equal(stockEvidence.sugar,0);
      assert.equal(stockEvidence.points,state.DiemDuocCong);
      await http('POST',pos+'/hoa-don/'+paid.MaHoaDon+'/phat-hanh-lai',201,{maNV:'NV02',lyDo:'Kiểm tra phát hành lại'});
      const reviews = '/api/danh-gia';
      const createdReview = (await http('POST',reviews+'/don-hang',201,{maDH,diem:5,noiDung:'Thử đánh giá'})).data.MaDanhGia;
      assert.ok((await http('GET',reviews+'/don-hang?phanHoi=pending',200)).data.some(row=>row.MaDanhGia===createdReview));
      await http('PATCH',reviews+'/don-hang/'+createdReview+'/phan-hoi',200,{maQuanLy:'QL01',phanHoi:'Cảm ơn'});
      state = (await http('GET',orderPath,200)).data;
      assert.deepEqual(state.invoices.map(row=>row.TrangThaiHoaDon).sort(),['DaHuy','HieuLuc']);
      assert.equal(state.reviews[0].PhanHoiQuanLy,'Cảm ơn');
      const receiptReview = state.reviews[0].MaDanhGia;
      assert.ok((await http('GET',reviews+'/don-hang?sao=5&phanHoi=answered',200)).data.some(row=>row.MaDanhGia===receiptReview));
      await http('POST',reviews+'/don-hang',409,{maDH,diem:5});
      await http('PATCH',reviews+'/don-hang/'+receiptReview+'/phan-hoi',409,{maQuanLy:'QL01',phanHoi:'Lần hai'});
      await http('POST',orderPath+'/danh-gia',409,{diem:5,maQuanLy:'QL01',phanHoi:'Lần hai qua POS'});
      const reviewStaff = (await http('GET',reviews+'/don-hang/'+maDH+'/nhan-vien-du-dieu-kien',200)).data;
      assert.deepEqual(reviewStaff.map(row=>row.MaNV),['NV01']);
      await http('POST',reviews+'/nhan-vien',409,{maDH,maNV:'NV02',sao:5,kenh:'QR'});
      await http('POST',reviews+'/nhan-vien',201,{maDH,maNV:'NV01',sao:4,kenh:'QR',nhanXet:'Phục vụ nhanh'});
      await http('POST',reviews+'/nhan-vien',409,{maDH,maNV:'NV01',sao:4,kenh:'QR'});
      const staffRatings = (await http('GET',reviews+'/nhan-vien?maNV=NV01&sao=4&kenh=QR',200)).data;
      assert.equal(staffRatings.ranking[0].SaoTrungBinh,4);
      assert.equal(staffRatings.reviews[0].MaDonHang,maDH);
      assert.equal((await http('GET',staffPath,200)).data.find(row=>row.MaNV==='NV01').SoLuotDanhGia,1);
      const after = (await http('GET',reports+'/cuoi-ngay'+interval,200)).data;
      assert.equal(Number(after.daily[0].TongTienThucThu)-Number(before.TongTienThucThu),subtotal-1000);
      assert.equal(after.transactions.filter(row=>row.MaDonHang===maDH).length,1);
      const stockReport = (await http('GET',reports+'/bien-dong-kho'+interval+'&maHangHoa=HH_DUONG',200)).data;
      assert.equal(stockReport.length,0);
      assert.ok(after.byMethod.some(row=>row.code==='TienMat'&&Number(row.total)===subtotal-1000));
      assert.ok(after.byCashier.some(row=>row.code==='NV02'&&Number(row.total)===subtotal-1000));
      assert.ok((await http('GET',reports+'/thuc-don',200)).data.categories.length);
      assert.equal(Number((await http('GET',reports+'/tong-quan',200)).data.ThucThuHomNay),Number(after.daily[0].TongTienThucThu));
      assert.equal((await http('PATCH',kmPath+'/'+km.maKM+'/kich-hoat',200,{kichHoat:false})).data.KichHoat,false);


    }

  } finally {
    try {
      if (exists && !finished) await query(`
        SET XACT_ABORT ON; BEGIN TRAN;
        UPDATE dbo.CONG_THUC SET TrangThai='Ngung' WHERE MaCongThuc=@maCongThuc;
        DELETE dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc=@maCongThuc;
        DELETE dbo.CONG_THUC WHERE MaCongThuc=@maCongThuc;
        COMMIT;
      `, { maCongThuc });
    } finally {
      if (!finished) process.emit('SIGINT','SIGINT');
      await backend;
    }
  }
});
