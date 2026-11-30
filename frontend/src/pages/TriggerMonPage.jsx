import ConfirmDialog from '../components/ConfirmDialog.jsx';
import StockDialog from '../components/StockDialog.jsx';
import { apiClient } from '../services/apiClient.js';
import RecipePanel from '../components/RecipePanel.jsx';
import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react';
import { triggerMonApi } from '../services/triggerMon.js';
import StatusBadge from '../components/StatusBadge.jsx';
import MonCreateDialog from '../components/MonCreateDialog.jsx';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import { Icon } from '../components/Icons.jsx';
import { exportCsv } from '../utils/exportCsv.js';
import './triggerMon.css';

const types = { DoUong: 'Đồ uống', DoAn: 'Đồ ăn', Topping: 'Topping' };
const statuses = { NgungBan: 'Ngừng bán', DangBan: 'Đang bán' };
const regularSizeCodes = ['S', 'M', 'L'];
const toppingSizeCodes = ['TC'];
const defaultFilters = { search: '', types: [], category: '', size: '', status: '' };
const priceInDong = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const portions = new Intl.NumberFormat('vi-VN');
const itemColumns = [
  ['maMon', 'Mã món'], ['tenMon', 'Tên món'], ['tenDanhMuc', 'Nhóm món'],
  ['typeLabel', 'Loại món'], ['priceLabel', 'Giá bán'], ['statusLabel', 'Trạng thái'],
];

function priceLabel(sizes) {
  if (!sizes.length) return '—';
  const values = sizes.map(row => Number(row.giaBan));
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? priceInDong.format(low) : `${priceInDong.format(low)} – ${priceInDong.format(high)}`;
}

function ItemStatus({ value }) {
  return <StatusBadge active={value === 'DangBan'} inactiveWarning>{statuses[value]}</StatusBadge>;
}

