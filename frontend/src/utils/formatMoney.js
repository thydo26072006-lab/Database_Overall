const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 });

export const formatVnd = value => value == null ? '—' : vnd.format(value);
