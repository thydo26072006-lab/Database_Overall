import { Icon } from './Icons.jsx';

export default function StatusBadge({ active, inactiveWarning, danger, children }) {
  const variant = danger ? 'danger' : active ? 'active' : inactiveWarning ? 'warning' : '';
  return <span className={variant ? 'status-badge status-badge-' + variant : 'status-badge'}><Icon name="dot" />{children}</span>;
}
