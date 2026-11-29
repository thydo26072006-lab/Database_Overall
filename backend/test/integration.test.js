import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import process from 'node:process';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { loadEnv } from '../src/config/load-env.js';
import { createQuery, getPool } from '../src/config/sql-server.js';

const host = '127.0.0.1';
const categoryPath = '/api/danh-muc-mon';
const itemPath = '/api/trigger-mon/mon';
const reportPath = '/api/bao-cao/phan-cong-theo-ca';
const selling = 'DangBan';
const inactive = 'NgungBan';
const query = createQuery();

async function checkPort(port) {
  const probe = createServer().listen(port, host);
  try {
    await once(probe, 'listening');
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    throw new Error('APP_PORT đang bận. Dừng backend đang chạy hoặc chọn cổng khác để chạy npm test.');
  }
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
}

function createClient(origin) {
  return async (method, path, status, body) => {
    const response = await fetch(origin + path, {
      method,
      signal: AbortSignal.timeout(30000),
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const text = await response.text();
    assert.equal(response.status, status, method + ' ' + path + ' — ' + text);
    if (status === 204) {
      assert.equal(text, '');
      return;
    }
    assert.match(response.headers.get('content-type'), /^application\/json/);
    return JSON.parse(text);
  };
}

async function waitForBackend(origin, hasExited) {
  const deadline = Date.now() + 35000;
  while (!hasExited() && Date.now() < deadline) {
    const response = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(1000) })
      .catch(() => null);
    if (response) {
      await response.text();
      if (response.ok) return;
    }
    await delay(100);
  }
  assert.fail('Backend không sẵn sàng để kiểm thử. Kiểm tra cấu hình, SQL Server và APP_PORT.');
}

function requireBusinessError(payload, code) {
  assert.deepEqual(Object.keys(payload), ['error']);
  assert.equal(payload.error.code, code);
  assert.ok(payload.error.message);
}

async function readFixtures({ parent, child, drink, topping, rejected }) {
  const [categories, items, sizes] = await Promise.all([
    query('SELECT * FROM dbo.DANH_MUC_MON WHERE MaDanhMuc IN (@parent, @child) ORDER BY MaDanhMuc',
      { parent, child }),
    query('SELECT * FROM dbo.MON WHERE MaMon IN (@drink, @topping, @rejected) ORDER BY MaMon',
      { drink, topping, rejected }),
    query('SELECT * FROM dbo.SIZE_MON WHERE MaMon IN (@drink, @topping, @rejected) ORDER BY MaMon, MaSize',
      { drink, topping, rejected }),
  ]);
  return { categories, items, sizes };
}

const emptyFixtures = { categories: [], items: [], sizes: [] };

async function cleanFixtures({ parent, child, drink, topping, rejected }) {
  await query(
    "SET XACT_ABORT ON; BEGIN TRANSACTION; " +
    "UPDATE dbo.MON SET TrangThaiKinhDoanh = 'NgungBan' WHERE MaMon IN (@drink, @topping, @rejected); " +
    'DELETE FROM dbo.SIZE_MON WHERE MaMon IN (@drink, @topping, @rejected); ' +
    'DELETE FROM dbo.MON WHERE MaMon IN (@drink, @topping, @rejected); ' +
    'IF EXISTS (SELECT 1 FROM dbo.DANH_MUC_MON WHERE MaDanhMuc = @child) ' +
    'EXEC dbo.usp_N3_XoaDanhMuc @MaDanhMuc = @child; ' +
    'IF EXISTS (SELECT 1 FROM dbo.DANH_MUC_MON WHERE MaDanhMuc = @parent) ' +
    'EXEC dbo.usp_N3_XoaDanhMuc @MaDanhMuc = @parent; COMMIT TRANSACTION;',
    { parent, child, drink, topping, rejected },
  );
  assert.deepEqual(await readFixtures({ parent, child, drink, topping, rejected }), emptyFixtures,
    'Dữ liệu thử phải được dọn hết.');
}

