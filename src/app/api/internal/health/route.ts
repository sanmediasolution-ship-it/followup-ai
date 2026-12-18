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

/** Real checks only: database round trip and whether optional services are configured. */
export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const sb = await supabaseAnon();
  const t0 = Date.now();
  const { error } = await sb.from('fu_plans').select('key').limit(1);
  const ms = Date.now() - t0;
  const checks = [
    { service: 'database', status: error ? 'down' : ms > 1500 ? 'degraded' : 'ok', latency_ms: ms, detail: error ? error.message.slice(0, 200) : 'Query ok' },
    { service: 'web', status: 'ok', latency_ms: 0, detail: 'Health route responded' },
    { service: 'payments', status: process.env.STRIPE_SECRET_KEY ? 'ok' : 'not_configured', detail: process.env.STRIPE_SECRET_KEY ? 'Key present (not live-tested)' : 'Stripe not configured' },
    { service: 'email', status: process.env.RESEND_API_KEY ? 'ok' : 'not_configured', detail: process.env.RESEND_API_KEY ? 'Key present (not live-tested)' : 'Resend not configured' },
    { service: 'ai', status: process.env.ANTHROPIC_API_KEY ? 'ok' : 'not_configured', detail: process.env.ANTHROPIC_API_KEY ? 'Key present (not live-tested)' : 'Template mode' },
  ];
  const { error: e2 } = await sb.rpc('fu_record_health', { p_secret: process.env.INTERNAL_SECRET, p_checks: checks });
  return NextResponse.json({ ok: !e2, error: e2?.message });
}
export const GET = POST;
