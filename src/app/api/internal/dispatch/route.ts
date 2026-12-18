import { NextResponse } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/server';
import { timingSafeEqual } from 'crypto';

export const dynamic = 'force-dynamic';

function authorised(req: Request) {
  const want = process.env.INTERNAL_SECRET || '';
  const got = req.headers.get('x-internal-secret') || '';
  if (!want || want.length !== got.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

/** Sends queued emails via Resend when configured; otherwise marks them skipped_not_configured. */
export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const secret = process.env.INTERNAL_SECRET as string;
  const sb = await supabaseAnon();
  const { data, error } = await sb.rpc('fu_claim_emails', { p_secret: secret, p_limit: 20 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = (data || []) as { id: string; to_email: string; subject: string; body: string }[];
  const key = process.env.RESEND_API_KEY;
  let sent = 0, skipped = 0, failed = 0;
  for (const r of rows) {
    if (!key) { await sb.rpc('fu_mark_email', { p_secret: secret, p_id: r.id, p_status: 'skipped_not_configured' }); skipped++; continue; }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'FollowUp AI <onboarding@resend.dev>', to: [r.to_email], subject: r.subject, text: r.body }),
      });
      const j: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.message || `HTTP ${res.status}`);
      await sb.rpc('fu_mark_email', { p_secret: secret, p_id: r.id, p_status: 'sent', p_provider_id: j.id }); sent++;
    } catch (e) {
      await sb.rpc('fu_mark_email', { p_secret: secret, p_id: r.id, p_status: 'failed', p_error: String((e as Error).message) }); failed++;
    }
  }
  return NextResponse.json({ ok: true, claimed: rows.length, sent, skipped, failed });
}
export const GET = POST;
