'use client';
import { useMemo, useState } from 'react';
import { LifeBuoy, Plus, Send } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Btn, EmptyState, ErrorNote, Field, Modal, Skeleton, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import { cn, friendlyError, relTime } from '@/lib/utils';

export default function Support() {
  const { ws, user, profile } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<any | null>(null);
  const [reply, setReply] = useState('');
  const { data, error, loading, reload } = useAsync(async () => { const { data, error } = await sb.from('fu_support_tickets').select('*').eq('workspace_id', ws.id).eq('user_id', user.id).order('created_at', { ascending: false }); if (error) throw error; return data || []; }, [ws.id]);
  const msgs = useAsync(async () => view ? (await sb.from('fu_support_messages').select('*').eq('ticket_id', view.id).order('created_at')).data || [] : [], [view?.id]);

  async function create() {
    if (f.subject.trim().length < 3 || f.body.trim().length < 3) return toast.err('Please add a subject and a message');
    setBusy(true);
    const { error } = await sb.from('fu_support_tickets').insert({ workspace_id: ws.id, user_id: user.id, contact_name: profile.full_name, contact_email: profile.email, subject: f.subject.trim(), body: f.body.trim() });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Ticket created. We will reply by email.'); setOpen(false); setF({ subject: '', body: '' }); reload(true);
  }
  async function send() {
    if (!reply.trim() || !view) return;
    const { error } = await sb.from('fu_support_messages').insert({ ticket_id: view.id, author_id: user.id, body: reply.trim() });
    if (error) return toast.err(friendlyError(error));
    setReply(''); msgs.reload(true);
  }
  return (
    <div>
      <PageHead title="Support" sub="Need help? Open a ticket and we will reply by email." action={<button className="btn-lime" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New ticket</button>} />
      {error && <ErrorNote message={error} onRetry={() => reload()} />}
      {loading ? <Skeleton className="h-32 rounded-3xl" /> : (data || []).length === 0 ? <div className="card"><EmptyState icon={<LifeBuoy className="h-6 w-6" />} title="No tickets yet" body="Questions, bugs or ideas? We read everything." /></div> : (
        <ul className="space-y-2">{data!.map((t: any) => (
          <li key={t.id}><button onClick={() => setView(t)} className="card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:-translate-y-0.5"><div className="min-w-0"><p className="truncate font-bold">{t.subject}</p><p className="text-xs text-muted">{relTime(t.created_at)}</p></div><span className={cn('badge capitalize', t.status === 'resolved' ? 'bg-[#D6F7E8] text-[#0A6B45]' : 'bg-[#FFF0B8] text-black')}>{t.status}</span></button></li>
        ))}</ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New support ticket">
        <div className="space-y-4"><Field label="Subject"><input className="input" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field><Field label="How can we help?"><textarea className="input min-h-[120px]" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field><div className="flex justify-end gap-2"><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button><Btn className="btn-primary" loading={busy} onClick={create}>Submit</Btn></div></div>
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.subject || ''} wide>
        {view && <div className="space-y-3"><p className="rounded-2xl bg-lav p-3 text-sm">{view.body}</p>
          <div className="max-h-64 space-y-2 overflow-y-auto">{(msgs.data || []).map((m: any) => <div key={m.id} className={cn('max-w-[85%] rounded-2xl p-3 text-sm', m.is_staff ? 'bg-lime text-black' : 'ml-auto bg-ink text-page')}>{m.body}<p className="mt-1 text-[10px] opacity-60">{m.is_staff ? 'FollowUp AI team' : 'You'} · {relTime(m.created_at)}</p></div>)}</div>
          {view.status !== 'resolved' && <div className="flex gap-2"><input className="input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" onKeyDown={(e) => e.key === 'Enter' && send()} /><button className="btn-primary !px-3" aria-label="Send" onClick={send}><Send className="h-4 w-4" /></button></div>}</div>}
      </Modal>
    </div>
  );
}
