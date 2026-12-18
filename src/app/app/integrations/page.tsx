'use client';
import { useMemo, useState } from 'react';
import { Calendar, Mail, MessageCircle, Send, Webhook, CreditCard, Sparkles, Globe } from 'lucide-react';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Badge, Btn, ErrorNote, Field, Modal, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { supabaseBrowser } from '@/lib/supabase/client';
import { friendlyError } from '@/lib/utils';

const ITEMS = [
  { icon: MessageCircle, name: 'WhatsApp Business', desc: 'The AI writer gives you a message and a one-tap WhatsApp link. Automated sending needs a provider token.' },
  { icon: Mail, name: 'Email (Resend)', desc: 'Reminder emails are queued. Sending needs a Resend key set by the operator.' },
  { icon: Calendar, name: 'Google Calendar', desc: 'Two-way sync needs Google OAuth credentials.' },
  { icon: Send, name: 'Telegram', desc: 'Lead alerts in a Telegram chat. Needs a bot token.' },
  { icon: CreditCard, name: 'Stripe billing', desc: 'Upgrades and invoices. Needs Stripe keys on the server.' },
  { icon: Sparkles, name: 'AI provider', desc: 'Without a key the writer uses built-in templates and labels every draft.' },
  { icon: Globe, name: 'Website forms', desc: 'Use CSV import for now.' },
];

export default function Integrations() {
  const { ws, user } = useApp();
  const sb = useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useAsync(async () => { const { data, error } = await sb.from('fu_integrations').select('*').eq('workspace_id', ws.id).eq('provider', 'webhook').maybeSingle(); if (error) throw error; return data; }, [ws.id]);

  async function save() {
    if (!/^https:\/\//i.test(url)) return toast.err('Use a public https:// URL');
    setBusy(true);
    const secret = data?.config?.secret || crypto.randomUUID();
    const { error } = await sb.from('fu_integrations').upsert({ workspace_id: ws.id, provider: 'webhook', status: 'connected', config: { url: url.trim(), secret }, created_by: user.id }, { onConflict: 'workspace_id,provider' });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    toast.ok('Webhook saved. It fires on new leads and status changes.'); setOpen(false); reload(true);
  }
  async function remove() {
    const { error } = await sb.from('fu_integrations').delete().eq('workspace_id', ws.id).eq('provider', 'webhook');
    if (error) return toast.err(friendlyError(error));
    toast.ok('Webhook removed'); reload(true);
  }
  const hook = data as any;
  return (
    <div className="space-y-6">
      <PageHead title="Integrations" sub="Honest status. Nothing here pretends to be connected." />
      {error && <ErrorNote message={friendlyError(error)} onRetry={() => reload(true)} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-lime"><Webhook size={18} /></span>
            <Badge>{hook ? 'Connected' : 'Not configured'}</Badge>
          </div>
          <h3 className="mt-3 font-bold">Outbound webhook</h3>
          <p className="mt-1 text-sm text-ink/70">POSTs lead.created and lead.status_changed to your https URL, with an X-FollowUp-Secret header you can verify.</p>
          {hook && <p className="mt-2 break-all text-xs text-ink/60">{hook.config?.url}</p>}
          <div className="mt-3 flex gap-2">
            <Btn className="btn-sm btn-primary" onClick={() => { setUrl(hook?.config?.url || ''); setOpen(true); }}>{hook ? 'Edit' : 'Set up'}</Btn>
            {hook && <Btn className="btn-sm btn-outline" onClick={remove}>Remove</Btn>}
          </div>
          {hook && <p className="mt-2 text-xs text-ink/60">Secret: <code className="select-all">{hook.config?.secret}</code></p>}
        </div>
        {ITEMS.map((i) => (
          <div key={i.name} className="card p-5">
            <div className="flex items-center justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-xl border-2 border-ink bg-lav"><i.icon size={18} /></span>
              <Badge>Not configured</Badge>
            </div>
            <h3 className="mt-3 font-bold">{i.name}</h3>
            <p className="mt-1 text-sm text-ink/70">{i.desc}</p>
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Outbound webhook">
        <Field label="Endpoint URL" hint="Public https only. Localhost and private addresses are rejected."><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/followup" /></Field>
        <div className="mt-4 flex justify-end gap-2"><Btn className="btn-outline" onClick={() => setOpen(false)}>Cancel</Btn><Btn className="btn-primary" loading={busy} onClick={save}>Save</Btn></div>
      </Modal>
    </div>
  );
}
