/** Minimal RFC4180 CSV parser (handles quotes, commas and newlines inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Prevents spreadsheet formula injection when exported data is opened in Excel/Sheets. */
const safe = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const toCsv = (headers: string[], rows: unknown[][]) => [headers.map(safe).join(','), ...rows.map((r) => r.map(safe).join(','))].join('\r\n');

export function download(name: string, content: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ALIASES: Record<string, string[]> = {
  name: ['name', 'full name', 'customer', 'customer name', 'lead', 'lead name', 'contact'],
  phone: ['phone', 'mobile', 'whatsapp', 'phone number', 'mobile number', 'contact number', 'number'],
  email: ['email', 'e-mail', 'email address', 'mail'],
  category: ['category', 'business', 'business category', 'company', 'type'],
  source: ['source', 'lead source', 'channel'],
  description: ['description', 'notes', 'note', 'requirement', 'message', 'details'],
  status: ['status', 'stage'],
  priority: ['priority'],
};
export function mapRows(rows: string[][]) {
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const idx: Record<string, number> = {};
  for (const [k, al] of Object.entries(ALIASES)) { const i = head.findIndex((h) => al.includes(h)); if (i >= 0) idx[k] = i; }
  return { mapped: idx, rows: rows.slice(1).map((r) => Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, (r[i] || '').trim()]))) };
}
