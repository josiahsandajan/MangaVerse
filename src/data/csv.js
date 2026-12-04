function csvCell(value) {
  let text = String(value ?? '');
  // Keep formula-like titles and list names as spreadsheet text.
  if (/^\s*[=+@\-\uFF1D\uFF0B\uFF20\uFF0D]/u.test(text)) text = '\t' + text;
  else if (/^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function createCsv(headers, rows) {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function downloadCsv(filename, headers, rows) {
  const file = new Blob([createCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
