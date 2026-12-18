'use client';
import { useRef, useState } from 'react';
import { FileUp, Download } from 'lucide-react';
import { Btn, Modal, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp } from './AppContext';
import { download, mapRows, parseCsv, toCsv } from '@/lib/csv';
import { friendlyError } from '@/lib/utils';

export function ImportModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { ws } = useApp();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapped, setMapped] = useState<string[]>([]);
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | { imported: number; duplicates: number; invalid: number; over_limit: number }>(null);

  function reset() { setRows([]); setMapped([]); setFile(''); setResult(null); }
  async function pick(f: File | undefined) {
    if (!f) return;
    if (f.size > 2_000_000) return toast.err('File is too large (max 2 MB).');
    if (!/\.csv$|text\/csv|text\/plain/i.test(f.name + f.type)) return toast.err('Please choose a .csv file (export from Excel or Sheets as CSV).');
    const parsed = parseCsv(await f.text());
    if (parsed.length < 2) return toast.err('The file has no data rows.');
    const m = mapRows(parsed);
    if (!('name' in m.mapped)) return toast.err('Could not find a “Name” column. Download the template to see the expected columns.');
    setFile(f.name); setMapped(Object.keys(m.mapped)); setRows(m.rows);
  }
  async function run() {
    setBusy(true);
    try {
      let totals = { imported: 0, duplicates: 0, invalid: 0, over_limit: 0 };
      for (let i = 0; i < rows.length; i += 500) {
        const { data, error } = await supabaseBrowser().rpc('fu_import_leads', { p_ws: ws.id, p_rows: rows.slice(i, i + 500) });
        if (error) throw error;
        const d = data as typeof totals;
        totals = { imported: totals.imported + d.imported, duplicates: totals.duplicates + d.duplicates, invalid: totals.invalid + d.invalid, over_limit: totals.over_limit + d.over_limit };
      }
      setResult(totals); onDone();
    } catch (e) { toast.err(friendlyError(e)); } finally { setBusy(false); }
  }
  const template = () => download('followup-ai-leads-template.csv', toCsv(['name', 'phone', 'email', 'category', 'source', 'status', 'priority', 'description'], [['Priya Sharma', '+919876543210', 'priya@example.com', 'Bridal makeup', 'Instagram', 'New', 'medium', 'Wants a quote for December']]));

  return (
    <Modal open={open} onClose={() => { onClose(); reset(); }} title="Import leads from CSV">
      {result ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-2xl bg-lime p-4 font-bold text-black">{result.imported} lead{result.imported === 1 ? '' : 's'} imported.</p>
          <ul className="space-y-1 text-muted"><li>{result.duplicates} skipped as duplicates</li><li>{result.invalid} skipped (missing name)</li>{result.over_limit > 0 && <li className="font-semibold text-bad">{result.over_limit} not imported: your plan’s lead limit was reached.</li>}</ul>
          <div className="flex justify-end"><button className="btn-primary" onClick={() => { onClose(); reset(); }}>Done</button></div>
        </div>
      ) : (
        <div className="space-y-4">
          <button onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line/40 bg-lav/50 p-8 text-center transition hover:bg-lav">
            <FileUp className="h-8 w-8 text-violet" /><p className="font-bold">{file || 'Drop a CSV here or click to choose'}</p><p className="text-xs text-muted">Max 2 MB. Columns: name, phone, email, category, source, status, priority, description</p>
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          {rows.length > 0 && <div className="rounded-2xl border border-line/20 p-3 text-sm"><p className="font-bold">{rows.length} rows found</p><p className="text-xs text-muted">Matched columns: {mapped.join(', ')}. Duplicates (same phone or email) are skipped automatically.</p></div>}
          <div className="flex flex-wrap items-center justify-between gap-2"><button className="link flex items-center gap-1 text-xs" onClick={template}><Download className="h-3 w-3" />Download template</button><Btn className="btn-primary" disabled={!rows.length} loading={busy} onClick={run}>Import {rows.length || ''} leads</Btn></div>
        </div>
      )}
    </Modal>
  );
}
