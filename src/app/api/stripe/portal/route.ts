import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { stripe, stripeConfigured } from '@/lib/server/stripe';
import { reportError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export async function POST(req: Request) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const p = z.object({ workspaceId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  if (!stripeConfigured()) return NextResponse.json({ error: 'not_configured', message: 'Billing portal is not enabled yet.' }, { status: 503 });
  const { data: m } = await sb.from('fu_workspace_members').select('role').eq('workspace_id', p.data.workspaceId).eq('user_id', auth.user.id).maybeSingle();
  if (m?.role !== 'owner') return NextResponse.json({ error: 'Only the workspace owner can manage billing.' }, { status: 403 });
  const { data: sub } = await sb.from('fu_subscriptions').select('provider_customer_id').eq('workspace_id', p.data.workspaceId).maybeSingle();
  if (!sub?.provider_customer_id) return NextResponse.json({ error: 'No paid subscription found for this workspace.' }, { status: 404 });
  try {
    const s = await stripe('billing_portal/sessions', { customer: sub.provider_customer_id, return_url: `${process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin}/app/subscription` });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    await reportError('stripe', 'portal_failed', e, 'medium');
    return NextResponse.json({ error: 'Could not open the billing portal.' }, { status: 502 });
  }
}
