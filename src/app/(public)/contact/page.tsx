'use client';
import { useState } from 'react';
import { Mail, MapPin, MessageCircle } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Btn, Field, useToast } from '@/components/ui';
import { COMPANY, SUPPORT_EMAIL } from '@/lib/constants';
import { emailRe, friendlyError } from '@/lib/utils';

export default function Contact() {
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', subject: '', body: '', website: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = 'Please enter your name';
    if (!emailRe.test(f.email.trim())) er.email = 'Please enter a valid email';
    if (f.subject.trim().length < 3) er.subject = 'Please add a subject';
    if (f.body.trim().length < 10) er.body = 'Please write a little more (10+ characters)';
    setErr(er);
    if (Object.keys(er).length) return;
    if (f.website) { setDone(true); return; } // honeypot
    setBusy(true);
    const { error } = await supabaseBrowser().rpc('fu_submit_contact', { p_name: f.name, p_email: f.email, p_subject: f.subject, p_body: f.body });
    setBusy(false);
    if (error) return toast.err(friendlyError(error));
    setDone(true);
  }

  return (
    <section className="px-5 py-16 sm:px-10 sm:py-20">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <span className="eyebrow">Contact</span>
          <h1 className="h-display mt-4 !text-4xl sm:!text-5xl">Let’s talk.</h1>
          <p className="mt-3 text-muted">Questions about plans, setup or a custom need? Send a message and a real person replies.</p>
          <ul className="mt-6 space-y-3 text-sm font-semibold">
            <li className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-lime text-black"><Mail className="h-4 w-4" /></span><a className="link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></li>
            <li className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#E4DEFF] text-black"><MessageCircle className="h-4 w-4" /></span><a className="link" href="https://wa.me/919360551741" target="_blank" rel="noreferrer">WhatsApp +91 93605 51741</a></li>
            <li className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF0B8] text-black"><MapPin className="h-4 w-4" /></span>{COMPANY.place}</li>
          </ul>
        </div>
        <div className="card p-5 sm:p-7">
          {done ? (
            <div className="py-10 text-center"><p className="text-2xl font-extrabold">Message sent ✅</p><p className="mt-2 text-muted">Thanks, we will reply to {f.email || 'you'} soon.</p></div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={set('website')} name="website" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name" error={err.name}><input className="input" value={f.name} onChange={set('name')} autoComplete="name" /></Field>
                <Field label="Email" error={err.email}><input className="input" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field>
              </div>
              <Field label="Subject" error={err.subject}><input className="input" value={f.subject} onChange={set('subject')} /></Field>
              <Field label="Message" error={err.body}><textarea className="input min-h-[140px]" value={f.body} onChange={set('body')} /></Field>
              <Btn type="submit" className="btn-primary w-full" loading={busy}>Send message</Btn>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