function Info({ item }) {
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    apiClient('/trigger-mon/mon-phan-tich', { signal: controller.signal })
      .then(rows => setAnalysis(rows.filter(row => row.MaMon === item.maMon)))
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [item.maMon]);
  const fields = [
    ['Mã món', item.maMon], ['Tên món', item.tenMon], ['Nhóm món', item.tenDanhMuc], ['Loại món', types[item.loaiMon]],
    ['Trạng thái', <ItemStatus value={item.trangThaiKinhDoanh} />],
    ['Size đang bán / tổng size', `${item.sizes.filter(row => row.trangThaiSize === 'DangBan').length} / ${item.sizes.length}`],
    ['Khoảng giá', priceLabel(item.sizes)],
  ];
  return (
    <>
      <dl className="mon-info">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {error && <p role="alert" className="kv-alert kv-error">{error}</p>}
      {analysis?.length > 0 && <div className="kv-scroll"><table className="kv-table">
        <thead><tr>{['Size','Giá vốn ước tính','Lợi nhuận gộp','Tỷ lệ giá vốn','Số phần pha được'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{analysis.map(row => <tr key={row.MaSize}><th scope="row">{row.MaSize}</th>
          <td>{row.GiaVon == null ? '—' : priceInDong.format(row.GiaVon)}</td>
          <td>{row.LoiNhuan == null ? '—' : priceInDong.format(row.LoiNhuan)}</td>
          <td>{row.TyLeGiaVon == null ? '—' : row.TyLeGiaVon + '%'}</td><td>{row.SoPhan ?? '—'}</td>
        </tr>)}</tbody>
      </table></div>}
      <p className="kv-muted mon-sql-note">SQL Server tạo size mặc định bằng <code>trg_N2_Mon_TaoSizeMacDinh</code> và kiểm tra loại size bằng <code>trg_N2_Size_DungLoai</code>.</p>
    </>
  );
}

export default function TriggerMonPage({ navigate }) {
  const titleId = useId();
  const detailId = useId();
  const sizeErrorId = useId();
  const [data, setData] = useState({ items: [], categories: [] });
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedCode, setSelectedCode] = useState(null);
  const [tab, setTab] = useState('sizes');
  const [editCode, setEditCode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [itemEditor, setItemEditor] = useState(null);
  const [itemError, setItemError] = useState('');
  const [sizeToDelete, setSizeToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const activeRead = useRef(null);

  const load = useCallback(async () => {
    activeRead.current?.abort();
    const controller = new AbortController();
    activeRead.current = controller;
    const { signal } = controller;
    setLoading(true);
    setLoadError('');
    try {
      const [items, categories] = await Promise.all([triggerMonApi.list(signal), triggerMonApi.categories(signal)]);
      if (!signal.aborted) { setData({ items, categories }); return items; }
    } catch (error) {
      if (!signal.aborted) setLoadError(error.message);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => activeRead.current?.abort();
  }, [load]);

  const query = normalizeSearch(filters.search);
  const filtered = data.items.filter(item =>
    normalizeSearch(item.maMon + ' ' + item.tenMon).includes(query) &&
    (!filters.types.length || filters.types.includes(item.loaiMon)) &&
    (!filters.category || filters.category === item.maDanhMuc) &&
    (!filters.size || item.sizes.some(size => size.maSize === filters.size)) &&
    (!filters.status || filters.status === item.trangThaiKinhDoanh));
  const { visible, bar, reveal } = usePagination(filtered, JSON.stringify(filters));
  const selected = data.items.find(item => item.maMon === selectedCode);
  const editing = selected?.sizes.find(size => size.maSize === editCode);
  const allowedSizes = selected?.loaiMon === 'Topping' ? toppingSizeCodes : regularSizeCodes;
  const availableSizes = allowedSizes.filter(code => !selected?.sizes.some(size => size.maSize === code));
  const locked = busy || loading || Boolean(loadError);

  function clearPanelFeedback() {
    setFeedback(current => current?.panel ? null : current);
  }

  function selectItem(code) {
    clearPanelFeedback();
    setSelectedCode(code);
    setEditCode(null);
    setTab('sizes');
  }

  function updateFilter(key, value) {
    setFilters(current => ({ ...current, [key]: value }));
  }

  async function run(action, message, { addingSize = false, onError = setFeedback } = {}) {
    if (locked) return false;
    setBusy(true);
    setFeedback(null);
    try {
      await action();
      setFeedback({ message, panel: true });
      return true;
    } catch (error) {
      onError({
        message: error.code != null ? `${error.message} (${error.code})` : error.message,
        error: true, panel: true, invalidSize: addingSize && String(error.code) === '51213',
      });
      return false;
    } finally {
      await load();
      setBusy(false);
    }
  }

  async function createItem(fields) {
    if (locked) return;
    setBusy(true);
    setFeedback(null);
    setCreateError(null);
    const code = fields.maMon.trim();
    try {
      const created = await triggerMonApi.create({ ...fields, maMon: code });
      const savedCode = created?.MaMon ?? code;
      const items = await load();
      setFilters(defaultFilters);
      reveal(items?.findIndex(item => item.maMon === savedCode) ?? -1, JSON.stringify(defaultFilters));
      selectItem(savedCode);
      setCreateOpen(false);
      setFeedback({ message: `Đã thêm món ${savedCode}.` });
    } catch (error) {
      setCreateError(error);
    } finally {
      setBusy(false);
    }
  }

  async function saveSize(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const code = editing?.maSize ?? fields.get('maSize');
    const payload = {
      giaBan: Number(fields.get('giaBan')), trangThaiSize: fields.get('trangThaiSize'),
    };
    const action = editing ? () => triggerMonApi.setSize(selected.maMon, code, payload)
      : () => triggerMonApi.addSize(selected.maMon, { ...payload, maSize: code });
    const verb = editing ? 'cập nhật' : 'thêm';
    if (await run(action, `Đã ${verb} size ${code} của ${selected.maMon}.`, { addingSize: !editing })) {
      setEditCode(null);
      form.reset();
    }
  }

  async function deleteSize() {
    setDeleteError(null);
    const code = sizeToDelete;
    if (await run(() => triggerMonApi.deleteSize(selected.maMon, code), `Đã xóa size ${code} của ${selected.maMon}.`,
      { onError: setDeleteError })) {
      setEditCode(null);
      setSizeToDelete(null);
    }
  }

  function changeStatus() {
    const selling = selected.trangThaiKinhDoanh !== 'DangBan';
    run(() => triggerMonApi.setStatus(selected.maMon, selling ? 'DangBan' : 'NgungBan'),
      `Đã ${selling ? 'bật bán' : 'ngừng bán'} món ${selected.maMon}.`);
  }

  function exportResults() {
    exportCsv('mon-va-size.csv', itemColumns, filtered.map(item => ({
      ...item, typeLabel: types[item.loaiMon], priceLabel: priceLabel(item.sizes), statusLabel: statuses[item.trangThaiKinhDoanh],
    })));
  }

  function message(entry, id) {
    return <p id={id} className={`kv-alert${entry.error ? ' kv-error' : ''}`} role={entry.error ? 'alert' : 'status'}>{entry.message}</p>;
  }

  return (
    <section className="kv-shell" aria-labelledby={titleId}>
      <header className="kv-page-head">
        <h1 id={titleId}>Quản lý món và size</h1>
        <p>Quản lý thực đơn, giá bán và trạng thái theo từng size.</p>
      </header>
      <div className="kv-split">
        <FilterSidebar label="Bộ lọc món">
          <fieldset>
            <legend>Loại thực đơn</legend>
            {Object.entries(types).map(([code, label]) => (
              <label className="kv-check" key={code}>
                <input type="checkbox" checked={filters.types.includes(code)} onChange={event => updateFilter('types',
                  event.target.checked ? [...filters.types, code] : filters.types.filter(type => type !== code))} />{label}
              </label>
            ))}
          </fieldset>
          <label className="kv-field">Nhóm món
            <select value={filters.category} onChange={event => updateFilter('category', event.target.value)}>
              <option value="">Tất cả nhóm món</option>
              {data.categories.map(row => <option key={row.maDanhMuc} value={row.maDanhMuc}>{row.tenDanhMuc}</option>)}
            </select>
          </label>
          <a className="mon-filter-link" href="/danh-muc-mon" onClick={navigate}>Quản lý danh mục</a>
          <label className="kv-field">Thuộc tính size
            <select value={filters.size} onChange={event => updateFilter('size', event.target.value)}>
              <option value="">Tất cả size</option>
              {[...regularSizeCodes, ...toppingSizeCodes].map(code => <option key={code}>{code}</option>)}
            </select>
          </label>
          <fieldset>
            <legend>Trạng thái</legend>
            {[['', 'Tất cả'], ...Object.entries(statuses)].map(([code, label]) => (
              <label className="kv-check" key={code}><input type="radio" name="item-status" checked={filters.status === code}
                onChange={() => updateFilter('status', code)} />{label}</label>
            ))}
          </fieldset>
          {(filters.types.length > 0 || filters.search || filters.category || filters.size || filters.status) &&
            <ActionButton icon="close" onClick={() => setFilters(defaultFilters)}>Xóa bộ lọc</ActionButton>}
        </FilterSidebar>

        <div className="kv-main" aria-busy={loading || busy}>
          {feedback && (!feedback.panel || !visible.some(item => item.maMon === selectedCode)) && !feedback.invalidSize && message(feedback)}
          {loadError && <p className="kv-alert kv-error" role="alert">Không tải được dữ liệu. {loadError}</p>}
          <div className="kv-card kv-table-card">
            <div className="kv-toolbar">
              <SearchField label="Theo mã hoặc tên món…" value={filters.search} onChange={value => updateFilter('search', value)} />
              <ActionButton icon="plus" primary disabled={locked} onClick={() => { setCreateError(null); setCreateOpen(true); }}>Món mới</ActionButton>
              <ActionButton icon="reload" disabled={loading || busy} onClick={load}>Tải lại</ActionButton>
              <ActionButton icon="download" disabled={loading || !filtered.length} onClick={exportResults}>Xuất CSV</ActionButton>
            </div>
            <div className="kv-scroll" role="region" aria-label="Bảng món" tabIndex={0}>
              <table className="kv-table mon-table" aria-label="Danh sách món">
                <thead><tr><th scope="col" className="mon-expand-column"><span className="mon-sr-only">Chi tiết</span></th>
                  {itemColumns.map(([key, label]) => <th scope="col" key={key}>{label}</th>)}
                </tr></thead>
                <tbody>
                  {visible.map(item => {
                    const open = item.maMon === selectedCode;
                    const toggle = () => { if (!busy) selectItem(open ? null : item.maMon); };
                    return (
                      <Fragment key={item.maMon}>
                        <tr className={open ? 'mon-row mon-open' : 'mon-row'} onClick={toggle}>
                          <td><button type="button" className="kv-btn kv-icon-button" aria-label={`Xem size món ${item.maMon}`} aria-expanded={open}
                            aria-controls={open ? detailId : undefined} disabled={busy}
                            onClick={event => { event.stopPropagation(); toggle(); }}><Icon name={open ? 'down' : 'right'} /></button></td>
                          <td><code className="kv-code">{item.maMon}</code></td>
                          <th scope="row">{item.tenMon}</th>
                          <td>{item.tenDanhMuc}</td>
                          <td><span className="kv-tag">{types[item.loaiMon]}</span></td>
                          <td className="mon-price">{priceLabel(item.sizes)}</td>
                          <td><ItemStatus value={item.trangThaiKinhDoanh} /></td>
                        </tr>
                        {open && (
                          <tr className="mon-expanded"><td colSpan={7}>
                            <section className="mon-detail" id={detailId} aria-label={`Chi tiết ${item.tenMon}`}>
                              <div className="mon-detail-head">
                                <h2>{item.tenMon}</h2>
                                <div className="mon-tab-strip" role="group" aria-label="Nội dung chi tiết">
                                  <button type="button" aria-pressed={tab === 'sizes'} onClick={() => setTab('sizes')}>Size &amp; Giá bán</button>
                                  <button type="button" aria-pressed={tab === 'info'} onClick={() => setTab('info')}>Thông tin món</button>
                                  <button type="button" aria-pressed={tab === 'recipe'} onClick={() => setTab('recipe')}>Công thức &amp; Định lượng</button>
                                </div>
                              </div>
                              {feedback?.panel && !feedback.invalidSize && message(feedback)}
                              {tab === 'info' ? <Info item={item} /> : tab === 'recipe' ? (
                                <RecipePanel key={item.maMon} item={item} />
                              ) : (
                                <>
                                  {item.sizes.length ? (
                                    <div className="kv-scroll" tabIndex={0} role="region" aria-label="Bảng size">
                                      <table className="kv-table mon-size-table" aria-label={`Danh sách size của ${item.maMon}`}>
                                        <thead><tr>{['Size', 'Giá bán', 'Ước tính pha được', 'Trạng thái', 'Thao tác'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
                                        <tbody>
                                          {item.sizes.map(size => (
                                            <tr key={size.maSize}>
                                              <th scope="row">{size.maSize}</th><td>{priceInDong.format(size.giaBan)}</td>
                                              <td>{size.soPhanCoTheLam == null ? 'Chưa có công thức' : portions.format(BigInt(size.soPhanCoTheLam)) + ' phần'}</td>
                                              <td><ItemStatus value={size.trangThaiSize} /></td><td><div className="kv-row-actions">
                                                <ActionButton icon="edit" aria-label={`Sửa size ${size.maSize}`} disabled={locked} onClick={() => { clearPanelFeedback(); setEditCode(size.maSize); }}>Sửa</ActionButton>
                                                <button type="button" className="kv-btn kv-danger" aria-label={`Xóa size ${size.maSize}`} disabled={locked} onClick={() => { setDeleteError(null); setSizeToDelete(size.maSize); }}><Icon name="delete" />Xóa</button>
                                              </div></td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : <p className="kv-muted">Món chưa có size.</p>}
                                  <p className="kv-muted">Số phần ước tính dựa trên công thức đang hiệu lực và tồn nguyên liệu.</p>
                                  {(editing || availableSizes.length > 0) && (
                                    <form key={editing?.maSize ?? 'new'} onSubmit={saveSize} aria-label={editing ? `Sửa size ${editing.maSize}` : 'Thêm size'}>
                                      <fieldset className="kv-fields mon-edit-fields" disabled={locked}>
                                        <legend>{editing ? `Sửa size ${editing.maSize}` : 'Thêm size'}</legend>
                                        {!editing && <label className="kv-field">Size
                                          <select name="maSize" aria-invalid={feedback?.invalidSize || undefined}
                                            aria-describedby={feedback?.invalidSize ? sizeErrorId : undefined} onChange={clearPanelFeedback}>
                                            {availableSizes.map(code => <option key={code}>{code}</option>)}
                                          </select>
                                        </label>}
                                        <label className="kv-field">Giá bán (đồng)<input name="giaBan" type="number" min="0" max={Number.MAX_SAFE_INTEGER} step="1" defaultValue={editing?.giaBan ?? 0} required /></label>
                                        <label className="kv-field">Trạng thái size
                                          <select name="trangThaiSize" defaultValue={editing?.trangThaiSize ?? 'NgungBan'}>
                                            {Object.entries(statuses).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
                                          </select>
                                        </label>
                                        <button type="submit" className="kv-btn kv-primary">{editing ? 'Lưu size' : 'Thêm size'}</button>
                                        {editing && <ActionButton onClick={() => { clearPanelFeedback(); setEditCode(null); }}>Bỏ qua</ActionButton>}
                                      </fieldset>
                                      {feedback?.invalidSize && message(feedback, sizeErrorId)}
                                    </form>
                                  )}
                                </>
                              )}
                              <footer className="mon-detail-footer">
                                <ActionButton icon="edit" disabled={locked} onClick={() => { setItemError(''); setItemEditor(item); }}>Chỉnh sửa</ActionButton>
                                <ActionButton icon="power" primary disabled={locked} onClick={changeStatus}>
                                  {item.trangThaiKinhDoanh === 'DangBan' ? 'Ngừng bán món' : 'Bật bán món'}
                                </ActionButton>
                              </footer>
                            </section>
                          </td></tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!visible.length && <p className="kv-empty" role="status">{loading ? 'Đang tải thực đơn…' : loadError ? 'Tải lại để xem thực đơn.' : data.items.length ? 'Không có món phù hợp.' : 'Chưa có món.'}</p>}
            <PaginationBar {...bar} />
          </div>
        </div>
      </div>
      {itemEditor && <StockDialog title="Chỉnh sửa món" busy={busy} error={itemError} onClose={() => setItemEditor(null)}
        onSave={async form => {
          setBusy(true); setItemError('');
          try {
            await apiClient('/trigger-mon/mon/' + encodeURIComponent(itemEditor.maMon),
              { method: 'PUT', body: Object.fromEntries(new FormData(form)) });
            setItemEditor(null); await load();
          } catch (e) { setItemError(e.code ? e.message + ' (' + e.code + ')' : e.message); }
          finally { setBusy(false); }
        }}>
        <div className="stock-form">
          <label>Tên món<input name="tenMon" required maxLength={200} defaultValue={itemEditor.tenMon} /></label>
          <label>Loại món<select name="loaiMon" defaultValue={itemEditor.loaiMon}>{Object.entries(types).map(([key,label]) =>
            <option value={key} key={key}>{label}</option>)}</select></label>
          <label>Danh mục<select name="maDanhMuc" defaultValue={itemEditor.maDanhMuc}>{data.categories.map(row =>
            <option value={row.maDanhMuc} key={row.maDanhMuc}>{row.tenDanhMuc}</option>)}</select></label>
        </div>
      </StockDialog>}
      {sizeToDelete && selected && <ConfirmDialog title="Xóa size" busy={busy} error={deleteError?.message}
        onConfirm={deleteSize} onCancel={() => setSizeToDelete(null)}>Xóa size {sizeToDelete} của món {selected.maMon}?</ConfirmDialog>}
      {createOpen && <MonCreateDialog types={types} statuses={statuses} categories={data.categories}
        busy={busy} error={createError} onSave={createItem} onCancel={() => setCreateOpen(false)} />}
    </section>
  );
}
