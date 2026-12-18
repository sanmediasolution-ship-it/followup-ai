'use client';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BellRing, Check, MessageCircle, Plus, X } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Btn, EmptyState, ErrorNote, Field, Modal, Skeleton, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Reminder } from '@/lib/types';
import { cn, fmtDateTime, friendlyError, localToIso, relTime } from '@/lib/utils';

type Row = Reminder & { fu_crm_leads?: { name: string; phone: string | null; status: string } | null };

export default function FollowUps() {
  const { ws, tz } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [tab, setTab] = useState<'overdue' | 'today' | 'upcoming' | 'done'>('today');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', due: '', leadId: '' });
  const [busy, setBusy] = useState(false);

  const { data, error, loading, reload } = useAsync(async () => {
    const [r, l] = await Promise.all([
      sb.from('fu_follow_up_reminders').select('*, fu_crm_leads(name,phone,status)').eq('workspace_id', ws.id).order('due_at').limit(500),
      sb.from('fu_crm_leads').select('id,name').eq('workspace_id', ws.id).is('deleted_at', null).order('name').limit(500),
    ]);
    if (r.error) throw r.error;
    return { rows: (r.data || []) as unknown as Row[], leads: (l.data || []) as { id: string; name: string }[] };
  }, [ws.id]);

  const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso));
  const today = day(new Date().toISOString());
  const groups = useMemo(() => {
    const pend = (data?.rows || []).filter((r) => r.status === 'pending');
    return {
      overdue: pend.filter((r) => day(r.due_at) < today),
      today: pend.filter((r) => day(r.due_at) === today),
      upcoming: pend.filter((r) => day(r.due_at) > today),
      done: (data?.rows || []).filter((r) => r.status === 'completed').reverse().slice(0, 50),
    };
  }, [data, today]); // eslint-disable-line

  async function complete(r: Row) {
    const { error } = await sb.from('fu_follow_up_reminders').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', r.id);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Follow-up completed'); reload(true);
  }
  async function snooze(r: Row, hours: number) {
    const { error } = await sb.from('fu_follow_up_reminders').update({ due_at: new Date(Date.now() + hours * 3600_000).toISOString() }).eq('id', r.id);
    if (error) return toast.err(friendlyError(error));
    toast.ok(hours >= 24 ? 'Snoozed to tomorrow' : `Snoozed ${hours}h`); reload(true);
  }
  async function create() {
    if (f.title.trim().length < 2) return toast.err('Please add a title');
    if (!f.due) return toast.err('Please choose a date and time');
    setBusy(true);
    const { error } = await sb.from('fu_follow_up_reminders').insert({ workspace_id: ws.id, title: f.title.trim(), due_at: localToIso(f.due), lead_id: f.leadId || null });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Reminder added'); setOpen(false); setF({ title: '', due: '', leadId: '' }); reload(true);
  }

  const tabs = [['overdue', 'Overdue'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Done']] as const;
  const list = groups[tab];
  return (
    <div>
      <PageHead title="Follow-ups" sub="Reminders are shown in your time zone." action={<button className="btn-lime" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New reminder</button>} />
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('chip flex items-center gap-2 whitespace-nowrap', tab === k && 'chip-on')}>{l}<span className={cn('rounded-full px-1.5 text-[10px]', k === 'overdue' && groups.overdue.length ? 'bg-bad text-white' : 'bg-ink/10')}>{groups[k].length}</span></button>
        ))}
      </div>
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div> : list.length === 0 ? (
        <div className="card"><EmptyState icon={<BellRing className="h-6 w-6" />} title={tab === 'overdue' ? 'Nothing overdue. Great job!' : tab === 'today' ? 'No follow-ups due today' : tab === 'upcoming' ? 'Nothing upcoming' : 'No completed follow-ups yet'} body="Set a follow-up date on any lead and it appears here automatically." /></div>
      ) : (
        <ul className="space-y-2">
          {list.map((r, i) => (
            <motion.li key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className={cn('card flex flex-wrap items-center justify-between gap-3 p-3.5', tab === 'overdue' && 'border-bad/70')}>
              <div className="min-w-0 flex-1"><p className="truncate font-bold">{r.fu_crm_leads?.name || r.title}</p><p className="truncate text-xs text-muted">{r.title}{r.auto ? ' · auto' : ''} · {fmtDateTime(r.due_at, tz)} ({relTime(r.due_at)})</p></div>
              {tab !== 'done' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.fu_crm_leads?.phone && <a className="btn-outline btn-sm" href={`https://wa.me/${r.fu_crm_leads.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>}
                  <button className="btn-ghost btn-sm" onClick={() => snooze(r, 1)}>+1h</button><button className="btn-ghost btn-sm" onClick={() => snooze(r, 24)}>Tomorrow</button>
                  <button className="btn-primary btn-sm" onClick={() => complete(r)}><Check className="h-3.5 w-3.5" />Done</button>
                </div>
              ) : <span className="badge bg-[#D6F7E8] text-[#0A6B45]"><Check className="h-3 w-3" />Completed</span>}
            </motion.li>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New reminder">
        <div className="space-y-4">
          <Field label="What to do"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Call back about the quotation" autoFocus /></Field>
          <Field label="When"><input className="input" type="datetime-local" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
          <Field label="Lead (optional)"><select className="input" value={f.leadId} onChange={(e) => setF({ ...f, leadId: e.target.value })}><option value="">No lead</option>{(data?.leads || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          <div className="flex justify-end gap-2"><button className="btn-outline" onClick={() => setOpen(false)}><X className="h-4 w-4" />Cancel</button><Btn className="btn-primary" loading={busy} onClick={create}>Add reminder</Btn></div>
        </div>
      </Modal>
    </div>
  );
}
