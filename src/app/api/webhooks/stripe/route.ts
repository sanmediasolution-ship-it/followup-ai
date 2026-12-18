import { NextResponse } from 'next/server';
import { supabaseAnon } from '@/lib/supabase/server';
import { verifyStripeSignature } from '@/lib/server/stripe';
import { reportError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const internal = process.env.INTERNAL_SECRET;
  if (!secret || !internal) return NextResponse.json({ error: 'not_configured' }, { status: 503 });
  const raw = await req.text(); // raw body is required for signature verification
  if (!verifyStripeSignature(raw, req.headers.get('stripe-signature'), secret)) return NextResponse.json({ error: 'invalid signature' }, { status: 400 });
  let event: unknown;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: 'bad payload' }, { status: 400 }); }
  const sb = await supabaseAnon();
  const { data, error } = await sb.rpc('fu_apply_stripe_event', { p_secret: internal, p_event: event });
  if (error) {
    await reportError('stripe', 'webhook_failed', error, 'high');
    return NextResponse.json({ error: 'processing failed' }, { status: 500 }); // Stripe will retry; handler is idempotent
  }
  return NextResponse.json({ received: true, result: data });
}
