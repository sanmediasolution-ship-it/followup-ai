'use client';
import { useMemo, useState } from 'react';
import { Search, UserCheck } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { EmptyState, ErrorNote, Skeleton } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Lead } from '@/lib/types';
import { fmtDate, initials } from '@/lib/utils';

export default function Customers() {
  const { ws } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(async () => {
    const { data, error } = await sb.from('fu_crm_leads').select('*').eq('workspace_id', ws.id).eq('status', 'Converted').is('deleted_at', null).order('updated_at', { ascending: false }).limit(500);
    if (error) throw error;
    return (data || []) as Lead[];
  }, [ws.id]);
  const rows = (data || []).filter((l) => !q || [l.name, l.phone, l.email, l.category].some((v) => v?.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHead title="Customers" sub="Leads you have converted. Mark a lead as Converted to see it here." />
      <div className="relative mb-4 max-w-md"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input className="input !pl-9" placeholder="Search customers…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div> : rows.length === 0 ? (
        <div className="card"><EmptyState icon={<UserCheck className="h-6 w-6" />} title="No customers yet" body="When you win a deal, change the lead’s status to Converted and it appears here." /></div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((l) => (
            <div key={l.id} className="card p-4 transition hover:-translate-y-1">
              <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl border-[1.5px] border-black bg-lime text-sm font-extrabold text-black">{initials(l.name)}</span><div className="min-w-0"><p className="truncate font-extrabold">{l.name}</p><p className="truncate text-xs text-muted">{l.category || l.source}</p></div></div>
              <div className="mt-3 space-y-0.5 text-xs text-muted">{l.phone && <p>📞 {l.phone}</p>}{l.email && <p className="truncate">✉️ {l.email}</p>}<p>Won {fmtDate(l.updated_at)}</p></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
