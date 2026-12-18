import type { Metadata } from 'next';
import Link from 'next/link';
import { Kanban, BellRing, Bot, LineChart, Users, ShieldCheck, Upload, Plug, FileDown, Clock, Lock, History } from 'lucide-react';

export const metadata: Metadata = { title: 'Features' };
const GROUPS = [
  { icon: Kanban, t: 'Lead management', b: 'Table and Kanban views, status and priority, source tracking, notes, full activity history, duplicate detection and soft-delete with recovery.' },
  { icon: Upload, t: 'CSV import & export', b: 'Bring in up to 1,000 leads at a time with duplicate and invalid-row reporting. Export any time; exports are logged for your security.' },
  { icon: BellRing, t: 'Follow-up reminders', b: 'Due today, overdue and upcoming lists. In-app and email notifications in your own time zone, with no duplicate reminders.' },
  { icon: Bot, t: 'AI message generator', b: 'Create WhatsApp, SMS or email follow-ups, first contact messages, or polite closers. Choose the tone. Plan usage limits apply.' },
  { icon: LineChart, t: 'Analytics', b: 'Conversion rate, lead sources, monthly and daily trends, all calculated from your real pipeline.' },
  { icon: Users, t: 'Team & roles', b: 'Owner, manager and staff roles per workspace. Assign leads and see who did what.' },
  { icon: Plug, t: 'Integrations', b: 'Outbound webhooks work today. Other integrations clearly show “Not configured” until you connect them. No fake switches.' },
  { icon: ShieldCheck, t: 'Security first', b: 'Row-level security on every table, workspace isolation, audit logs, MFA for privileged roles and re-authentication for critical actions.' },
  { icon: Lock, t: 'Your data, your control', b: 'Export your data, deactivate or request deletion of your account any time from Settings.' },
  { icon: History, t: 'Activity timeline', b: 'Every status change, note and assignment is recorded on the lead so nothing is ever “he said, she said”.' },
  { icon: Clock, t: 'Time-zone correct', b: 'Reminders and “today” are computed in your time zone, not the server’s.' },
  { icon: FileDown, t: 'Subscription & licence', b: 'Self-serve billing, a 14-day Pro trial, and a licence key issued after verified payment.' },
];
export default function Features() {
  return (
    <section className="px-5 py-16 sm:px-10 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <span className="eyebrow">Features</span>
        <h1 className="h-display mt-4 max-w-3xl !text-4xl sm:!text-6xl">Built to turn enquiries into customers.</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">Every feature below is live in the product. Where something needs your own account (payments, email, AI), we tell you plainly instead of pretending.</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GROUPS.map((g, i) => (
            <div key={g.t} className={`card p-6 transition hover:-translate-y-1 ${i % 4 === 0 ? 'bg-[#E4DEFF] text-black' : i % 4 === 1 ? 'bg-[#FFF0B8] text-black' : i % 4 === 2 ? 'bg-card' : 'bg-lime text-black'}`}>
              <div className="grid h-11 w-11 place-items-center rounded-2xl border-[1.5px] border-black bg-white text-black"><g.icon className="h-5 w-5" /></div>
              <h3 className="mt-4 text-lg font-extrabold">{g.t}</h3>
              <p className="mt-1.5 text-sm opacity-80">{g.b}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap gap-3"><Link href="/early-access" className="btn-primary">Start Managing Your Leads</Link><Link href="/pricing" className="btn-outline">See pricing</Link></div>
      </div>
    </section>
  );
}