async function testCategories(t, request, fixtures) {
  const { parent, child } = fixtures;
  const root = { maDanhMuc: parent, tenDanhMuc: 'Danh mục gốc kiểm thử', maDanhMucCha: null };
  const leaf = { maDanhMuc: child, tenDanhMuc: 'Danh mục con kiểm thử', maDanhMucCha: parent };
  const renamed = { ...leaf, tenDanhMuc: 'Đã đổi tên danh mục', maDanhMucCha: null };
  const parentUrl = categoryPath + '/' + parent;
  const childUrl = categoryPath + '/' + child;

  await t.test('POST, GET, PUT và DELETE danh mục', async () => {
    assert.deepEqual(await request('POST', categoryPath, 201, root), { data: root });
    assert.deepEqual(await request('POST', categoryPath, 201, leaf), { data: leaf });

    const { data } = await request('GET', categoryPath, 200);
    assert.deepEqual(data.find(row => row.maDanhMuc === parent), root);
    assert.deepEqual(data.find(row => row.maDanhMuc === child), leaf);

    const before = await readFixtures(fixtures);
    requireBusinessError(await request('POST', categoryPath, 409, leaf), 51007);
    requireBusinessError(await request('PUT', parentUrl, 422,
      { tenDanhMuc: root.tenDanhMuc, maDanhMucCha: child }), 51010);
    requireBusinessError(await request('DELETE', parentUrl, 409), 51303);
    assert.deepEqual(await readFixtures(fixtures), before);

    assert.deepEqual(await request('PUT', childUrl, 200,
      { tenDanhMuc: renamed.tenDanhMuc, maDanhMucCha: null }), { data: renamed });
    const { categories } = await readFixtures(fixtures);
    const persisted = categories.find(row => row.MaDanhMuc === child);
    assert.equal(persisted.TenDanhMuc, renamed.tenDanhMuc);
    assert.equal(persisted.MaDanhMucCha, null);

    await request('DELETE', childUrl, 204);
    await request('DELETE', parentUrl, 204);
    assert.deepEqual((await readFixtures(fixtures)).categories, []);
  });
}

async function testItems(t, request, fixtures) {
  const { drink, topping, rejected } = fixtures;
  const drinkUrl = itemPath + '/' + drink;
  const toppingUrl = itemPath + '/' + topping;
  const stateUrl = drinkUrl + '/trang-thai';
  const drinkSizeUrl = drinkUrl + '/size';
  const size = (maSize, giaBan, trangThaiSize) => ({ maSize, giaBan, trangThaiSize });
  const drinkBody = { maMon: drink, tenMon: 'Trà sữa kiểm thử', loaiMon: 'DoUong', maDanhMuc: 'DM_TRA' };
  const toppingBody = { maMon: topping, tenMon: 'Trân châu kiểm thử', loaiMon: 'Topping', maDanhMuc: 'DM_TOPPING' };

  await t.test('GET danh mục món và các endpoint món, size cùng hai trigger', async () => {
    const categories = await request('GET', '/api/trigger-mon/danh-muc', 200);
    const requiredCategories = await query(
      "SELECT MaDanhMuc AS maDanhMuc, TenDanhMuc AS tenDanhMuc FROM dbo.DANH_MUC_MON WHERE MaDanhMuc IN ('DM_TRA', 'DM_TOPPING') ORDER BY MaDanhMuc",
    );
    assert.equal(requiredCategories.length, 2, 'Cần dữ liệu mẫu cho DM_TRA và DM_TOPPING.');
    for (const category of requiredCategories) assert.ok(categories.data.some(row =>
      row.maDanhMuc === category.maDanhMuc && row.tenDanhMuc === category.tenDanhMuc));

    requireBusinessError(await request('POST', itemPath, 422,
      { ...drinkBody, maMon: rejected, trangThaiKinhDoanh: selling }), 51210);
    assert.deepEqual(await readFixtures(fixtures), emptyFixtures);
    assert.deepEqual(await request('POST', itemPath, 201, drinkBody), { data: { MaMon: drink } });
    await request('POST', itemPath, 400, { ...toppingBody, soLuongTon: -1 });
    assert.deepEqual(await request('POST', itemPath, 201, { ...toppingBody, soLuongTon: 12 }), { data: { MaMon: topping } });

    const initial = await request('GET', itemPath, 200);
    const drinkRow = initial.data.find(row => row.maMon === drink);
    const toppingRow = initial.data.find(row => row.maMon === topping);
    assert.equal(drinkRow.tenMon, drinkBody.tenMon);
    assert.equal(toppingRow.tenMon, toppingBody.tenMon);
    assert.deepEqual(drinkRow.sizes, [{ ...size('S', 0, inactive), soLuongTon: null, soPhanCoTheLam: null }]);
    assert.deepEqual(toppingRow.sizes, [{ ...size('TC', 0, inactive), soLuongTon: 12, soPhanCoTheLam: null }]);

    const drafts = await readFixtures(fixtures);
    requireBusinessError(await request('PATCH', stateUrl, 409, { trangThaiKinhDoanh: selling }), 51212);
    requireBusinessError(await request('POST', toppingUrl + '/size', 422, size('M', 10000, inactive)), 51213);
    requireBusinessError(await request('POST', drinkSizeUrl, 422, size('TC', 10000, inactive)), 51213);
    assert.deepEqual(await readFixtures(fixtures), drafts);

    const activeSize = size('S', 25000, selling);
    assert.deepEqual(await request('PUT', drinkSizeUrl + '/S', 200,
      { giaBan: activeSize.giaBan, trangThaiSize: selling }), { data: { maMon: drink, ...activeSize } });
    assert.deepEqual(await request('PATCH', stateUrl, 200, { trangThaiKinhDoanh: selling }),
      { data: { maMon: drink, trangThaiKinhDoanh: selling } });

    const active = await readFixtures(fixtures);
    assert.equal(active.items.find(row => row.MaMon === drink).TrangThaiKinhDoanh, selling);
    assert.equal(active.sizes.find(row => row.MaMon === drink && row.MaSize === 'S').GiaBan, activeSize.giaBan);
    requireBusinessError(await request('PUT', drinkSizeUrl + '/S', 409,
      { giaBan: 29000, trangThaiSize: inactive }), 51212);
    requireBusinessError(await request('DELETE', drinkSizeUrl + '/S', 409), 51212);
    assert.deepEqual(await readFixtures(fixtures), active);

    const inventory = async (code) => {
      const { data } = await request('GET', itemPath, 200);
      return data.find(row => row.maMon === drink).sizes.find(row => row.maSize === code).soLuongTon;
    };
    const update = { giaBan: activeSize.giaBan, trangThaiSize: selling };
    await request('PUT', drinkSizeUrl + '/S', 200, { ...update, soLuongTon: 0 });
    assert.equal(await inventory('S'), 0);
    await request('PUT', drinkSizeUrl + '/S', 200, update);
    assert.equal(await inventory('S'), 0);
    await request('PUT', drinkSizeUrl + '/S', 400, { ...update, soLuongTon: 1.5 });
    assert.equal(await inventory('S'), 0);
    await request('PUT', drinkSizeUrl + '/S', 200, { ...update, soLuongTon: null });
    assert.equal(await inventory('S'), null);

    assert.deepEqual(await request('POST', drinkSizeUrl, 201, { ...size('M', 35000, selling), soLuongTon: 7 }),
      { data: { MaMon: drink, MaSize: 'M', GiaBan: 35000, TrangThaiSize: selling } });
    assert.equal(await inventory('M'), 7);
    await request('DELETE', drinkSizeUrl + '/M', 204);
    const final = await request('GET', itemPath, 200);
    const item = final.data.find(row => row.maMon === drink);
    assert.deepEqual(item.sizes, [{ ...activeSize, soLuongTon: null, soPhanCoTheLam: null }]);
    assert.equal(item.trangThaiKinhDoanh, selling);
  });
}

