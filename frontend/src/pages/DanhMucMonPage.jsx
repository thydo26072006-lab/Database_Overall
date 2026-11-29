import { apiClient } from '../services/apiClient.js';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { danhMucMon } from '../services/danhMucMon.js';
import DanhMucMonDialog from '../components/DanhMucMonDialog.jsx';
import { ActionButton, FilterSidebar, SearchField, normalizeSearch } from '../components/DashboardControls.jsx';
import { Icon } from '../components/Icons.jsx';
import PaginationBar, { usePagination } from '../components/PaginationBar.jsx';
import { exportCsv } from '../utils/exportCsv.js';
import './danhMucMon.css';

export default function DanhMucMonPage() {
  const titleId = useId();
  const [rows, setRows] = useState([]);
  const [statistics, setStatistics] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState('');
  const [activeDialog, setActiveDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const lastListRequest = useRef(null);

  const reload = useCallback(async () => {
    lastListRequest.current?.abort();
    const controller = new AbortController();
    lastListRequest.current = controller;
    setLoading(true);
    setLoadError(null);
    setStatistics({});
    apiClient('/danh-muc-mon/thong-ke', { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setStatistics(Object.fromEntries(data.map(row => [row.maDanhMuc, row.soLuaChon])));
    }).catch(() => {});

    try {
      const categories = await danhMucMon.list(controller.signal);
      if (!Array.isArray(categories)) throw new Error('Máy chủ không trả về danh sách danh mục.');
      if (!controller.signal.aborted) setRows(categories);
    } catch (error) {
      if (!controller.signal.aborted) setLoadError(error);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    return () => lastListRequest.current?.abort();
  }, [reload]);

  function openDialog(mode, row) {
    setSaveError(null);
    setActiveDialog({ mode, row });
  }

  async function save(fields) {
    if (busy) return;
    setBusy(true);
    setSaveError(null);
    setNotice('');
    const { mode, row } = activeDialog;

    try {
      if (mode === 'create') {
        const created = await danhMucMon.create(fields);
        setNotice(`Đã thêm danh mục ${created.maDanhMuc}.`);
      } else if (mode === 'edit') {
        await danhMucMon.update(row.maDanhMuc, fields);
        setNotice(`Đã cập nhật danh mục ${row.maDanhMuc}.`);
      } else {
        await danhMucMon.remove(row.maDanhMuc);
        setNotice(`Đã xoá danh mục ${row.maDanhMuc}.`);
      }

      setActiveDialog(null);
      await reload();
    } catch (error) {
      setSaveError(error);
    } finally {
      setBusy(false);
    }
  }

  const defaults = { search: '', level: '', parent: '' };
  const [filters, setFilters] = useState(defaults);
  const change = (key, value) => setFilters(current => ({ ...current, [key]: value }));
  const byCode = new Map(rows.map(row => [row.maDanhMuc, row.tenDanhMuc]));
  const parentCodes = new Set(rows.map(row => row.maDanhMucCha).filter(Boolean));
  const search = normalizeSearch(filters.search);
  const filtered = rows.filter(row =>
    (!filters.level || (filters.level === 'root') === !row.maDanhMucCha) &&
    (!filters.parent || row.maDanhMucCha === filters.parent) &&
    normalizeSearch(row.maDanhMuc + ' ' + row.tenDanhMuc).includes(search));
  const { visible, bar } = usePagination(filtered, JSON.stringify(filters));
  const locked = loading || busy || Boolean(loadError);

  function exportResults() {
    exportCsv('danh-muc-mon.csv', [
      ['maDanhMuc', 'Mã danh mục'], ['tenDanhMuc', 'Tên danh mục'], ['parentName', 'Danh mục cha'], ['soLuaChon', 'Lựa chọn đang bán'],
    ], filtered.map(row => ({ ...row, soLuaChon: statistics[row.maDanhMuc], parentName: byCode.get(row.maDanhMucCha) ?? row.maDanhMucCha })));
  }

  return (
    <section className="kv-shell dm-page" aria-labelledby={titleId}>
      <header className="kv-page-head">
        <h1 id={titleId}>Danh mục món</h1>
        <p>Sắp xếp nhóm món theo danh mục gốc và danh mục con.</p>
      </header>
      <div className="kv-split">
        <FilterSidebar label="Bộ lọc danh mục">
          <fieldset>
            <legend>Cấp danh mục</legend>
            {[['', 'Tất cả'], ['root', 'Danh mục gốc'], ['child', 'Danh mục con']].map(([code, label]) => (
              <label className="kv-check" key={code}>
                <input type="radio" name="category-level" checked={filters.level === code}
                  onChange={() => setFilters(current => ({ ...current, level: code, parent: code === 'root' ? '' : current.parent }))} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="kv-field">Danh mục cha
            <select value={filters.parent} disabled={filters.level === 'root'} onChange={event => change('parent', event.target.value)}>
              <option value="">Tất cả danh mục cha</option>
              {rows.filter(row => parentCodes.has(row.maDanhMuc)).map(row => (
                <option key={row.maDanhMuc} value={row.maDanhMuc}>{row.tenDanhMuc}</option>
              ))}
            </select>
          </label>
          {Object.values(filters).some(Boolean) && <ActionButton icon="close" onClick={() => setFilters(defaults)}>Xóa bộ lọc</ActionButton>}
        </FilterSidebar>

        <div className="kv-main" aria-busy={loading}>
          {notice && <p className="kv-alert" role="status">{notice}</p>}
          {loadError && <p className="kv-alert kv-error" role="alert">
            {loadError.message}{loadError.code != null && ` (Mã lỗi ${loadError.code})`}
            {rows.length > 0 && ' Đang hiển thị dữ liệu lần tải gần nhất.'}
          </p>}
          <div className="kv-card kv-table-card">
            <div className="kv-toolbar">
              <SearchField label="Theo mã hoặc tên danh mục…" value={filters.search} onChange={value => change('search', value)} />
              <ActionButton icon="plus" primary disabled={locked} onClick={() => openDialog('create')}>Thêm danh mục</ActionButton>
              <ActionButton icon="reload" disabled={loading || busy} onClick={reload}>Tải lại</ActionButton>
              <ActionButton icon="download" disabled={loading || filtered.length === 0} onClick={exportResults}>Xuất CSV</ActionButton>
            </div>
            <div className="kv-scroll" role="region" aria-label="Bảng danh mục món" tabIndex={0}>
              <table className="kv-table dm-table" aria-label="Danh sách danh mục món">
                <thead><tr><th scope="col">Mã danh mục</th><th scope="col">Tên danh mục</th><th scope="col">Danh mục cha</th><th scope="col">Lựa chọn đang bán</th><th scope="col">Thao tác</th></tr></thead>
                <tbody>
                  {visible.map(row => (
                    <tr key={row.maDanhMuc}>
                      <td><code className="kv-code">{row.maDanhMuc}</code></td>
                      <th scope="row"><span className="dm-category">{row.tenDanhMuc}<span className="kv-tag">{row.maDanhMucCha ? 'Con' : 'Gốc'}</span></span></th>
                      <td>{row.maDanhMucCha ? byCode.get(row.maDanhMucCha) ?? row.maDanhMucCha : '—'}</td>
                      <td>{statistics[row.maDanhMuc] ?? '—'}</td>
                      <td><div className="kv-row-actions">
                        <ActionButton icon="edit" aria-label={`Sửa ${row.tenDanhMuc}`} disabled={locked} onClick={() => openDialog('edit', row)}>Sửa</ActionButton>
                        <button type="button" className="kv-btn kv-danger" aria-label={`Xoá ${row.tenDanhMuc}`} disabled={locked} onClick={() => openDialog('delete', row)}><Icon name="delete" />Xoá</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visible.length === 0 && <p className="kv-empty" role="status">{loading ? 'Đang tải danh mục…' : loadError ? 'Tải lại để xem danh mục.' : rows.length ? 'Không có danh mục phù hợp.' : 'Chưa có danh mục món.'}</p>}
            <PaginationBar {...bar} />
          </div>
        </div>
      </div>

      {activeDialog && <DanhMucMonDialog {...activeDialog} categories={rows} busy={busy} error={saveError}
        onCancel={() => setActiveDialog(null)} onSave={save} />}
    </section>
  );
}
