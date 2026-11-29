import { useId, useState } from 'react';
import { Icon } from './Icons.jsx';

export function SearchField({ value, onChange, label }) {
  return (
    <label className="kv-search">
      <Icon name="search" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={event => onChange(event.target.value)} />
    </label>
  );
}

export function ActionButton({ icon, primary = false, children, ...props }) {
  return (
    <button type="button" className={`kv-btn${primary ? ' kv-primary' : ''}`} {...props}>
      {icon && <Icon name={icon} />}{children}
    </button>
  );
}

export function FilterSidebar({ label, mobileLabel = 'Bộ lọc', defaultOpen = false, children }) {
  const filterId = useId();
  const [expanded, setExpanded] = useState(defaultOpen);
  return (
    <aside className="kv-sidebar" aria-label={label}>
      <h2><Icon name="filter" /> Bộ lọc</h2>
      <button type="button" className="kv-btn kv-sidebar-toggle" aria-expanded={expanded}
        aria-controls={filterId} onClick={() => setExpanded(value => !value)}>
        <Icon name="filter" />{mobileLabel}<Icon name={expanded ? 'down' : 'right'} />
      </button>
      <div id={filterId} className={`kv-filter-fields${expanded ? ' kv-filter-open' : ''}`}>{children}</div>
    </aside>
  );
}

export function KpiGrid({ items }) {
  return (
    <div className="kv-kpis">
      {items.map(({ label, value, detail, icon }) => (
        <div className="kv-card kv-kpi" key={label}>
          <span className="kv-kpi-icon"><Icon name={icon} /></span>
          <div>
            <p>{label}</p>
            <strong>{value}</strong>
            {detail && <small>{detail}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function normalizeSearch(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim();
}