async function testReport(t, request) {
  const path = (tuNgay, denNgay) => reportPath + '?' + new URLSearchParams({ tuNgay, denNgay });
  await t.test('Báo cáo trả hai ca và giữ đúng ngày giờ, số liệu', async () => {
    const { data } = await request('GET', path('2026-11-13', '2026-11-13'), 200);
    assert.deepEqual(data, [
      {
        MaCa: 'CA_1311_SANG', NgayLam: '2026-11-13', GioBatDau: '08:00:00', GioKetThuc: '12:00:00',
        SoNhanVienPhucVu: 1, SoBanDuocPhanCong: 2, SoLuotPhanCong: 2, TinhTrang: 'Đã phân công',
      },
      {
        MaCa: 'CA_1311_CHIEU', NgayLam: '2026-11-13', GioBatDau: '13:00:00', GioKetThuc: '17:00:00',
        SoNhanVienPhucVu: 0, SoBanDuocPhanCong: 0, SoLuotPhanCong: 0, TinhTrang: 'Chưa phân công',
      },
    ]);
  });
  await t.test('Báo cáo trả 400 INVALID_DATE_RANGE khi thiếu ngày hoặc khoảng ngày sai', async () => {
    for (const url of [reportPath, path('2026-11-14', '2026-11-13'), path('2026-02-29', '2026-03-01')]) {
      const payload = await request('GET', url, 400);
      assert.equal(payload.code, 'INVALID_DATE_RANGE');
      assert.ok(payload.message);
    }
  });
  await t.test('Báo cáo không có ca trả 200 NO_SHIFTS và mảng rỗng', async () => {
    const payload = await request('GET', path('2026-11-15', '2026-11-15'), 200);
    assert.equal(payload.code, 'NO_SHIFTS');
    assert.deepEqual(payload.data, []);
    assert.ok(payload.message);
  });
}


