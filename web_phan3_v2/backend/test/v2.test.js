import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { loadEnv } from '../src/config/load-env.js';
import { closeSqlServer, connectSqlServer, getPool, loadSqlDriver } from '../src/config/sql-server.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let pool;
let sql;
let testShift;

async function req(path, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}/api${path}`, options);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function cleanupTestData() {
  if (!pool) return;
  await pool.request().input('testShift', sql.VarChar(30), testShift ?? null).query(`
    DELETE FROM dbo.CHI_TIET_CONG_THUC WHERE MaCongThuc = 'V2_CT_SEMIF';
    DELETE FROM dbo.CONG_THUC WHERE MaCongThuc IN ('V2_CT_SEMIF', 'V2_CT_SEMIF_EMPTY');
    DELETE FROM dbo.PHAN_CONG WHERE MaCa LIKE 'CA_%' AND MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.LAM_VIEC WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.CA_LAM WHERE MaCa = @testShift;
    DELETE FROM dbo.LIEN_HE_NHAN_VIEN WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.PHUC_VU WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.THU_NGAN WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.QUAN_LY WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.NHAN_VIEN WHERE MaNV LIKE 'V2_NV%';
    DELETE FROM dbo.SIZE_MON WHERE MaMon LIKE 'V2_MON%';
    DELETE FROM dbo.MON WHERE MaMon LIKE 'V2_MON%';
    DELETE FROM dbo.DANH_MUC_MON WHERE MaDanhMuc LIKE 'V2_DM%';
  `);
}

before(async () => {
  const config = loadEnv();
  assert.match(config.db.name, /^BTL2_SEMIF_UI_VERIFY_[A-Za-z0-9_]+$/, 'Chọn CSDL thử riêng cho npm test.');
  sql = await loadSqlDriver(config.db.auth);
  pool = await connectSqlServer(config.db);
  await cleanupTestData();

  const app = createApp({ corsOrigins: config.corsOrigins, getPool, sql });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await cleanupTestData();
  if (server) await new Promise((resolve) => server.close(resolve));
  await closeSqlServer();
});

describe('Kiểm thử web_phan3_v2 trên SQL tổng hợp SEMI_F', () => {
  it('GET /api/health kết nối thành công SQL Server', async () => {
    const res = await req('/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.data.database, 'connected');
    assert.equal(res.json.data.databaseName, loadEnv().db.name);
  });

  it('Yêu cầu 1: CRUD Danh mục món qua SP 2.1 và chặn chu trình Trigger 51010', async () => {
    const categories = await req('/danh-muc-mon');
    assert.equal(categories.status, 200);
    assert.equal(categories.json.data.find((row) => row.maDanhMuc === 'DM_TRA').soLuaChon, '5');
    const c1 = await req('/danh-muc-mon', {
      method: 'POST',
      body: { maDanhMuc: 'V2_DM_CHA', tenDanhMuc: 'Nhóm test cha', maDanhMucCha: null },
    });
    assert.equal(c1.status, 201);

    // Trùng mã -> 51007
    const dup = await req('/danh-muc-mon', {
      method: 'POST',
      body: { maDanhMuc: 'V2_DM_CHA', tenDanhMuc: 'Trùng mã', maDanhMucCha: null },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error.code, 51007);

    // Tạo danh mục con
    const c2 = await req('/danh-muc-mon', {
      method: 'POST',
      body: { maDanhMuc: 'V2_DM_CON', tenDanhMuc: 'Nhóm test con', maDanhMucCha: 'V2_DM_CHA' },
    });
    assert.equal(c2.status, 201);

    // Gán cha trỏ về con -> Trigger 51010
    const cycle = await req('/danh-muc-mon/V2_DM_CHA', {
      method: 'PUT',
      body: { tenDanhMuc: 'Nhóm test cha', maDanhMucCha: 'V2_DM_CON' },
    });
    assert.equal(cycle.status, 422);
    assert.equal(cycle.json.error.code, 51010);

    // Chặn xóa cha khi còn con -> 51303
    const delParent = await req('/danh-muc-mon/V2_DM_CHA', { method: 'DELETE' });
    assert.equal(delParent.status, 409);
    assert.equal(delParent.json.error.code, 51303);

    // Xóa con rồi xóa cha thành công
    assert.equal((await req('/danh-muc-mon/V2_DM_CON', { method: 'DELETE' })).status, 204);
    assert.equal((await req('/danh-muc-mon/V2_DM_CHA', { method: 'DELETE' })).status, 204);
  });

  it('Yêu cầu 2: Bánh quy là đồ ăn, chỉ có TC và công thức TC', async () => {
    const list = await req('/mon-va-size');
    assert.equal(list.status, 200);
    const cookie = list.json.data.items.find((m) => m.maMon === 'BANH_QUY');
    assert.ok(cookie);
    assert.equal(cookie.loaiMon, 'DoAn');
    assert.deepEqual(cookie.sizes.map((s) => s.maSize), ['TC']);
    assert.equal(Number(cookie.sizes[0].giaBan), 15000);
    const recipes = await req('/cong-thuc?maMon=BANH_QUY&maSize=TC');
    assert.equal(recipes.status, 200);
    assert.ok(recipes.json.data.some((r) => r.MaCongThuc === 'CT_BANH_QUY_TC'));
    for (const maSize of ['S', 'M', 'L']) {
      const invalid = await req('/mon-va-size/mon/BANH_QUY/size', {
        method: 'POST', body: { maSize, giaBan: 15000, trangThaiSize: 'DangBan' },
      });
      assert.equal(invalid.status, 422);
      assert.equal(invalid.json.error.code, 51213);
    }
  });

  it('Yêu cầu 2: Món & Size kích hoạt Trigger tự sinh size, chặn 51210 / 51212 / 51213', async () => {
    const listRes = await req('/mon-va-size');
    assert.equal(listRes.status, 200);
    const anyCat = listRes.json.data.categories[0].maDanhMuc;

    // Chặn tạo món DangBan -> 51210
    const badCreate = await req('/mon-va-size/mon', {
      method: 'POST',
      body: { maMon: 'V2_MON_BAD', tenMon: 'Sai trạng thái', loaiMon: 'DoUong', maDanhMuc: anyCat, trangThaiKinhDoanh: 'DangBan' },
    });
    assert.equal(badCreate.status, 422);
    assert.equal(badCreate.json.error.code, 51210);

    // Tạo món NgungBan -> tự sinh size S giá 0
    const okCreate = await req('/mon-va-size/mon', {
      method: 'POST',
      body: { maMon: 'V2_MON_1', tenMon: 'Trà test v2', loaiMon: 'DoUong', maDanhMuc: anyCat, trangThaiKinhDoanh: 'NgungBan' },
    });
    assert.equal(okCreate.status, 201);

    // Chặn bật bán khi size S còn NgungBan -> 51212
    const badEnable = await req('/mon-va-size/mon/V2_MON_1/trang-thai', {
      method: 'PATCH',
      body: { trangThaiKinhDoanh: 'DangBan' },
    });
    assert.equal(badEnable.status, 409);
    assert.equal(badEnable.json.error.code, 51212);

    // Chặn thêm size TC cho đồ uống -> 51213
    const badSize = await req('/mon-va-size/mon/V2_MON_1/size', {
      method: 'POST',
      body: { maSize: 'TC', giaBan: 10000, trangThaiSize: 'DangBan' },
    });
    assert.equal(badSize.status, 422);
    assert.equal(badSize.json.error.code, 51213);

    // Bật size S, bật bán món, rồi chặn xóa size đang bán cuối -> 51212
    assert.equal(
      (await req('/mon-va-size/mon/V2_MON_1/size/S', { method: 'PUT', body: { giaBan: 25000, trangThaiSize: 'DangBan' } })).status,
      200,
    );
    assert.equal(
      (await req('/mon-va-size/mon/V2_MON_1/trang-thai', { method: 'PATCH', body: { trangThaiKinhDoanh: 'DangBan' } })).status,
      200,
    );
    const delLast = await req('/mon-va-size/mon/V2_MON_1/size/S', { method: 'DELETE' });
    assert.equal(delLast.status, 409);
    assert.equal(delLast.json.error.code, 51212);

    // Dọn: ngừng bán rồi xóa món
    assert.equal(
      (await req('/mon-va-size/mon/V2_MON_1/trang-thai', { method: 'PATCH', body: { trangThaiKinhDoanh: 'NgungBan' } })).status,
      200,
    );
    assert.equal((await req('/mon-va-size/mon/V2_MON_1', { method: 'DELETE' })).status, 204);
  });

  it('Công thức: gọi thủ tục CRUD, giữ định lượng chính xác và trả đúng mã trigger', async () => {
    const path = '/cong-thuc/V2_CT_SEMIF';
    const lines = path + '/nguyen-lieu';
    const newRecipe = await req('/cong-thuc', {
      method: 'POST',
      body: { maCongThuc: 'V2_CT_SEMIF', maMon: 'TRA_SUA', maSize: 'M', tuLuc: '2099-08-01T08:00', denLuc: '2099-08-02T08:00' },
    });
    assert.equal(newRecipe.status, 201);
    assert.equal((await req('/cong-thuc', {
      method: 'POST',
      body: { maCongThuc: 'V2_CT_SEMIF_EMPTY', maMon: 'TRA_SUA', maSize: 'M', tuLuc: '2026-10-01T08:00', denLuc: '2026-10-02T08:00' },
    })).status, 201);
    const activation = { method: 'PATCH', body: { trangThai: 'KichHoat' } };
    const empty = await req('/cong-thuc/V2_CT_SEMIF_EMPTY/trang-thai', activation);
    assert.equal(empty.status, 422);
    assert.equal(empty.json.error.code, 51412);

    const add = { dinhLuong: '0.000001', loaiDinhLuong: 'CoDinh' };
    const equipment = await req(lines, { method: 'POST', body: { ...add, maHangHoa: 'HH_CONGCU' } });
    assert.equal(equipment.json.error.code, 51414);
    assert.equal((await req(lines, { method: 'POST', body: { ...add, maHangHoa: 'HH_TRA' } })).status, 201);
    const list = async () => (await req('/cong-thuc?maMon=TRA_SUA&maSize=M'))
      .json.data.find((recipe) => recipe.MaCongThuc === 'V2_CT_SEMIF').ingredients;
    assert.equal((await list())[0].DinhLuongCoSo, '0.000001');
    assert.equal((await req(lines + '/HH_TRA', {
      method: 'PUT', body: { dinhLuong: '999999999999.999999', loaiDinhLuong: 'CoTheThayDoi' },
    })).status, 200);
    assert.equal((await list())[0].DinhLuongCoSo, '999999999999.999999');
    const overlap = await req(path + '/trang-thai', activation);
    assert.equal(overlap.json.error.code, 51411);
    assert.match(overlap.json.error.message, /chồng hiệu lực/i);
    assert.equal((await req(lines + '/HH_TRA', { method: 'DELETE' })).status, 204);
    assert.deepEqual(await list(), []);
    const missing = await req(lines + '/HH_TRA', { method: 'DELETE' });
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, 51521);
  });

  it('Yêu cầu 3: báo cáo, phân công và kiểm tra thông tin nhân sự qua API', async () => {
    // Báo cáo ngày mẫu 13/11/2026
    const rep = await req('/phan-cong-theo-ca?tuNgay=2026-11-13&denNgay=2026-11-13');
    assert.equal(rep.status, 200);
    assert.ok(Array.isArray(rep.json.data));

    // Đảo ngày -> 400
    assert.equal((await req('/phan-cong-theo-ca?tuNgay=2026-11-15&denNgay=2026-11-13')).status, 400);

    // API chặn tạo NV phục vụ có số bàn tối đa = 0.
    const badMax = await req('/phan-cong-theo-ca/nhan-vien-phuc-vu', {
      method: 'POST',
      body: {
        maNV: 'V2_NV_ZERO',
        hoTen: 'NV Giới Hạn 0',
        ngayVaoLam: '2026-11-01',
        soBanToiDa: 0,
        lienHe: { loai: 'SDT', giaTri: '0998877660' },
      },
    });
    assert.equal(badMax.status, 422);
    assert.equal(badMax.json.error.code, 51411);

    // Tạo ca mới ngày 28/11/2026
    const shiftRes = await req('/phan-cong-theo-ca/ca', {
      method: 'POST',
      body: { ngayLam: '2026-11-28', gioBatDau: '08:00', gioKetThuc: '12:00' },
    });
    assert.equal(shiftRes.status, 201);
    const maCa = shiftRes.json.data.MaCa;
    testShift = maCa;

    // Tạo NV mới (tối đa 1 bàn) và gán thẳng vào ca vừa tạo
    const staffRes = await req('/phan-cong-theo-ca/nhan-vien-phuc-vu', {
      method: 'POST',
      body: {
        maNV: 'V2_NV_01',
        hoTen: 'Nguyễn Test Phân Công',
        ngayVaoLam: '2026-11-01',
        soBanToiDa: 1,
        lienHe: { loai: 'SDT', giaTri: '0998877661' },
        maCa,
      },
    });
    assert.equal(staffRes.status, 201);

    // Tạo NV thứ 2 rồi gán vào ca bằng endpoint chọn nhân viên sẵn có
    const staff2 = await req('/phan-cong-theo-ca/nhan-vien-phuc-vu', {
      method: 'POST',
      body: {
        maNV: 'V2_NV_02',
        hoTen: 'Lê Test Sẵn Có',
        ngayVaoLam: '2026-11-01',
        soBanToiDa: 2,
        lienHe: { loai: 'Email', giaTri: 'v2_nv_02@test.vn' },
      },
    });
    assert.equal(staff2.status, 201);
    const assignShift = await req(`/phan-cong-theo-ca/${maCa}/nhan-vien`, {
      method: 'POST',
      body: { maNV: 'V2_NV_02' },
    });
    assert.equal(assignShift.status, 201);

    // Lấy chi tiết ca & lấy 2 bàn đang hoạt động
    const detail = await req(`/phan-cong-theo-ca/${maCa}/chi-tiet`);
    assert.equal(detail.status, 200);
    const activeTables = detail.json.data.tables.filter((t) => t.trangThaiHoatDong === 'HoatDong');
    assert.ok(activeTables.length >= 2, 'Cần ít nhất 2 bàn HoatDong để test giới hạn số bàn');

    // Phân công bàn 1 cho V2_NV_01 (thành công)
    assert.equal(
      (await req(`/phan-cong-theo-ca/${maCa}/phan-cong`, {
        method: 'POST',
        body: { maNV: 'V2_NV_01', maBan: activeTables[0].maBan },
      })).status,
      201,
    );

    // Phân công bàn 2 cho V2_NV_01 -> vượt giới hạn 1 bàn -> 51405
    const overLimit = await req(`/phan-cong-theo-ca/${maCa}/phan-cong`, {
      method: 'POST',
      body: { maNV: 'V2_NV_01', maBan: activeTables[1].maBan },
    });
    assert.equal(overLimit.status, 409);
    assert.equal(overLimit.json.error.code, 51405);

    const pausedTable = detail.json.data.tables.find((table) => table.trangThaiHoatDong === 'TamNgung');
    const paused = await req(`/phan-cong-theo-ca/${maCa}/phan-cong`, {
      method: 'POST', body: { maNV: 'V2_NV_02', maBan: pausedTable.maBan },
    });
    assert.equal(paused.status, 409);
    assert.equal(paused.json.error.code, 51406);

    const employees = (await req('/nhan-vien')).json.data;
    function editEmployee(maNV, changes) {
      return req('/nhan-vien/' + maNV, { method: 'PUT', body: { ...employees.find((person) => person.maNV === maNV), ...changes } });
    }
    const invalidHire = await editEmployee('V2_NV_01', { ngayVaoLam: '2026-11-29' });
    assert.equal(invalidHire.status, 422);
    assert.equal(invalidHire.json.error.code, 51408);
    const invalidResignation = await editEmployee('V2_NV_01', { trangThaiLamViec: 'DaNghi', ngayNghiViec: '2026-11-20' });
    assert.equal(invalidResignation.status, 409);
    assert.equal(invalidResignation.json.error.code, 51409);

    // Kiểm tra Trigger mới 51405: V2_NV_02 phân công 2 bàn rồi hạ SoBanPhuTrachToiDa xuống 1 -> bị chặn 51405
    for (const table of activeTables.slice(0, 2)) {
      assert.equal((await req(`/phan-cong-theo-ca/${maCa}/phan-cong`, {
        method: 'POST', body: { maNV: 'V2_NV_02', maBan: table.maBan },
      })).status, 201);
    }
    const invalidLimit = await editEmployee('V2_NV_02', { soBanPhuTrachToiDa: 1 });
    assert.equal(invalidLimit.status, 409);
    assert.equal(invalidLimit.json.error.code, 51405);
  });

  it('Thông tin nhân viên: xem, thêm, sửa, xóa hồ sơ và kiểm tra mã 51410', async () => {
    const createRes = await req('/nhan-vien', {
      method: 'POST',
      body: {
        maNV: 'V2_NV_FULL',
        hoTen: 'Phạm Hoàng Nam',
        trangThaiLamViec: 'DangLam',
        ngaySinh: '2001-05-12',
        gioiTinh: 'Nam',
        ngayVaoLam: '2026-10-01',
        diaChiChiTiet: '12 Lý Thường Kiệt',
        diaChiPhuongXa: 'Phường 14',
        diaChiQuanHuyen: 'Quận 10',
        diaChiTinhThanh: 'TP.HCM',
        tenNganHang: 'Vietcombank',
        soTaiKhoan: '0123456789',
        chuTaiKhoan: 'PHAM HOANG NAM',
        soGiayToTuyThan: '079201009999',
        duocLapPhieuKho: true,
        soGioLam: 100,
        luongCoSo: 30000,
        heSoLuong: 1.2,
        phucVu: true,
        soBanPhuTrachToiDa: 4,
        thuNgan: true,
        duocHuyHoaDon: true,
        quanLy: false,
        duocDuyetKho: false,
        lienHe: [
          { loai: 'SDT', giaTri: '0911223344' },
          { loai: 'Email', giaTri: 'nam.v2@quancafe.vn' },
        ],
      },
    });
    assert.equal(createRes.status, 201);

    const listRes = await req('/nhan-vien');
    assert.equal(listRes.status, 200);
    const created = listRes.json.data.find((e) => e.maNV === 'V2_NV_FULL');
    assert.ok(created, 'Phải tìm thấy nhân viên vừa tạo');
    assert.equal(created.luong, 3600000);
    assert.equal(created.lienHe.length, 2);
    assert.equal(created.phucVu, true);
    assert.equal(created.thuNgan, true);

    // Cập nhật thông tin
    const editRes = await req('/nhan-vien/V2_NV_FULL', {
      method: 'PUT',
      body: {
        ...created,
        hoTen: 'Phạm Hoàng Nam (Đã sửa)',
        soGioLam: 120,
        quanLy: true,
        duocDuyetKho: true,
      },
    });
    assert.equal(editRes.status, 200);

    // Chặn xóa nhân viên đang có ca (V2_NV_01 đã tạo ở test trước) -> 51410
    const blockedDel = await req('/nhan-vien/V2_NV_01', { method: 'DELETE' });
    assert.equal(blockedDel.status, 409);
    assert.equal(blockedDel.json.error.code, 51410);

    // Xóa nhân viên chưa có ca (V2_NV_FULL) -> 204
    const okDel = await req('/nhan-vien/V2_NV_FULL', { method: 'DELETE' });
    assert.equal(okDel.status, 204);
  });
});
