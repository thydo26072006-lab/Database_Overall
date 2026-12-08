import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { recipes } from '../services/congThuc.js';

const statuses = {
  Nhap: { label: 'Nháp', badge: 'badge-neutral' },
  KichHoat: { label: 'Đang kích hoạt', badge: 'badge-ok' },
  Ngung: { label: 'Đã ngừng', badge: 'badge-warn' },
};
const dosageLabels = { CoDinh: 'Cố định', CoTheThayDoi: 'Có thể thay đổi' };
const dialogText = {
  create: ['Tạo phiên bản nháp', 'Tạo nháp'],
  add: ['Thêm nguyên liệu', 'Thêm nguyên liệu'],
  edit: ['Sửa định lượng', 'Lưu định lượng'],
  delete: ['Xóa nguyên liệu', 'Xóa nguyên liệu'],
};

function errorMessage(error) {
  return error.code == null ? error.message : `${error.message} (Mã lỗi ${error.code})`;
}

function RecipeDialog({ dialog, goods, recipe, error, busy, onClose, onSubmit }) {
  const [title, submitLabel] = dialogText[dialog.mode];
  const creating = dialog.mode === 'create';
  const removing = dialog.mode === 'delete';
  const row = dialog.ingredient;
  const formRef = useRef(null);
  const doseHintId = useId();

  useEffect(() => {
    const opener = document.activeElement;
    formRef.current.querySelector(creating ? '[name="maCongThuc"]' : removing ? 'button' : 'input, select')?.focus();
    return () => opener?.focus();
  }, [creating, removing]);

  return (
    <Modal title={title} busy={busy} onClose={onClose}>
      <form ref={formRef} className="form-grid" onSubmit={onSubmit}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {creating ? (
          <>
            <label className="field">
              Mã công thức
              <input className="input" name="maCongThuc" maxLength={30} required disabled={busy} />
            </label>
            <div className="form-row-2">
              <label className="field">
                Hiệu lực từ
                <input className="input" name="tuLuc" type="datetime-local" step="1" required disabled={busy} />
              </label>
              <label className="field">
                Hiệu lực đến
                <input className="input" name="denLuc" type="datetime-local" step="1" required disabled={busy} />
              </label>
            </div>
            <label className="field">
              Ghi chú
              <input className="input" name="ghiChu" maxLength={2000} disabled={busy} />
            </label>
          </>
        ) : removing ? (
          <p>Xóa <strong>{row.TenHangHoa}</strong> khỏi công thức <strong>{recipe.MaCongThuc}</strong>?</p>
        ) : (
          <>
            {row ? (
              <p>{row.TenHangHoa} · {row.DonViTinh}</p>
            ) : (
              <label className="field">
                Nguyên liệu
                <select className="select" name="maHangHoa" defaultValue="" required disabled={busy}>
                  <option value="" disabled>Chọn hàng hóa</option>
                  {goods.map((good) => (
                    <option key={good.MaHangHoa} value={good.MaHangHoa}>
                      {good.TenHangHoa} ({good.DonViTinh} · {good.LoaiHang} · {good.TrangThaiSuDung})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="form-row-2">
              <label className="field">
                Định lượng
                <input
                  className="input"
                  name="dinhLuong"
                  inputMode="decimal"
                  pattern="[0-9]{1,12}([.,][0-9]{1,6})?"
                  aria-describedby={doseHintId}
                  defaultValue={row?.DinhLuongCoSo ?? ''}
                  required
                  disabled={busy}
                />
                <span className="field-hint" id={doseHintId}>Tối đa 6 chữ số thập phân. Ví dụ 0,500001.</span>
              </label>
              <label className="field">
                Loại định lượng
                <select className="select" name="loaiDinhLuong" defaultValue={row?.LoaiDinhLuong ?? 'CoDinh'} disabled={busy}>
                  {Object.entries(dosageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div>
          </>
        )}
        <div className="modal-footer">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Hủy</button>
          <button className={`btn ${removing ? 'btn-danger' : 'btn-primary'}`} type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RecipesForSize({ itemCode, size, disabled, onBusyChange }) {
  const [versions, setVersions] = useState([]);
  const [goods, setGoods] = useState([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const read = useRef(null);

  const reload = useCallback(async () => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    const { signal } = controller;
    setLoading(true);
    setLoadError('');
    try {
      const [versionResult, goodsResult] = await Promise.all([
        recipes.list(itemCode, size, signal),
        recipes.ingredients(signal),
      ]);
      if (signal.aborted) return;
      setVersions(versionResult.data);
      setGoods(goodsResult.data);
    } catch (error) {
      if (!signal.aborted) setLoadError(errorMessage(error));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [itemCode, size]);

  useEffect(() => {
    reload();
    return () => read.current?.abort();
  }, [reload]);

  const current = versions.find((recipe) => recipe.MaCongThuc === selectedCode) ?? versions[0];
  const status = current && statuses[current.TrangThai];
  const available = goods.filter((good) => !current?.ingredients.some((row) => row.MaHangHoa === good.MaHangHoa));
  const locked = disabled || busy || loading || Boolean(loadError);

  function openDialog(mode, ingredient) {
    setDialogError('');
    setActionError('');
    setNotice('');
    setDialog({ mode, ingredient });
  }

  async function runMutation(task, showError) {
    if (locked) return;
    setBusy(true);
    onBusyChange(true);
    setNotice('');
    showError('');
    try {
      const finish = await task();
      if (read.current.signal.aborted) return;
      finish();
      await reload();
    } catch (error) {
      showError(errorMessage(error));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  function submitDialog(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    if (dialog.mode === 'add' || dialog.mode === 'edit') {
      body.dinhLuong = body.dinhLuong.replace(',', '.');
      if (!/[1-9]/.test(body.dinhLuong)) {
        setDialogError('Định lượng phải lớn hơn 0.');
        return;
      }
    }
    runMutation(async () => {
      switch (dialog.mode) {
        case 'create': {
          const result = await recipes.create({ ...body, maCongThuc: body.maCongThuc.trim(), maMon: itemCode, maSize: size });
          return () => {
            setSelectedCode(result.data.MaCongThuc);
            setDialog(null);
            setNotice('Đã tạo phiên bản nháp.');
          };
        }
        case 'add':
          await recipes.addIngredient(current.MaCongThuc, body);
          break;
        case 'edit':
          await recipes.editIngredient(current.MaCongThuc, dialog.ingredient.MaHangHoa, body);
          break;
        case 'delete':
          await recipes.deleteIngredient(current.MaCongThuc, dialog.ingredient.MaHangHoa);
          break;
      }
      return () => {
        setDialog(null);
        setNotice('Đã cập nhật nguyên liệu.');
      };
    }, setDialogError);
  }

  function changeStatus() {
    const nextStatus = current.TrangThai === 'KichHoat' ? 'Ngung' : 'KichHoat';
    runMutation(async () => {
      await recipes.setStatus(current.MaCongThuc, nextStatus);
      return () => setNotice('Đã cập nhật trạng thái công thức.');
    }, setActionError);
  }

  return (
    <div className="recipe-content" aria-busy={loading || busy}>
      {loading && <p className="field-hint" role="status">Đang tải công thức…</p>}
      {loadError && (
        <div className="alert alert-error">
          <p role="alert">{loadError}</p>
          <button className="btn btn-sm" type="button" disabled={disabled || busy} onClick={reload}>Tải lại công thức</button>
        </div>
      )}
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="toolbar recipe-actions">
        {current && (
          <label className="field recipe-version">
            Phiên bản
            <select
              className="select"
              value={current.MaCongThuc}
              disabled={locked}
              onChange={(event) => {
                setSelectedCode(event.target.value);
                setActionError('');
                setNotice('');
              }}
            >
              {versions.map((recipe) => (
                <option key={recipe.MaCongThuc} value={recipe.MaCongThuc}>
                  {recipe.MaCongThuc} · {statuses[recipe.TrangThai]?.label ?? recipe.TrangThai}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="btn btn-primary btn-sm" type="button" disabled={locked} onClick={() => openDialog('create')}>
          Tạo phiên bản nháp
        </button>
      </div>
      {current ? (
        <>
          <div className="recipe-summary">
            <span className={`badge ${status?.badge ?? 'badge-neutral'}`}>{status?.label ?? current.TrangThai}</span>
            <span className="field-hint">
              {current.TuLuc.replace('T', ' ')} → {current.DenLuc.replace('T', ' ')}
            </span>
            {current.GhiChu && <p className="field-hint">{current.GhiChu}</p>}
          </div>
          {current.ingredients.length ? (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Bảng nguyên liệu công thức">
              <table className="table">
                <thead>
                  <tr><th>Nguyên liệu</th><th>Định lượng</th><th>Loại định lượng</th><th>Thao tác</th></tr>
                </thead>
                <tbody>
                  {current.ingredients.map((row) => (
                    <tr key={row.MaHangHoa}>
                      <td>{row.TenHangHoa} <span className="field-hint">({row.MaHangHoa})</span></td>
                      <td>{row.DinhLuongCoSo.replace(/\.0+$|(\.\d*?[1-9])0+$/, '$1')} {row.DonViTinh}</td>
                      <td>{dosageLabels[row.LoaiDinhLuong]}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-sm" type="button" disabled={locked} onClick={() => openDialog('edit', row)}>Sửa</button>
                          <button className="btn btn-sm btn-danger" type="button" disabled={locked} onClick={() => openDialog('delete', row)}>Xóa</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty-box">Công thức chưa có nguyên liệu.</p>}
          <div className="toolbar">
            <button className="btn btn-sm" type="button" disabled={locked || !available.length} onClick={() => openDialog('add')}>
              Thêm nguyên liệu
            </button>
            <button className="btn btn-sm" type="button" disabled={locked} onClick={changeStatus}>
              {current.TrangThai === 'KichHoat' ? 'Ngừng công thức' : 'Kích hoạt công thức'}
            </button>
          </div>
          {actionError && <div className="alert alert-error" role="alert">{actionError}</div>}
        </>
      ) : !loading && !loadError && <p className="empty-box">Size này chưa có công thức.</p>}
      {dialog && (
        <RecipeDialog
          dialog={dialog}
          goods={available}
          recipe={current}
          error={dialogError}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={submitDialog}
        />
      )}
    </div>
  );
}

export default function RecipePanel({ item, disabled }) {
  const [selectedSize, setSelectedSize] = useState('');
  const [busy, setBusy] = useState(false);
  const size = item.sizes.some((row) => row.maSize === selectedSize) ? selectedSize : item.sizes[0]?.maSize;

  return (
    <section className="recipe-panel" aria-labelledby="recipe-heading">
      <div className="sub-heading">
        <h3 id="recipe-heading">Công thức và định lượng</h3>
        {size && (
          <label className="field">
            Size áp dụng
            <select className="select" value={size} disabled={disabled || busy} onChange={(event) => setSelectedSize(event.target.value)}>
              {item.sizes.map((row) => <option key={row.maSize} value={row.maSize}>{row.maSize}</option>)}
            </select>
          </label>
        )}
      </div>
      {size ? (
        <RecipesForSize key={size} itemCode={item.maMon} size={size} disabled={disabled} onBusyChange={setBusy} />
      ) : <p className="empty-box">Thêm size cho món trước khi tạo công thức.</p>}
    </section>
  );
}
