import { useCallback, useEffect, useRef, useState } from 'react';
import { recipes as api } from '../services/congThuc.js';
function ConfirmDialog({title,busy,error,onCancel,onConfirm,children}) {
  return <section className="confirm" role="alertdialog" aria-label={title}><h3>{title}</h3><p>{children}</p>{error && <p role="alert">{error}</p>}<button disabled={busy} onClick={onConfirm}>Xác nhận</button><button disabled={busy} onClick={onCancel}>Hủy</button></section>;
}

const statuses = { Nhap: 'Nháp', KichHoat: 'Kích hoạt', Ngung: 'Ngừng' };
const dosage = { CoDinh: 'Cố định', CoTheThayDoi: 'Có thể thay đổi' };
const errorMessage = error => error.code == null ? error.message : `${error.message} (Mã lỗi ${error.code})`;
const valuesOf = form => Object.fromEntries(new FormData(form));

function DoseFields({ row }) {
  return <>
    <label className="kv-field">Định lượng<input name="dinhLuong" type="number" min="0.000001" max="999999999999.999999"
      step="0.000001" defaultValue={row?.DinhLuongCoSo ?? ''} required /></label>
    <label className="kv-field">Loại định lượng
      <select name="loaiDinhLuong" defaultValue={row?.LoaiDinhLuong ?? 'CoDinh'}>
        {Object.entries(dosage).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </label>
  </>;
}

function RecipesForSize({ itemCode, size }) {
  const [data, setData] = useState([]);
  const [goods, setGoods] = useState([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const read = useRef(null);

  const reload = useCallback(async () => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    const { signal } = controller;
    setLoading(true);
    try {
      const [rows, choices] = await Promise.all([api.list(itemCode, size, signal), api.ingredients(signal)]);
      if (!signal.aborted) { setData(rows); setGoods(choices); }
    } catch (error) {
      if (!signal.aborted) setError(errorMessage(error));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [itemCode, size]);

  useEffect(() => { reload(); return () => read.current?.abort(); }, [reload]);
  const current = data.find(row => row.MaCongThuc === selectedCode) ?? data[0];
  const available = goods.filter(good => !current?.ingredients.some(row => row.MaHangHoa === good.MaHangHoa));

  async function change(task, showError = setError) {
    if (busy || loading) return false;
    setBusy(true);
    setError('');
    showError('');
    try {
      await task();
      await reload();
      return true;
    } catch (error) {
      showError(errorMessage(error));
      return false;
    } finally { setBusy(false); }
  }

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = valuesOf(form);
    if (await change(() => api.create({ ...values, maMon: itemCode, maSize: size }))) {
      setSelectedCode(values.maCongThuc); setEditing(null); form.reset();
    }
  }
  async function saveIngredient(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = valuesOf(form);
    const save = editing ? () => api.editIngredient(current.MaCongThuc, editing.MaHangHoa, values)
      : () => api.addIngredient(current.MaCongThuc, values);
    if (await change(save)) { setEditing(null); form.reset(); }
  }

  return (
    <div className="recipe-content" aria-busy={loading || busy}>
      {error && <p className="kv-alert kv-error" role="alert">{error}</p>}
      {loading && <p role="status">Đang tải công thức…</p>}
      <form aria-label="Tạo công thức" onSubmit={create}>
        <fieldset className="kv-fields mon-edit-fields" disabled={loading || busy}>
          <legend>Tạo phiên bản nháp</legend>
          <label className="kv-field">Mã công thức<input name="maCongThuc" maxLength={30} required /></label>
          <label className="kv-field">Hiệu lực từ<input name="tuLuc" type="datetime-local" step="1" required /></label>
          <label className="kv-field">Hết hiệu lực lúc<input name="denLuc" type="datetime-local" step="1" required /></label>
          <label className="kv-field">Ghi chú<input name="ghiChu" maxLength={2000} /></label>
          <button className="kv-btn kv-primary" type="submit">Tạo nháp</button>
        </fieldset>
      </form>
      {current ? <>
        <label className="kv-field">Phiên bản
          <select value={current.MaCongThuc} disabled={busy || loading} onChange={event => { setSelectedCode(event.target.value); setEditing(null); }}>
            {data.map(row => <option value={row.MaCongThuc} key={row.MaCongThuc}>{row.MaCongThuc} · {statuses[row.TrangThai]}</option>)}
          </select>
        </label>
        <p>{current.TuLuc.replace('T', ' ')} → {current.DenLuc.replace('T', ' ')}{current.GhiChu && <> · {current.GhiChu}</>}</p>
        <div className="kv-scroll">
          <table className="kv-table" aria-label="Nguyên liệu công thức">
            <thead><tr><th>Nguyên liệu</th><th>Định lượng</th><th>Loại</th><th>Thao tác</th></tr></thead>
            <tbody>{current.ingredients.map(row => (
              <tr key={row.MaHangHoa}>
                <th scope="row">{row.TenHangHoa} ({row.MaHangHoa})</th>
                <td>{row.DinhLuongCoSo} {row.DonViTinh}</td><td>{dosage[row.LoaiDinhLuong]}</td>
                <td><div className="kv-row-actions">
                  <button type="button" className="kv-btn" disabled={busy || loading} onClick={() => setEditing(row)}>Sửa</button>
                  <button type="button" className="kv-btn kv-danger" disabled={busy || loading} onClick={() => { setRemoveError(''); setRemoving(row); }}>Xóa</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {(editing || available.length > 0) && <form key={current.MaCongThuc + ':' + (editing?.MaHangHoa ?? '')} onSubmit={saveIngredient} aria-label="Định lượng nguyên liệu">
          <fieldset className="kv-fields mon-edit-fields" disabled={busy || loading}>
            <legend>{editing ? 'Sửa ' + editing.TenHangHoa : 'Thêm nguyên liệu'}</legend>
            {!editing && <label className="kv-field">Nguyên liệu
              <select name="maHangHoa" required defaultValue="">
                <option value="" disabled>Chọn nguyên liệu</option>
                {available.map(row => <option key={row.MaHangHoa} value={row.MaHangHoa}>{row.TenHangHoa} ({row.DonViTinh}; {row.LoaiHang}; {row.TrangThaiSuDung})</option>)}
              </select>
            </label>}
            <DoseFields row={editing} />
            <button type="submit" className="kv-btn kv-primary">{editing ? 'Lưu định lượng' : 'Thêm nguyên liệu'}</button>
            {editing && <button type="button" className="kv-btn" onClick={() => setEditing(null)}>Bỏ qua</button>}
          </fieldset>
        </form>}
        <div><button type="button" className="kv-btn"
          disabled={busy || loading || false}
          onClick={() => change(() => api.setStatus(current.MaCongThuc, current.TrangThai === 'KichHoat' ? 'Ngung' : 'KichHoat'))}>
          {current.TrangThai === 'KichHoat' ? 'Ngừng công thức' : 'Kích hoạt công thức'}
        </button></div>
      </> : !loading && <p className="kv-muted">Size này chưa có công thức.</p>}
      {removing && <ConfirmDialog title="Xóa nguyên liệu" busy={busy} error={removeError}
        onCancel={() => setRemoving(null)} onConfirm={async () => {
          if (await change(() => api.deleteIngredient(current.MaCongThuc, removing.MaHangHoa), setRemoveError)) {
            setEditing(null); setRemoving(null);
          }
        }}>Xóa {removing.TenHangHoa} khỏi công thức {current.MaCongThuc}?</ConfirmDialog>}
    </div>
  );
}

export default function RecipePanel({ item }) {
  const [selectedSize, setSelectedSize] = useState(item.sizes[0]?.maSize ?? '');
  const size = item.sizes.some(row => row.maSize === selectedSize) ? selectedSize : item.sizes[0]?.maSize;
  if (!size) return <p className="kv-muted">Thêm size trước khi tạo công thức.</p>;
  return <div className="recipe-content">
    <label className="kv-field">Size áp dụng
      <select value={size} onChange={event => setSelectedSize(event.target.value)}>
        {item.sizes.map(row => <option key={row.maSize}>{row.maSize}</option>)}
      </select>
    </label>
    <RecipesForSize key={size} itemCode={item.maMon} size={size} />
  </div>;
}