async function testAssignments(t, request, shift) {
  const path = reportPath + '/' + shift + '/phan-cong';
  const reportUrl = reportPath + '?tuNgay=2099-12-29&denNgay=2099-12-29';
  const first = { maNV: 'NV01', maBan: 'B01' };
  const second = { maNV: 'NV01', maBan: 'B02' };
  const third = { maNV: 'NV01', maBan: 'B03' };
  await t.test('Thêm, sửa phân công và cập nhật tổng hợp ca', async () => {
    await request('GET', path, 404);
    await query("INSERT dbo.CA_LAM (MaCa,NgayLam,GioBatDau,GioKetThuc) VALUES (@shift,'20991229','03:00','04:00')", { shift });
    try {
      const empty = (await request('GET', path, 200)).data;
      assert.deepEqual(empty.assignments, []);
      assert.deepEqual(empty.staff, []);
      await query("INSERT dbo.LAM_VIEC (MaNV,MaCa) VALUES ('NV01',@shift)", { shift });
      const options = (await request('GET', path, 200)).data;
      assert.deepEqual(options.staff.map(row => row.MaNV), ['NV01']);
      assert.ok(options.tables.some(row => row.MaBan === 'B02'));
      assert.ok(!options.tables.some(row => row.MaBan === 'B03'));
      assert.equal((await request('POST', path, 409, third)).code, 51406);

      await request('POST', path, 409, { ...first, maNV: 'NV02' });
      await request('POST', path, 201, first);
      assert.equal((await request('POST', path, 409, first)).code, 2627);
      await request('PUT', path + '/NV01/B01', 200, second);
      assert.equal((await request('PUT', path + '/NV01/B01', 404, second)).code, 'ASSIGNMENT_NOT_FOUND');
      const changed = (await request('GET', path, 200)).data.assignments;
      assert.deepEqual(changed.map(row => [row.MaNV, row.MaBan]), [['NV01', 'B02']]);

      await request('POST', path, 201, first);
      assert.equal((await request('PUT', path + '/NV01/B01', 409, third)).code, 51406);
      const { data } = await request('GET', reportUrl, 200);
      const summary = data.find(row => row.MaCa === shift);
      assert.equal(summary.SoNhanVienPhucVu, 1);
      assert.equal(summary.SoBanDuocPhanCong, 2);
      assert.equal(summary.SoLuotPhanCong, 2);
      assert.equal(summary.TinhTrang, 'Đã phân công');
    } finally {
      await query('SET XACT_ABORT ON; BEGIN TRAN; DELETE dbo.PHAN_CONG WHERE MaCa=@shift; DELETE dbo.LAM_VIEC WHERE MaCa=@shift; DELETE dbo.CA_LAM WHERE MaCa=@shift; COMMIT;', { shift });
    }
  });
}

async function testCreateShift(t, request) {
  await t.test('Tạo ca ngày mới, xếp nhân viên và hoàn tác khi trùng giờ', async () => {
    const url = reportPath + '/ca';
    const payload = { ngayLam: '2099-12-30', gioBatDau: '09:00', gioKetThuc: '12:00', maNV: 'NV01' };
    const staff = await request('GET', reportPath + '/nhan-vien-phuc-vu', 200);
    assert.ok(staff.data.some(row => row.MaNV === 'NV01'));
    assert.ok(!staff.data.some(row => row.MaNV === 'NV02'));
    await request('POST', url, 400, { ...payload, gioKetThuc: '08:00' });
    await request('POST', url, 409, { ...payload, maNV: 'NV02' });

    const { data: shift } = await request('POST', url, 201, payload);
    try {
      assert.equal(shift.NgayLam, payload.ngayLam);
      assert.equal(shift.GioBatDau, '09:00:00');
      const detail = reportPath + '/' + shift.MaCa + '/phan-cong';
      assert.deepEqual((await request('GET', detail, 200)).data.staff.map(row => row.MaNV), ['NV01']);
      assert.equal((await request('POST', url, 409, { ...payload, gioBatDau: '10:00' })).code, 51402);
      await request('POST', detail, 201, { maNV: 'NV01', maBan: 'B01' });
      const report = await request('GET', reportPath + '?tuNgay=2099-12-30&denNgay=2099-12-30', 200);
      assert.equal(report.data.filter(row => row.MaCa.startsWith('CA_') && row.MaCa.length === 30).length, 1);
      assert.equal(report.data.find(row => row.MaCa === shift.MaCa).SoLuotPhanCong, 1);
    } finally {
      await query('SET XACT_ABORT ON; BEGIN TRAN; DELETE dbo.PHAN_CONG WHERE MaCa=@shift; DELETE dbo.LAM_VIEC WHERE MaCa=@shift; DELETE dbo.CA_LAM WHERE MaCa=@shift; COMMIT;', { shift: shift.MaCa });
    }
  });
}

