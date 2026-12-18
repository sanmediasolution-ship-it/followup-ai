'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, Kanban, List, Plus, RotateCcw, Search, Trash2, Upload, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp, useMembers } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { LeadForm } from '@/components/app/LeadForm';
import { LeadDetail } from '@/components/app/LeadDetail';
import { ImportModal } from '@/components/app/ImportModal';
import { Btn, ConfirmModal, EmptyState, ErrorNote, Pagination, Skeleton, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { LEAD_SOURCES, LEAD_STATUSES, PRIORITY_STYLE, STATUS_STYLE } from '@/lib/constants';
import type { Lead } from '@/lib/types';
import { cn, fmtDate, friendlyError, relTime } from '@/lib/utils';
import { download, toCsv } from '@/lib/csv';

const PAGE = 25;
const KANBAN_COL: Record<string, string> = { New: 'bg-[#E4DEFF]', Contacted: 'bg-[#DDF6FB]', Interested: 'bg-[#FFF0B8]', 'Follow-up Required': 'bg-[#FFD3B8]', Converted: 'bg-lime', Lost: 'bg-[#E7E7EE]' };

function LeadsInner() {
  const { ws } = useApp();
  const members = useMembers();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();

  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [source, setSource] = useState('');
  const [assignee, setAssignee] = useState('');
  const [trash, setTrash] = useState(false);
  const [sort, setSort] = useState('created_at:desc');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [detail, setDetail] = useState<Lead | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setDq(q.trim()); setPage(0); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (sp.get('new')) { setEditing(null); setFormOpen(true); } if (sp.get('import')) setImportOpen(true); }, [sp]);

  const load = useCallback(async () => {
    setLoading(true);
    const [col, dir] = sort.split(':');
    let query = sb.from('fu_crm_leads').select('*', { count: 'exact' }).eq('workspace_id', ws.id);
    query = trash ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null);
    if (status) query = query.eq('status', status);
    if (priority) query = query.eq('priority', priority);
    if (source) query = query.eq('source', source);
    if (assignee) query = assignee === 'none' ? query.is('assigned_to', null) : query.eq('assigned_to', assignee);
    if (dq) { const s = dq.replace(/[,()%*\\]/g, ' ').trim(); if (s) query = query.or(`name.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%,category.ilike.%${s}%`); }
    query = query.order(col, { ascending: dir === 'asc', nullsFirst: false });
    query = view === 'kanban' ? query.limit(400) : query.range(page * PAGE, page * PAGE + PAGE - 1);
    const { data, count, error } = await query;
    if (error) setError(friendlyError(error)); else { setError(''); setRows((data || []) as Lead[]); setTotal(count || 0); }
    setLoading(false); setSel(new Set());
  }, [sb, ws.id, trash, status, priority, source, assignee, dq, sort, page, view]);
  useEffect(() => { load(); }, [load]);

  const nameOf = (id: string | null) => (id ? members.find((m) => m.id === id)?.name || '—' : '—');
  const allSel = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function bulk(patch: Record<string, unknown>, msg: string) {
    setBusy(true);
    const { error } = await sb.from('fu_crm_leads').update(patch).in('id', [...sel]);
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok(msg); load();
  }
  async function moveTo(id: string, s: string) {
    const prev = rows;
    setRows((r) => r.map((x) => (x.id === id ? { ...x, status: s } : x)));
    const { error } = await sb.from('fu_crm_leads').update({ status: s }).eq('id', id);
    if (error) { setRows(prev); toast.err(friendlyError(error)); }
  }
  async function exportCsv() {
    setBusy(true);
    let query = sb.from('fu_crm_leads').select('*').eq('workspace_id', ws.id).is('deleted_at', null).order('created_at', { ascending: false }).limit(10000);
    if (sel.size) query = query.in('id', [...sel]);
    const { data, error } = await query;
    setBusy(false);
    if (error || !data) return toast.err(friendlyError(error));
    download(`leads-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(['name', 'phone', 'email', 'category', 'source', 'status', 'priority', 'follow_up_at', 'description', 'created_at'], (data as Lead[]).map((l) => [l.name, l.phone, l.email, l.category, l.source, l.status, l.priority, l.follow_up_at, l.description, l.created_at])));
    sb.rpc('fu_log_export', { p_ws: ws.id, p_count: data.length }).then(() => {});
    toast.ok(`Exported ${data.length} leads`);
  }
  const filtersOn = !!(status || priority || source || assignee || dq);

  return (
    <div>
      <PageHead title={trash ? 'Trash' : 'Leads'} sub={trash ? 'Deleted leads are kept for 30 days, then removed.' : `${total.toLocaleString()} lead${total === 1 ? '' : 's'}`} action={
        <div className="flex flex-wrap gap-2">
          {!trash && <><button className="btn-outline btn-sm" onClick={() => setImportOpen(true)}><Upload className="h-3.5 w-3.5" />Import</button><Btn className="btn-outline btn-sm" loading={busy} onClick={exportCsv}><Download className="h-3.5 w-3.5" />Export</Btn></>}
          <button className="btn-outline btn-sm" onClick={() => { setTrash((t) => !t); setPage(0); }}>{trash ? <><List className="h-3.5 w-3.5" />Back to leads</> : <><Trash2 className="h-3.5 w-3.5" />Trash</>}</button>
          {!trash && <button className="btn-lime" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" />Add lead</button>}
        </div>} />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input className="input !pl-9" placeholder="Search name, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" /></div>
        <select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} aria-label="Status"><option value="">All statuses</option>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input !w-auto" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(0); }} aria-label="Priority"><option value="">Any priority</option>{['high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input !w-auto hidden lg:block" value={source} onChange={(e) => { setSource(e.target.value); setPage(0); }} aria-label="Source"><option value="">All sources</option>{[...LEAD_SOURCES, 'Import'].map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input !w-auto hidden lg:block" value={assignee} onChange={(e) => { setAssignee(e.target.value); setPage(0); }} aria-label="Assignee"><option value="">Anyone</option><option value="none">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <select className="input !w-auto hidden sm:block" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="created_at:desc">Newest</option><option value="created_at:asc">Oldest</option><option value="follow_up_at:asc">Follow-up soonest</option><option value="name:asc">Name A–Z</option></select>
        {filtersOn && <button className="btn-ghost btn-sm" onClick={() => { setQ(''); setStatus(''); setPriority(''); setSource(''); setAssignee(''); }}><X className="h-3.5 w-3.5" />Clear</button>}
        {!trash && <div className="ml-auto flex rounded-full border-[1.5px] border-line/90 p-0.5">{([['table', List], ['kanban', Kanban]] as const).map(([v, I]) => <button key={v} aria-label={v + ' view'} onClick={() => setView(v)} className={cn('grid h-8 w-9 place-items-center rounded-full', view === v ? 'bg-ink text-page' : 'hover:bg-lav')}><I className="h-4 w-4" /></button>)}</div>}
      </div>

      {sel.size > 0 && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="card mb-4 flex flex-wrap items-center gap-2 bg-ink p-3 text-page">
          <b className="text-sm">{sel.size} selected</b>
          {trash ? <Btn className="btn-lime btn-sm" loading={busy} onClick={() => bulk({ deleted_at: null }, 'Restored')}><RotateCcw className="h-3.5 w-3.5" />Restore</Btn> : (
            <>
              <select className="input !w-auto !py-1.5 text-xs text-ink" defaultValue="" onChange={(e) => { if (e.target.value) { bulk({ status: e.target.value }, 'Status updated'); e.target.value = ''; } }}><option value="">Set status…</option>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              <select className="input !w-auto !py-1.5 text-xs text-ink" defaultValue="" onChange={(e) => { if (e.target.value) { bulk({ assigned_to: e.target.value === 'none' ? null : e.target.value }, 'Assigned'); e.target.value = ''; } }}><option value="">Assign to…</option><option value="none">Unassign</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <button className="btn bg-white/15 btn-sm text-white" onClick={exportCsv}>Export selected</button>
              <button className="btn-danger btn-sm" onClick={() => setConfirmDel(true)}>Delete</button>
            </>
          )}
          <button className="ml-auto text-xs underline" onClick={() => setSel(new Set())}>Clear</button>
        </motion.div>
      )}

      {error && <ErrorNote message={error} onRetry={load} />}

      {loading ? <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14 rounded-2xl" />)}</div> : rows.length === 0 ? (
        <div className="card"><EmptyState title={filtersOn ? 'No leads match your filters' : trash ? 'Trash is empty' : 'No leads yet'} body={filtersOn ? 'Try clearing a filter.' : trash ? undefined : 'Add your first lead or import a CSV from Excel or Google Sheets.'} action={!filtersOn && !trash ? <div className="flex gap-2"><button className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}>Add lead</button><button className="btn-outline" onClick={() => setImportOpen(true)}>Import CSV</button></div> : undefined} /></div>
      ) : view === 'kanban' && !trash ? (
        <div className="hide-scroll -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
          {LEAD_STATUSES.map((st) => {
            const items = rows.filter((r) => r.status === st);
            return (
              <div key={st} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData('text/plain'); if (id) moveTo(id, st); }} className={cn('card w-[270px] shrink-0 p-2.5 text-black', KANBAN_COL[st])}>
                <div className="mb-2 flex items-center justify-between px-1.5"><p className="text-sm font-extrabold">{st}</p><span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-bold text-white">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((l) => (
                    <motion.div layout key={l.id} draggable onDragStart={(e: any) => e.dataTransfer.setData('text/plain', l.id)} onClick={() => setDetail(l)} whileHover={{ y: -2 }} className="cursor-grab rounded-2xl border-[1.5px] border-black bg-white p-3 text-sm active:cursor-grabbing">
                      <p className="font-bold">{l.name}</p>{l.phone && <p className="text-xs text-black/60">{l.phone}</p>}
                      <div className="mt-2 flex items-center justify-between gap-1"><span className={cn('badge border-transparent capitalize', PRIORITY_STYLE[l.priority])}>{l.priority}</span>{l.follow_up_at && <span className="text-[10px] font-bold text-black/60">{relTime(l.follow_up_at)}</span>}</div>
                      <select aria-label="Move lead" onClick={(e) => e.stopPropagation()} className="mt-2 w-full rounded-lg border border-black/20 bg-white px-1.5 py-1 text-[11px] sm:hidden" value={l.status} onChange={(e) => moveTo(l.id, e.target.value)}>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                    </motion.div>
                  ))}
                  {items.length === 0 && <p className="px-2 py-6 text-center text-xs font-semibold opacity-50">Drop leads here</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="w-full min-w-[820px]">
            <thead className="border-b-[1.5px] border-line/20 bg-lav/50"><tr><th className="th w-10"><input aria-label="Select all" type="checkbox" className="accent-violet" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((r) => r.id)))} /></th>{['Lead', 'Status', 'Priority', 'Source', 'Follow-up', 'Assigned', 'Added'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id} className="cursor-pointer border-b border-line/10 transition hover:bg-lav/40" onClick={() => !trash && setDetail(l)}>
                  <td className="td" onClick={(e) => e.stopPropagation()}><input aria-label={`Select ${l.name}`} type="checkbox" className="accent-violet" checked={sel.has(l.id)} onChange={() => toggle(l.id)} /></td>
                  <td className="td"><p className="font-bold">{l.name}</p><p className="text-xs text-muted">{l.phone || l.email || '—'}</p></td>
                  <td className="td"><span className={cn('badge border-transparent', STATUS_STYLE[l.status])}>{l.status}</span></td>
                  <td className="td"><span className={cn('badge border-transparent capitalize', PRIORITY_STYLE[l.priority])}>{l.priority}</span></td>
                  <td className="td text-xs">{l.source}</td>
                  <td className="td text-xs">{l.follow_up_at ? <span className={new Date(l.follow_up_at) < new Date() && !['Converted', 'Lost'].includes(l.status) ? 'font-bold text-bad' : ''}>{relTime(l.follow_up_at)}</span> : '—'}</td>
                  <td className="td text-xs">{nameOf(l.assigned_to)}</td>
                  <td className="td text-xs text-muted">{fmtDate(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} pages={Math.ceil(total / PAGE)} onPage={setPage} />
        </div>
      )}
      {view === 'kanban' && total > 400 && <p className="mt-2 text-xs text-muted">Showing the 400 most recent matches. Use filters or table view for the rest.</p>}

      <LeadForm open={formOpen} onClose={() => { setFormOpen(false); if (sp.get('new')) router.replace('/app/leads'); }} lead={editing} onSaved={load} />
      <LeadDetail lead={detail} onClose={() => setDetail(null)} onEdit={(l) => { setEditing(l); setFormOpen(true); }} onChanged={load} />
      <ImportModal open={importOpen} onClose={() => { setImportOpen(false); if (sp.get('import')) router.replace('/app/leads'); }} onDone={load} />
      <ConfirmModal open={confirmDel} onClose={() => setConfirmDel(false)} danger busy={busy} title={`Delete ${sel.size} lead(s)?`} body="They move to Trash and can be restored for 30 days." confirmLabel="Move to trash" onConfirm={async () => { await bulk({ deleted_at: new Date().toISOString() }, 'Moved to trash'); setConfirmDel(false); }} />
    </div>
  );
}
export default function LeadsPage() { return <Suspense><LeadsInner /></Suspense>; }
