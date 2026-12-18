# Deploy FollowUp AI (about 3 minutes)

The database is already live (Supabase project ai-super-crm, tables prefixed fu_, migrations 001-004 applied).

1. Unzip, open a terminal in the folder.
2. `npm install`
3. `npx vercel` (log in, accept defaults). Then add these environment variables in Vercel > Settings > Environment Variables, and run `npx vercel --prod`:
   - NEXT_PUBLIC_SUPABASE_URL = https://dzwymcbktioylkqajdtc.supabase.co
   - NEXT_PUBLIC_SUPABASE_ANON_KEY = (the publishable key, Supabase > Project Settings > API Keys)
   - NEXT_PUBLIC_APP_URL = your Vercel URL
   - INTERNAL_SECRET = run in the Supabase SQL editor: select decrypted_secret from vault.decrypted_secrets where name='fu_internal_secret';
   - Optional: ANTHROPIC_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, EMAIL_FROM
4. Supabase > Authentication > URL Configuration: set Site URL to your Vercel URL and add <url>/auth/callback to Redirect URLs.
5. Set the app URL for the scheduler, then create the cron jobs (SQL editor):
   update fu_platform_settings set app_url = 'https://YOUR-URL';
   select cron.schedule('fu-reminders','* * * * *','select fu_process_reminders()');
   select cron.schedule('fu-trials','0 2 * * *','select fu_expire_trials()');
   select cron.schedule('fu-purge','30 2 * * *','select fu_purge_deleted()');
   select cron.schedule('fu-health','*/5 * * * *',$$select fu_ping('/api/internal/health')$$);
   select cron.schedule('fu-dispatch','*/2 * * * *',$$select fu_ping('/api/internal/dispatch')$$);
6. Admin: sign up with sanmediasolution@gmail.com, verify the email, open /admin and press "Claim CEO role" (works once, only for that email). Turn on MFA in Admin > Security.

Not live-tested: Stripe, Resend, Anthropic (need your keys). Without keys the app says "Not configured" or uses template mode.