async function testCreateStaff(t, request, code) {
  await t.test('Thêm nhân viên phục vụ, giữ tên tiếng Việt và chặn trùng mã', async () => {
    const url = reportPath + '/nhan-vien-phuc-vu';
    const contact = { loai: 'Email', giaTri: code.toLowerCase() + '@example.test' };
    const person = { maNV: code.toLowerCase(), hoTen: 'Nhân viên kiểm thử', ngayVaoLam: '2026-11-01', soBanToiDa: 2, lienHe: contact };
    await request('POST', url, 400, { ...person, soBanToiDa: -1 });
    assert.equal((await request('POST', url, 400, { ...person, lienHe: undefined })).code, 'INVALID_STAFF_CONTACT');
    const added = await request('POST', url, 201, person);
    try {
      assert.deepEqual(added.data, { MaNV: code, HoTen: person.hoTen });
      assert.ok((await request('GET', url, 200)).data.some(row => row.MaNV === code && row.HoTen === person.hoTen));
      assert.equal((await request('POST', url, 409, { ...person, maNV: code })).code, 'STAFF_CODE_EXISTS');
      assert.deepEqual(await query('SELECT SoBanPhuTrachToiDa FROM dbo.PHUC_VU WHERE MaNV=@code', { code }),
        [{ SoBanPhuTrachToiDa: 2 }]);
      assert.deepEqual(await query('SELECT Loai, GiaTri FROM dbo.LIEN_HE_NHAN_VIEN WHERE MaNV=@code', { code }),
        [{ Loai: contact.loai, GiaTri: contact.giaTri }]);
      assert.equal((await request('POST', url, 409, { ...person, maNV: code + '_2' })).code, 'STAFF_CONTACT_EXISTS');
      assert.deepEqual(await query('SELECT MaNV FROM dbo.NHAN_VIEN WHERE MaNV=@code', { code: code + '_2' }), []);
    } finally {
      await query('SET XACT_ABORT ON; BEGIN TRAN; DELETE dbo.LIEN_HE_NHAN_VIEN WHERE MaNV=@code; DELETE dbo.PHUC_VU WHERE MaNV=@code; DELETE dbo.NHAN_VIEN WHERE MaNV=@code; COMMIT;', { code });
    }
  });
}

test('Backend tích hợp các endpoint trên SQL Server', async t => {
  // Bộ kiểm thử ghi dữ liệu tạm và cần dữ liệu mẫu của đúng CSDL thử.
  const config = loadEnv();
  assert.match(config.db.name, /^BTL2_P3_DEMO(?:_[A-Za-z0-9_]{1,40})?$/, 'Chọn CSDL mẫu BTL2_P3_DEMO để chạy npm test.');
  await checkPort(config.appPort);

  const origin = 'http://' + host + ':' + config.appPort;
  const request = createClient(origin);
  const prefix = 'N513_' + randomBytes(8).toString('hex').toUpperCase();
  const fixtures = {
    parent: prefix + '_P', child: prefix + '_C',
    drink: prefix + '_D', topping: prefix + '_T', rejected: prefix + '_X',
  };
  let exited = false;
  const backend = import('../src/server.js').finally(() => { exited = true; });
  let canClean = false;
  try {
    await waitForBackend(origin, () => exited);
    assert.deepEqual(await query('SELECT DB_NAME() AS db'), [{ db: config.db.name }]);
    assert.deepEqual(await readFixtures(fixtures), emptyFixtures);
    canClean = true;

    await t.test('GET /api/health xác nhận kết nối SQL Server', async () => {
      assert.deepEqual(await request('GET', '/api/health', 200), { data: { status: 'ok', database: 'connected' } });
    });
    await testCategories(t, request, fixtures);
    await testItems(t, request, fixtures);
    await testReport(t, request);
    await testAssignments(t, request, prefix + '_CA');
    await testCreateShift(t, request);
    await testCreateStaff(t, request, prefix + '_NV');
  } finally {
    try {
      if (canClean) await cleanFixtures(fixtures);
    } finally {
      if (!exited) process.emit('SIGINT', 'SIGINT');
      await backend;
      await assert.rejects(getPool(), /chưa được khởi tạo/);
    }
  }
});
