'use client';
import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Btn, Field, Modal, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useApp, useMembers } from './AppContext';
import { LEAD_SOURCES, LEAD_STATUSES, PRIORITIES } from '@/lib/constants';
import type { Lead } from '@/lib/types';
import { emailRe, friendlyError, isoToLocalInput, localToIso } from '@/lib/utils';

const blank = { name: '', phone: '', email: '', category: '', source: 'WhatsApp', description: '', status: 'New', priority: 'medium', assigned_to: '', follow_up: '' };

export function LeadForm({ open, onClose, lead, onSaved }: { open: boolean; onClose: () => void; lead?: Lead | null; onSaved: () => void }) {
  const { ws, user } = useApp();
  const members = useMembers();
  const toast = useToast();
  const [f, setF] = useState(blank);
  const [err, setErr] = useState<Record<string, string>>({});
  const [dupes, setDupes] = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [busy, setBusy] = useState(false);
  const sb = supabaseBrowser();

  useEffect(() => {
    if (!open) return;
    setErr({}); setDupes([]);
    setF(lead ? { name: lead.name, phone: lead.phone || '', email: lead.email || '', category: lead.category || '', source: lead.source, description: lead.description || '', status: lead.status, priority: lead.priority, assigned_to: lead.assigned_to || '', follow_up: isoToLocalInput(lead.follow_up_at) } : blank);
  }, [open, lead]);

  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function save(force = false) {
    const er: Record<string, string> = {};
    if (!f.name.trim()) er.name = 'Name is required';
    if (f.email.trim() && !emailRe.test(f.email.trim())) er.email = 'Enter a valid email';
    if (f.phone.trim() && f.phone.replace(/\D/g, '').length < 6) er.phone = 'Enter a valid phone number';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      if (!force && (f.phone.trim() || f.email.trim())) {
        const { data } = await sb.rpc('fu_find_duplicates', { p_ws: ws.id, p_phone: f.phone || null, p_email: f.email || null, p_exclude: lead?.id ?? null });
        if (Array.isArray(data) && data.length) { setDupes(data as any); setBusy(false); return; }
      }
      const row = {
        name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim().toLowerCase() || null, category: f.category.trim() || null, source: f.source,
        description: f.description.trim() || null, status: f.status, priority: f.priority, assigned_to: f.assigned_to || null, follow_up_at: localToIso(f.follow_up),
      };
      const res = lead ? await sb.from('fu_crm_leads').update(row).eq('id', lead.id) : await sb.from('fu_crm_leads').insert({ ...row, workspace_id: ws.id, created_by: user.id });
      if (res.error) throw res.error;
      toast.ok(lead ? 'Lead updated' : 'Lead added');
      onSaved(); onClose();
    } catch (e) { toast.err(friendlyError(e)); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={lead ? 'Edit lead' : 'Add lead'} wide>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4" noValidate>
        {dupes.length > 0 && (
          <div className="rounded-2xl border-[1.5px] border-black bg-[#FFF0B8] p-3 text-sm text-black">
            <p className="flex items-center gap-2 font-extrabold"><AlertTriangle className="h-4 w-4" />Possible duplicate</p>
            <ul className="mt-1 list-disc pl-5">{dupes.map((d) => <li key={d.id}>{d.name} {d.phone ? `· ${d.phone}` : ''}</li>)}</ul>
            <div className="mt-2 flex gap-2"><button type="button" className="btn-outline btn-sm" onClick={() => setDupes([])}>Edit details</button><Btn type="button" className="btn-primary btn-sm" loading={busy} onClick={() => save(true)}>Save anyway</Btn></div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name *" error={err.name}><input className="input" value={f.name} onChange={set('name')} autoFocus /></Field>
          <Field label="Business / category"><input className="input" value={f.category} onChange={set('category')} /></Field>
          <Field label="Phone / WhatsApp" error={err.phone}><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="+91 98765 43210" /></Field>
          <Field label="Email" error={err.email}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Source"><select className="input" value={f.source} onChange={set('source')}>{LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={f.status} onChange={set('status')}>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Priority"><select className="input capitalize" value={f.priority} onChange={set('priority')}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Assigned to"><select className="input" value={f.assigned_to} onChange={set('assigned_to')}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        </div>
        <Field label="Next follow-up" hint="Creates a reminder in your time zone"><input className="input" type="datetime-local" value={f.follow_up} onChange={set('follow_up')} /></Field>
        <Field label="Description / requirement"><textarea className="input min-h-[90px]" value={f.description} onChange={set('description')} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><Btn type="submit" className="btn-primary" loading={busy && dupes.length === 0}>{lead ? 'Save changes' : 'Add lead'}</Btn></div>
      </form>
    </Modal>
  );
}
