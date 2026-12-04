/**
 * Spreadsheet export helpers (no dependencies): download a table as .csv or
 * as an Excel-openable .xls.
 */

type Cell = string | number | null | undefined

/**
 * Cells that start with = + - @ are run as formulas by Excel/Sheets. Activity
 * text includes user-entered names, so prefix those with an apostrophe to keep
 * them plain text (formula injection guard).
 */
function safeText(v: Cell): string {
  const s = v == null ? '' : String(v)
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
}

function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Today's date as YYYY-MM-DD in India time, for file names. */
export function exportDateStamp(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

/** Download rows as a CSV file. A BOM is added so Excel reads UTF-8 correctly. */
export function downloadCsv(filename: string, headers: string[], rows: Cell[][]): void {
  const esc = (v: Cell) => `"${safeText(v).replace(/"/g, '""')}"`
  const lines = [headers, ...rows].map(r => r.map(esc).join(','))
  save(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename)
}

const escHtml = (v: Cell) =>
  safeText(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Download rows as an .xls file. This is an HTML table that Excel opens as a
 * spreadsheet; Excel may show a one-time "format and extension don't match"
 * prompt, which is safe to accept.
 */
export function downloadXls(filename: string, headers: string[], rows: Cell[][], sheetName = 'Sheet1'): void {
  const head = `<tr>${headers.map(h => `<th style="background:#f0e6e3;font-weight:bold">${escHtml(h)}</th>`).join('')}</tr>`
  const body = rows.map(r => `<tr>${r.map(c => `<td>${escHtml(c)}</td>`).join('')}</tr>`).join('')
  const html =
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">' +
    '<head><meta charset="utf-8">' +
    `<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${escHtml(sheetName)}</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->` +
    `</head><body><table border="1">${head}${body}</table></body></html>`
  save(new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' }), filename)
}
