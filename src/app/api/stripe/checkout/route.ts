import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { stripe, stripeConfigured } from '@/lib/server/stripe';
import { reportError } from '@/lib/server/errors';

export const runtime = 'nodejs';
const Body = z.object({ workspaceId: z.string().uuid(), plan: z.enum(['starter', 'pro', 'agency']), interval: z.enum(['monthly', 'annual']) });

export async function POST(req: Request) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  if (!stripeConfigured()) return NextResponse.json({ error: 'not_configured', message: 'Online payments are not enabled yet. Please contact us to activate your plan.' }, { status: 503 });

  const { data: m } = await sb.from('fu_workspace_members').select('role').eq('workspace_id', p.data.workspaceId).eq('user_id', auth.user.id).maybeSingle();
  if (m?.role !== 'owner') return NextResponse.json({ error: 'Only the workspace owner can change the plan.' }, { status: 403 });
  if (!auth.user.email_confirmed_at) return NextResponse.json({ error: 'Please verify your email before subscribing.' }, { status: 403 });

  // Price always comes from the database, never from the client.
  const { data: plan } = await sb.from('fu_plans').select('key,name,price_monthly_cents,price_annual_cents').eq('key', p.data.plan).single();
  if (!plan) return NextResponse.json({ error: 'Unknown plan.' }, { status: 400 });
  const annual = p.data.interval === 'annual';
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  const md = { workspace_id: p.data.workspaceId, plan: plan.key, interval: p.data.interval };
  try {
    const s = await stripe('checkout/sessions', {
      mode: 'subscription', customer_email: auth.user.email!, client_reference_id: p.data.workspaceId,
      success_url: `${origin}/app/subscription?checkout=success`, cancel_url: `${origin}/app/subscription?checkout=cancelled`,
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(annual ? plan.price_annual_cents : plan.price_monthly_cents),
      'line_items[0][price_data][recurring][interval]': annual ? 'year' : 'month',
      'line_items[0][price_data][product_data][name]': `FollowUp AI ${plan.name} (${annual ? 'annual' : 'monthly'})`,
      'metadata[workspace_id]': md.workspace_id, 'metadata[plan]': md.plan, 'metadata[interval]': md.interval,
      'subscription_data[metadata][workspace_id]': md.workspace_id, 'subscription_data[metadata][plan]': md.plan, 'subscription_data[metadata][interval]': md.interval,
    });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    await reportError('stripe', 'checkout_failed', e, 'high');
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 502 });
  }
}
