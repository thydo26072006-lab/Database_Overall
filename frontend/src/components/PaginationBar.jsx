import { useState } from 'react';
import { Icon } from './Icons.jsx';

export function usePagination(rows, filterKey) {
  const [pageSize, setSize] = useState(10);
  const [position, setPosition] = useState(null);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(position?.key === filterKey ? position.page : 1, pageCount);
  const offset = (page - 1) * pageSize;
  const setPage = next => setPosition({ key: filterKey, page: next });
  return {
    visible: rows.slice(offset, offset + pageSize),
    bar: { page, pageCount, offset, total: rows.length, pageSize, setPage, setPageSize: size => { setSize(size); setPage(1); } },
    reveal: (index, key = filterKey) => setPosition({ key, page: Math.floor(Math.max(0, index) / pageSize) + 1 }),
  };
}

export default function PaginationBar({ page, pageCount, offset, total, pageSize, setPage, setPageSize }) {
  return (
    <div className="kv-pagination">
      <label>Số dòng mỗi trang
        <select value={pageSize} onChange={event => setPageSize(Number(event.target.value))}>
          {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
        </select>
      </label>
      <span>Hiển thị {total ? offset + 1 : 0}–{Math.min(total, offset + pageSize)} trong tổng {total}</span>
      <div className="kv-pager">
        <button type="button" className="kv-btn kv-icon-button" aria-label="Trang trước" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <Icon name="left" />
        </button>
        <span aria-label={`Trang ${page} trên ${pageCount}`}>{page} / {pageCount}</span>
        <button type="button" className="kv-btn kv-icon-button" aria-label="Trang sau" disabled={page === pageCount} onClick={() => setPage(page + 1)}>
          <Icon name="right" />
        </button>
      </div>
    </div>
  );
}
