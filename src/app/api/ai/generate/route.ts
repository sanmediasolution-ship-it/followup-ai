import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { rateLimit } from '@/lib/server/rate';
import { reportError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const maxDuration = 30;

const Body = z.object({
  workspaceId: z.string().uuid(),
  leadId: z.string().uuid().optional(),
  goal: z.enum(['follow_up', 'first_contact', 'reminder', 'quote_chase', 'closing', 'thank_you', 'reactivate']),
  channel: z.enum(['whatsapp', 'sms', 'email']),
  tone: z.enum(['friendly', 'professional', 'persuasive', 'short']),
  language: z.enum(['English', 'Tamil', 'Hindi', 'Tanglish', 'Telugu', 'Malayalam']).default('English'),
  context: z.string().max(800).optional(),
});

const GOAL: Record<string, string> = {
  follow_up: 'a polite follow-up after no reply', first_contact: 'a warm first message to a new enquiry', reminder: 'a gentle reminder about a scheduled appointment or call',
  quote_chase: 'a follow-up on a quotation or proposal that was sent', closing: 'a persuasive but respectful message to close the deal', thank_you: 'a thank-you message after a purchase or visit', reactivate: 'a message to re-engage a cold lead',
};

function template(b: z.infer<typeof Body>, name: string, biz: string) {
  const hi = b.language === 'Hindi' ? `नमस्ते ${name}` : b.language === 'Tamil' ? `வணக்கம் ${name}` : `Hi ${name}`;
  const lines: Record<string, string> = {
    follow_up: `just following up on our last conversation. Is there anything I can help you with to move forward?`,
    first_contact: `thank you for reaching out to ${biz}! I would love to understand what you need. When is a good time to talk?`,
    reminder: `a quick reminder about our upcoming appointment. Please let me know if you need to reschedule.`,
    quote_chase: `I wanted to check whether you had a chance to review the quotation we shared. Happy to answer any questions or adjust it.`,
    closing: `we can reserve your slot today so you do not miss out. Shall I go ahead and confirm it for you?`,
    thank_you: `thank you so much for choosing ${biz}! We hope you loved it. Your feedback means a lot to us.`,
    reactivate: `it has been a while! We have something new at ${biz} that might be a great fit. Would you like to hear about it?`,
  };
  const body = lines[b.goal];
  const sign = `\n\n— ${biz}`;
  if (b.channel === 'email') return `Subject: ${b.goal === 'thank_you' ? 'Thank you' : 'Quick follow-up'} from ${biz}\n\n${hi},\n\n${body.charAt(0).toUpperCase() + body.slice(1)}${sign}`;
  return `${hi}, ${body}${b.tone === 'short' ? '' : sign}`;
}

export async function POST(req: Request) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  if (!rateLimit('ai:' + auth.user.id, 12, 60_000)) return NextResponse.json({ error: 'You are generating too fast. Please wait a moment.' }, { status: 429 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const b = parsed.data;

  // RLS guarantees the user can only read workspaces/leads they belong to.
  const { data: ws } = await sb.from('fu_workspaces').select('id,name,business_category').eq('id', b.workspaceId).maybeSingle();
  if (!ws) return NextResponse.json({ error: 'Workspace not found.' }, { status: 403 });
  let lead: { name: string; category: string | null; description: string | null; status: string } | null = null;
  if (b.leadId) {
    const { data } = await sb.from('fu_crm_leads').select('name,category,description,status').eq('id', b.leadId).eq('workspace_id', b.workspaceId).maybeSingle();
    lead = data;
  }

  const { data: use, error: uerr } = await sb.rpc('fu_consume_ai', { p_ws: b.workspaceId });
  if (uerr) return NextResponse.json({ error: 'Could not check your AI usage.' }, { status: 500 });
  const u = use as { allowed: boolean; used: number; limit: number };
  if (!u.allowed) return NextResponse.json({ error: `You have used all ${u.limit} AI messages for this month. Upgrade your plan for more.`, usage: u, limitReached: true }, { status: 402 });

  const name = lead?.name?.split(' ')[0] || 'there';
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ text: template(b, name, ws.name), mode: 'template', usage: u });

  try {
    const prompt = `Write ${GOAL[b.goal]} for a small business called "${ws.name}"${ws.business_category ? ` (${ws.business_category})` : ''}.
Channel: ${b.channel}. Tone: ${b.tone}. Language: ${b.language}${b.language === 'Tanglish' ? ' (Tamil written in English letters)' : ''}.
Recipient first name: ${name}.${lead?.category ? ` Their business/interest: ${lead.category}.` : ''}${lead?.description ? ` Their requirement: ${lead.description.slice(0, 300)}.` : ''}${lead ? ` Lead status: ${lead.status}.` : ''}
${b.context ? `Extra context from the sender: ${b.context}\n` : ''}Rules: sound human and specific, never invent prices, discounts or facts, no placeholders in brackets except none, ${b.channel === 'sms' ? 'max 300 characters' : b.channel === 'whatsapp' ? 'max 600 characters, at most 2 emojis' : 'include a Subject: line first, then a short email body'}. Output only the message text.`;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5', max_tokens: 500, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!r.ok) throw new Error(`AI provider returned ${r.status}`);
    const j = await r.json();
    const text = (j.content || []).map((c: { text?: string }) => c.text || '').join('').trim();
    if (!text) throw new Error('Empty AI response');
    return NextResponse.json({ text, mode: 'ai', usage: u });
  } catch (e) {
    await sb.rpc('fu_refund_ai', { p_ws: b.workspaceId });
    await reportError('ai', 'provider_error', e, 'medium');
    return NextResponse.json({ text: template(b, name, ws.name), mode: 'template', usage: { ...u, used: Math.max(u.used - 1, 0) }, notice: 'The AI service is unavailable right now, so a ready-made template was used (not counted against your limit).' });
  }
}
