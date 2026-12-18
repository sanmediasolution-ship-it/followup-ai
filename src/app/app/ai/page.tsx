'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Bot, Check, Copy, MessageCircle, Mail, RefreshCw, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '@/components/app/AppContext';
import { PageHead } from '@/components/app/AppShell';
import { Btn, ErrorNote, Field, useToast } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useAsync } from '@/hooks/useAsync';
import { cn } from '@/lib/utils';

const GOALS = [['follow_up', 'Follow-up'], ['first_contact', 'First contact'], ['reminder', 'Appointment reminder'], ['quote_chase', 'Chase a quote'], ['closing', 'Close the deal'], ['thank_you', 'Thank you'], ['reactivate', 'Re-engage']] as const;
const TONES = [['friendly', 'Friendly'], ['professional', 'Professional'], ['persuasive', 'Persuasive'], ['short', 'Short & direct']] as const;

function AIInner() {
  const { ws, limits } = useApp();
  const sp = useSearchParams();
  const toast = useToast();
  const sb = useMemo(() => supabaseBrowser(), []);
  const [leadId, setLeadId] = useState(sp.get('lead') || '');
  const [goal, setGoal] = useState<string>('follow_up');
  const [channel, setChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');
  const [tone, setTone] = useState<string>('friendly');
  const [language, setLanguage] = useState('English');
  const [context, setContext] = useState('');
  const [out, setOut] = useState('');
  const [mode, setMode] = useState<'ai' | 'template' | ''>('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  const leads = useAsync(async () => (await sb.from('fu_crm_leads').select('id,name,phone,email').eq('workspace_id', ws.id).is('deleted_at', null).order('created_at', { ascending: false }).limit(300)).data || [], [ws.id]);
  const usage = useAsync(async () => (await sb.from('fu_ai_usage').select('count').eq('workspace_id', ws.id).eq('period', new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10)).maybeSingle()).data?.count ?? 0, [ws.id]);
  const lead = (leads.data || []).find((l: any) => l.id === leadId) as any;
  useEffect(() => { setOut(''); }, [ws.id]);

  async function generate() {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/ai/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workspaceId: ws.id, leadId: leadId || undefined, goal, channel, tone, language, context: context.trim() || undefined }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error || 'Could not generate'); return; }
      setOut(j.text); setMode(j.mode); usage.reload(true);
      if (j.notice) toast.info(j.notice);
    } catch { setErr('Network problem. Please try again.'); } finally { setBusy(false); }
  }
  async function copy() { try { await navigator.clipboard.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast.err('Could not copy. Select the text manually.'); } }
  const phone = lead?.phone?.replace(/\D/g, '');
  const subjectMatch = out.match(/^Subject:\s*(.*)\n+/i);
  const emailBody = subjectMatch ? out.replace(subjectMatch[0], '') : out;
  const limit = limits?.ai_limit ?? 0;

  return (
    <div>
      <PageHead title="AI Writer" sub="Generate a follow-up message in seconds. Always review before sending." action={<span className="badge bg-lime text-black">{usage.data ?? 0} / {limit.toLocaleString()} used this month</span>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="card space-y-4 p-4 sm:p-5">
          <Field label="For which lead? (optional)"><select className="input" value={leadId} onChange={(e) => setLeadId(e.target.value)}><option value="">General message</option>{(leads.data || []).map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          <Field label="Goal"><div className="flex flex-wrap gap-1.5">{GOALS.map(([v, l]) => <button key={v} type="button" onClick={() => setGoal(v)} className={cn('chip', goal === v && 'chip-on')}>{l}</button>)}</div></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Channel"><div className="flex gap-1.5">{([['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'Email']] as const).map(([v, l]) => <button key={v} type="button" onClick={() => setChannel(v)} className={cn('chip', channel === v && 'chip-on')}>{l}</button>)}</div></Field>
            <Field label="Language"><select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>{['English', 'Tamil', 'Tanglish', 'Hindi', 'Telugu', 'Malayalam'].map((l) => <option key={l}>{l}</option>)}</select></Field>
          </div>
          <Field label="Tone"><div className="flex flex-wrap gap-1.5">{TONES.map(([v, l]) => <button key={v} type="button" onClick={() => setTone(v)} className={cn('chip', tone === v && 'chip-on')}>{l}</button>)}</div></Field>
          <Field label="Extra details (optional)" hint="Mention what was discussed. Do not include passwords or card numbers."><textarea className="input min-h-[80px]" maxLength={800} value={context} onChange={(e) => setContext(e.target.value)} placeholder="She asked about bridal makeup for 12 Jan and wanted to see the package." /></Field>
          <Btn className="btn-violet w-full py-3" loading={busy} onClick={generate}><Sparkles className="h-4 w-4" />Generate message</Btn>
        </div>

        <div className="card flex min-h-[320px] flex-col p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-extrabold"><Bot className="h-5 w-5 text-violet" />Your message</h2>{mode && <span className={cn('badge', mode === 'ai' ? 'bg-lime text-black' : 'bg-[#FFF0B8] text-black')}>{mode === 'ai' ? 'AI generated' : 'Template mode'}</span>}</div>
          {err && <div className="mt-3"><ErrorNote message={err} />{/used all/i.test(err) && <Link href="/app/subscription" className="btn-violet btn-sm mt-2">Upgrade plan</Link>}</div>}
          {!out && !err ? <div className="grid flex-1 place-items-center py-10 text-center text-sm text-muted"><div><Sparkles className="mx-auto mb-2 h-8 w-8 text-violet/50" />Your message will appear here.</div></div> : out && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex flex-1 flex-col">
              <textarea className="input min-h-[200px] flex-1 whitespace-pre-wrap" value={out} onChange={(e) => setOut(e.target.value)} aria-label="Generated message" />
              {mode === 'template' && <p className="mt-2 text-[11px] text-muted">Template mode: set an Anthropic API key on the server to enable full AI writing.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-primary btn-sm" onClick={copy}>{copied ? <><Check className="h-3.5 w-3.5" />Copied</> : <><Copy className="h-3.5 w-3.5" />Copy</>}</button>
                {channel === 'whatsapp' && <a className="btn-lime btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/${phone || ''}?text=${encodeURIComponent(out)}`}><MessageCircle className="h-3.5 w-3.5" />Open in WhatsApp</a>}
                {channel === 'email' && <a className="btn-lime btn-sm" href={`mailto:${lead?.email || ''}?subject=${encodeURIComponent(subjectMatch?.[1] || 'Follow-up')}&body=${encodeURIComponent(emailBody)}`}><Mail className="h-3.5 w-3.5" />Open in email</a>}
                <button className="btn-outline btn-sm" onClick={generate} disabled={busy}><RefreshCw className="h-3.5 w-3.5" />Regenerate</button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
export default function AIPage() { return <Suspense><AIInner /></Suspense>; }
