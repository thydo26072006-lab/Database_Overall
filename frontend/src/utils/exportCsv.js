function cell(value) {
  let text = String(value ?? '');
  // Text from users must open as text, including spreadsheet formula prefixes.
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function exportCsv(filename, columns, rows) {
  const csv = [columns.map(([, label]) => cell(label)), ...rows.map(row => columns.map(([key]) => cell(row[key])))]
    .map(line => line.join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
