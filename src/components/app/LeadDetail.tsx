'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Bot, MessageCircle, Phone, Mail, Send, Trash2, Pencil, CalendarClock } from 'lucide-react';
import { Btn, Modal, Skeleton, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp, useMembers } from './AppContext';
import { useAsync } from '@/hooks/useAsync';
import type { Lead } from '@/lib/types';
import { LEAD_STATUSES, PRIORITY_STYLE, STATUS_STYLE } from '@/lib/constants';
import { cn, fmtDateTime, friendlyError, relTime } from '@/lib/utils';

const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

export function LeadDetail({ lead, onClose, onEdit, onChanged }: { lead: Lead | null; onClose: () => void; onEdit: (l: Lead) => void; onChanged: () => void }) {
  const { user, tz } = useApp();
  const members = useMembers();
  const toast = useToast();
  const sb = supabaseBrowser();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const data = useAsync(async () => {
    if (!lead) return null;
    const [n, a] = await Promise.all([
      sb.from('fu_lead_notes').select('*, fu_profiles(full_name,email)').eq('lead_id', lead.id).order('created_at', { ascending: false }).limit(50),
      sb.from('fu_lead_activities').select('*').eq('lead_id', lead.id).order('created_at', { ascending: false }).limit(50),
    ]);
    return { notes: (n.data || []) as any[], acts: (a.data || []) as any[] };
  }, [lead?.id]);
  const who = (id?: string | null) => members.find((m) => m.id === id)?.name || 'Someone';

  async function addNote() {
    if (!lead || !note.trim()) return;
    setBusy(true);
    const { error } = await sb.from('fu_lead_notes').insert({ workspace_id: lead.workspace_id, lead_id: lead.id, author_id: user.id, body: note.trim() });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    setNote(''); data.reload(true);
  }
  async function setStatus(s: string) {
    if (!lead) return;
    const { error } = await sb.from('fu_crm_leads').update({ status: s }).eq('id', lead.id);
    if (error) return toast.err(friendlyError(error));
    toast.ok(`Marked as ${s}`); onChanged(); data.reload(true); onClose();
  }
  async function remove() {
    if (!lead) return;
    const { error } = await sb.from('fu_crm_leads').update({ deleted_at: new Date().toISOString() }).eq('id', lead.id);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Moved to trash (kept for 30 days)'); onChanged(); onClose();
  }

  return (
    <Modal open={!!lead} onClose={onClose} title={lead?.name || ''} wide>
      {lead && (
        <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2"><span className={cn('badge border-transparent', STATUS_STYLE[lead.status])}>{lead.status}</span><span className={cn('badge border-transparent capitalize', PRIORITY_STYLE[lead.priority])}>{lead.priority}</span><span className="badge">{lead.source}</span></div>
            <ul className="space-y-2 text-sm">
              {lead.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-violet" /><a href={`tel:${lead.phone}`} className="font-semibold">{lead.phone}</a></li>}
              {lead.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-violet" /><a href={`mailto:${lead.email}`} className="font-semibold">{lead.email}</a></li>}
              {lead.category && <li className="text-muted">Business: <b className="text-ink">{lead.category}</b></li>}
              <li className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-violet" />Follow-up: <b>{lead.follow_up_at ? `${fmtDateTime(lead.follow_up_at, tz)} (${relTime(lead.follow_up_at)})` : 'not set'}</b></li>
              <li className="text-muted">Assigned to: <b className="text-ink">{lead.assigned_to ? who(lead.assigned_to) : 'Unassigned'}</b></li>
            </ul>
            {lead.description && <p className="rounded-2xl bg-lav p-3 text-sm">{lead.description}</p>}
            <div className="flex flex-wrap gap-2">
              {lead.phone && <a className="btn-lime btn-sm" href={waLink(lead.phone)} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>}
              <Link className="btn-violet btn-sm" href={`/app/ai?lead=${lead.id}`}><Bot className="h-3.5 w-3.5" />Write with AI</Link>
              <button className="btn-outline btn-sm" onClick={() => { onClose(); onEdit(lead); }}><Pencil className="h-3.5 w-3.5" />Edit</button>
              <button className="btn-ghost btn-sm text-bad" onClick={remove}><Trash2 className="h-3.5 w-3.5" />Delete</button>
            </div>
            <div><p className="label">Move to</p><div className="flex flex-wrap gap-1.5">{LEAD_STATUSES.filter((s) => s !== lead.status).map((s) => <button key={s} onClick={() => setStatus(s)} className="chip">{s}</button>)}</div></div>
          </div>
          <div className="space-y-4">
            <div>
              <p className="label">Add a note</p>
              <div className="flex gap-2"><textarea className="input min-h-[60px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Called, asked to call back after 5 PM…" /><Btn className="btn-primary self-end !px-3" loading={busy} onClick={addNote} aria-label="Add note"><Send className="h-4 w-4" /></Btn></div>
            </div>
            <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
              {data.loading ? <Skeleton className="h-16" /> : (
                <>
                  {(data.data?.notes || []).map((n: any) => <div key={n.id} className="rounded-2xl border border-line/15 bg-card p-3 text-sm"><p>{n.body}</p><p className="mt-1 text-[11px] font-semibold text-muted">{(Array.isArray(n.fu_profiles) ? n.fu_profiles[0] : n.fu_profiles)?.full_name || 'Teammate'} · {relTime(n.created_at)}</p></div>)}
                  <p className="pt-2 text-xs font-bold uppercase tracking-wide text-muted">Activity</p>
                  {(data.data?.acts || []).length === 0 && <p className="text-xs text-muted">No activity yet.</p>}
                  {(data.data?.acts || []).map((a: any) => <p key={a.id} className="text-xs"><b>{who(a.actor_id)}</b> {String(a.type).replace(/_/g, ' ')}{a.detail?.to ? ` → ${a.detail.to}` : ''} <span className="text-muted">· {relTime(a.created_at)}</span></p>)}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
