import { Router } from 'express';

const validCode = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 30;
const sizes = ['S', 'M', 'L', 'TC'];
function parseTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value) || value.startsWith('0000')) return null;
  const canonical = value.length === 16 ? value + ':00' : value;
  const date = new Date(canonical + 'Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 19) === canonical ? canonical : null;
}
const invalid = res => res.status(400).json({ error: { code: 'INVALID_RECIPE', message: 'Kiểm tra mã, thời gian hiệu lực và định lượng.' } });
const missing = res => res.status(404).json({ error: { code: 'RECIPE_NOT_FOUND', message: 'Không tìm thấy công thức hoặc dòng nguyên liệu.' } });

export function createRecipeRouter(getPool) {
  const router = Router();

  async function query(statement, params = {}) {
    const request = (await getPool()).request();
    for (const [name, value] of Object.entries(params)) request.input(name, value);
    const { recordset } = await request.query(statement);
    return recordset;
  }

  // Đọc danh sách món-size và hàng hóa thật, kể cả công cụ để demo Trigger.
  router.get('/mon-size', async (_req, res) => {
    const data = await query('SELECT m.MaMon,m.TenMon,s.MaSize FROM dbo.MON m JOIN dbo.SIZE_MON s ON s.MaMon=m.MaMon ORDER BY m.TenMon,s.MaSize');
    res.json({ data });
  });
  router.get('/nguyen-lieu', async (_req, res) => {
    const data = await query(`
      SELECT MaHangHoa, TenHangHoa, DonViTinh, LoaiHang, TrangThaiSuDung FROM dbo.HANG_HOA ORDER BY TenHangHoa, MaHangHoa
    `);
    res.json({ data });
  });

  router.get('/', async (req, res) => {
    const { maMon, maSize } = req.query;
    if (!validCode(maMon) || !sizes.includes(maSize)) return invalid(res);
    const rows = await query(`
      SELECT c.MaCongThuc, c.TrangThai, c.GhiChu,
        CONVERT(varchar(19), c.TuLuc, 126) AS TuLuc, CONVERT(varchar(19), c.DenLuc, 126) AS DenLuc,
        d.MaHangHoa, CONVERT(varchar(24),d.DinhLuongCoSo) AS DinhLuongCoSo, d.LoaiDinhLuong, h.TenHangHoa, h.DonViTinh
      FROM dbo.CONG_THUC c
      LEFT JOIN dbo.CHI_TIET_CONG_THUC d ON d.MaCongThuc = c.MaCongThuc
      LEFT JOIN dbo.HANG_HOA h ON h.MaHangHoa = d.MaHangHoa
      WHERE c.MaMon = @maMon AND c.MaSize = @maSize ORDER BY c.TuLuc DESC, c.MaCongThuc, h.TenHangHoa, d.MaHangHoa
    `, { maMon, maSize });
    const result = new Map();
    for (const { MaHangHoa, DinhLuongCoSo, LoaiDinhLuong, TenHangHoa, DonViTinh, ...recipe } of rows) {
      if (!result.has(recipe.MaCongThuc)) result.set(recipe.MaCongThuc, { ...recipe, ingredients: [] });
      if (MaHangHoa) result.get(recipe.MaCongThuc).ingredients.push({ MaHangHoa, DinhLuongCoSo, LoaiDinhLuong, TenHangHoa, DonViTinh });
    }
    res.json({ data: [...result.values()] });
  });

  router.post('/', async (req, res) => {
    const { maCongThuc, maMon, maSize, tuLuc, denLuc, ghiChu = null } = req.body ?? {};
    const start = parseTime(tuLuc);
    const end = parseTime(denLuc);
    if (!validCode(maCongThuc) || !validCode(maMon) || !sizes.includes(maSize) || !start || !end || start >= end ||
        (ghiChu !== null && (typeof ghiChu !== 'string' || ghiChu.length > 2000))) return invalid(res);
    await query(`
      INSERT dbo.CONG_THUC (MaCongThuc, MaMon, MaSize, TuLuc, DenLuc, TrangThai, GhiChu)
      VALUES (@maCongThuc, @maMon, @maSize, CONVERT(datetime2(0), @start, 126), CONVERT(datetime2(0), @end, 126), 'Nhap', @ghiChu)
    `, { maCongThuc, maMon, maSize, start, end, ghiChu });
    res.status(201).json({ data: { MaCongThuc: maCongThuc } });
  });

  router.patch('/:maCongThuc/trang-thai', async (req, res) => {
    const { maCongThuc } = req.params;
    const { trangThai } = req.body ?? {};
    if (!validCode(maCongThuc) || !['KichHoat', 'Ngung'].includes(trangThai)) return invalid(res);
    const [result] = await query(`
      UPDATE dbo.CONG_THUC SET TrangThai = @trangThai WHERE MaCongThuc = @maCongThuc;
      SELECT @@ROWCOUNT AS affected;
    `, { maCongThuc, trangThai });
    if (!result.affected) return missing(res);
    res.json({ data: { MaCongThuc: maCongThuc, TrangThai: trangThai } });
  });

  async function saveIngredient(req, res) {
    const { maCongThuc } = req.params;
    const { dinhLuong, loaiDinhLuong } = req.body ?? {};
    const maHangHoa = req.params.maHangHoa ?? req.body?.maHangHoa;
    if (!validCode(maCongThuc) || !validCode(maHangHoa) || typeof dinhLuong !== 'string' ||
        !/^\d{1,12}(\.\d{1,6})?$/.test(dinhLuong) || Number(dinhLuong) <= 0 ||
        !['CoDinh', 'CoTheThayDoi'].includes(loaiDinhLuong)) return invalid(res);
    const editing = req.method === 'PUT';
    await query(editing ? `
      DECLARE @luong DECIMAL(18,6)=CONVERT(DECIMAL(18,6), @dinhLuong);
      EXEC dbo.usp_N5_CapNhatChiTietCongThuc @maCongThuc, @maHangHoa, @luong, @loaiDinhLuong;
    ` : `
      DECLARE @luong DECIMAL(18,6)=CONVERT(DECIMAL(18,6), @dinhLuong);
      EXEC dbo.usp_N5_ThemChiTietCongThuc @maCongThuc, @maHangHoa, @luong, @loaiDinhLuong;
    `, { maCongThuc, maHangHoa, dinhLuong, loaiDinhLuong });
    res.status(editing ? 200 : 201).json({ data: { MaHangHoa: maHangHoa } });
  }
  const path = '/:maCongThuc/nguyen-lieu';
  router.post(path, saveIngredient);
  router.put(path + '/:maHangHoa', saveIngredient);
  router.delete(path + '/:maHangHoa', async (req, res) => {
    const { maCongThuc, maHangHoa } = req.params;
    if (!validCode(maCongThuc) || !validCode(maHangHoa)) return invalid(res);
    await query('EXEC dbo.usp_N5_XoaChiTietCongThuc @maCongThuc, @maHangHoa;', { maCongThuc, maHangHoa });
    res.status(204).end();
  });
  // SQL Server tự thực thi Trigger; không mô phỏng lỗi tại frontend.
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const code = Number(error.number ?? error.originalError?.info?.number);
    if (code === 51521) return res.status(404).json({ error: { code, message: error.message } });
    if ([51410, 51411, 51412, 51413, 51414, 51520].includes(code)) return res.status(422).json({ error: { code, message: error.message } });
    if ([2601, 2627, 547].includes(code)) return res.status(409).json({ error: { code, message: 'Dữ liệu vi phạm khóa hoặc ràng buộc CSDL.' } });
    return next(error);
  });
  return router;
}
