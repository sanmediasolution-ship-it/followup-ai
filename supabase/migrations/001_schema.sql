-- FollowUp AI :: 001 schema. All tables are prefixed fu_ (shared Supabase project).
create extension if not exists pgcrypto with schema extensions;

create table if not exists fu_platform_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now()
);

create table if not exists fu_plans (
  key text primary key, name text not null,
  price_monthly_cents int not null, price_annual_cents int not null,
  lead_limit int not null, ai_limit int not null, seat_limit int not null,
  features jsonb not null default '[]', sort int not null default 0
);

create table if not exists fu_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, phone text,
  timezone text not null default 'UTC', language text not null default 'en',
  platform_role text not null default 'customer' check (platform_role in ('ceo','admin','manager','staff','customer')),
  status text not null default 'active' check (status in ('active','suspended','deactivated')),
  marketing_consent boolean not null default false,
  whatsapp_consent boolean not null default false,
  terms_accepted_at timestamptz,
  notif_prefs jsonb not null default '{"in_app":true,"email":true,"whatsapp":false}',
  deletion_requested_at timestamptz,
  last_seen_at timestamptz, created_at timestamptz not null default now()
);

create table if not exists fu_roles (key text primary key, description text, rank int not null);
create table if not exists fu_permissions (key text primary key, description text, grantable boolean not null default true);
create table if not exists fu_role_permissions (
  role text references fu_roles(key) on delete cascade, permission text references fu_permissions(key) on delete cascade,
  primary key (role, permission)
);
create table if not exists fu_member_permissions (
  user_id uuid references fu_profiles(id) on delete cascade, permission text references fu_permissions(key) on delete cascade,
  granted_by uuid references fu_profiles(id), created_at timestamptz not null default now(),
  primary key (user_id, permission)
);

create table if not exists fu_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null, owner_id uuid not null references fu_profiles(id) on delete cascade,
  business_category text, country text, timezone text not null default 'UTC',
  plan text not null default 'free' references fu_plans(key),
  trial_used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists fu_workspaces_owner on fu_workspaces(owner_id);

create table if not exists fu_workspace_members (
  workspace_id uuid references fu_workspaces(id) on delete cascade,
  user_id uuid references fu_profiles(id) on delete cascade,
  role text not null check (role in ('owner','manager','staff')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists fu_wm_user on fu_workspace_members(user_id);

create table if not exists fu_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  email text not null, role text not null check (role in ('manager','staff')),
  invited_by uuid references fu_profiles(id), created_at timestamptz not null default now(),
  accepted_at timestamptz, unique (workspace_id, email)
);

create table if not exists fu_prospect_leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null, business_name text not null, business_category text not null,
  country_code text not null, whatsapp_number text not null, whatsapp_e164 text not null,
  email text not null, email_norm text not null unique,
  location text not null, gender text, timeline text not null check (timeline in ('Immediately','Within 7 days','Within 30 days','Just exploring')),
  wants_trial boolean not null default false,
  marketing_consent boolean not null default false, consent_at timestamptz,
  status text not null default 'New' check (status in ('New','Contacted','Interested','Demo Scheduled','Trial Requested','Converted','Not Interested')),
  assigned_to uuid references fu_profiles(id) on delete set null,
  internal_notes text, utm jsonb not null default '{}', submission_count int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists fu_prospect_status on fu_prospect_leads(status, created_at desc);
create index if not exists fu_prospect_phone on fu_prospect_leads(whatsapp_e164);

create table if not exists fu_crm_leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  phone text, phone_norm text, email text, category text, source text not null default 'Other',
  description text, status text not null default 'New' check (status in ('New','Contacted','Interested','Follow-up Required','Converted','Lost')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  assigned_to uuid references fu_profiles(id) on delete set null,
  follow_up_at timestamptz, notes text, deleted_at timestamptz,
  created_by uuid references fu_profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists fu_leads_ws_status on fu_crm_leads(workspace_id, status) where deleted_at is null;
create index if not exists fu_leads_ws_follow on fu_crm_leads(workspace_id, follow_up_at) where deleted_at is null;
create index if not exists fu_leads_ws_created on fu_crm_leads(workspace_id, created_at desc);
create index if not exists fu_leads_ws_phone on fu_crm_leads(workspace_id, phone_norm) where phone_norm is not null;
create index if not exists fu_leads_ws_email on fu_crm_leads(workspace_id, lower(email)) where email is not null;
create index if not exists fu_leads_assigned on fu_crm_leads(assigned_to);

create table if not exists fu_lead_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  lead_id uuid not null references fu_crm_leads(id) on delete cascade,
  author_id uuid references fu_profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000), created_at timestamptz not null default now()
);
create index if not exists fu_lead_notes_lead on fu_lead_notes(lead_id, created_at desc);

create table if not exists fu_lead_activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  lead_id uuid not null references fu_crm_leads(id) on delete cascade,
  actor_id uuid, type text not null, detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index if not exists fu_lead_act_lead on fu_lead_activities(lead_id, created_at desc);

create table if not exists fu_follow_up_reminders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  lead_id uuid references fu_crm_leads(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200), notes text,
  due_at timestamptz not null, status text not null default 'pending' check (status in ('pending','completed','cancelled')),
  auto boolean not null default false,
  assigned_to uuid references fu_profiles(id) on delete set null,
  created_by uuid references fu_profiles(id) on delete set null,
  completed_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists fu_rem_due on fu_follow_up_reminders(status, due_at);
create index if not exists fu_rem_ws on fu_follow_up_reminders(workspace_id, status, due_at);

create table if not exists fu_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references fu_profiles(id) on delete cascade,
  workspace_id uuid references fu_workspaces(id) on delete cascade,
  type text not null, title text not null, body text, link text,
  read_at timestamptz, dedupe_key text unique, created_at timestamptz not null default now()
);
create index if not exists fu_notif_user on fu_notifications(user_id, created_at desc);

create table if not exists fu_subscriptions (
  workspace_id uuid primary key references fu_workspaces(id) on delete cascade,
  plan text not null default 'free' references fu_plans(key),
  status text not null default 'free' check (status in ('free','trial','active','past_due','cancelled')),
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly','annual')),
  trial_start timestamptz, trial_end timestamptz, current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text not null default 'stripe', provider_customer_id text, provider_subscription_id text unique,
  updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);

create table if not exists fu_subscription_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  type text not null, from_plan text, to_plan text, mrr_delta_cents int not null default 0,
  occurred_at timestamptz not null default now()
);
create index if not exists fu_subev_time on fu_subscription_events(occurred_at);

create table if not exists fu_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references fu_workspaces(id) on delete set null,
  kind text not null check (kind in ('payment','refund')),
  status text not null check (status in ('collected','failed','refunded')),
  amount_cents int not null, currency text not null default 'usd',
  provider_payment_id text unique, plan text, country text,
  occurred_at timestamptz not null default now()
);
create index if not exists fu_pay_time on fu_payments(occurred_at);

create table if not exists fu_invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references fu_workspaces(id) on delete set null,
  number text, amount_cents int not null, currency text not null default 'usd',
  status text not null check (status in ('paid','open','void','failed')),
  provider_invoice_id text unique, hosted_url text, created_at timestamptz not null default now()
);

create table if not exists fu_webhook_events (
  provider_event_id text primary key, provider text not null default 'stripe', type text not null,
  status text not null default 'processed', received_at timestamptz not null default now()
);

create table if not exists fu_licenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  customer_id uuid references fu_profiles(id) on delete set null,
  plan text not null, key_hash text not null, key_last4 text not null, key_enc bytea,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  limits jsonb not null default '{}', activated_at timestamptz not null default now(), expires_at timestamptz
);
create index if not exists fu_lic_ws on fu_licenses(workspace_id);

create table if not exists fu_integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  provider text not null, status text not null default 'connected' check (status in ('connected','error','disconnected')),
  config jsonb not null default '{}', last_synced_at timestamptz, last_error text,
  created_by uuid references fu_profiles(id), created_at timestamptz not null default now(),
  unique (workspace_id, provider)
);
-- Server-side only (no client policies): reserved for OAuth tokens once providers are configured.
create table if not exists fu_encrypted_credentials (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references fu_integrations(id) on delete cascade,
  ciphertext bytea not null, created_at timestamptz not null default now()
);

create table if not exists fu_ai_usage (
  workspace_id uuid not null references fu_workspaces(id) on delete cascade,
  period date not null, count int not null default 0,
  primary key (workspace_id, period)
);

create table if not exists fu_marketing_campaigns (
  id uuid primary key default gen_random_uuid(), name text not null, channel text not null,
  utm_campaign text not null unique, spend_cents int not null default 0,
  starts_on date, ends_on date, created_at timestamptz not null default now()
);
create table if not exists fu_marketing_attribution (
  id bigint generated always as identity primary key,
  entity_type text not null, entity_id text not null,
  utm_source text, utm_medium text, utm_campaign text, referrer text, landing_path text,
  created_at timestamptz not null default now()
);
create table if not exists fu_page_views (
  id bigint generated always as identity primary key,
  session_id text not null, path text not null, utm_source text, utm_medium text, utm_campaign text,
  referrer text, created_at timestamptz not null default now()
);
create index if not exists fu_pv_time on fu_page_views(created_at);

create table if not exists fu_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid, actor_role text, action text not null, entity text, entity_id text,
  meta jsonb not null default '{}', created_at timestamptz not null default now()
);
create index if not exists fu_audit_time on fu_audit_logs(created_at desc);

create table if not exists fu_system_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  severity text not null check (severity in ('critical','high','medium','low')),
  service text not null, category text not null, message text not null,
  details jsonb not null default '{}', occurrences int not null default 1,
  status text not null default 'open' check (status in ('open','investigating','resolved')),
  assigned_to uuid references fu_profiles(id) on delete set null, internal_notes text,
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), resolved_at timestamptz
);
create index if not exists fu_err_sev on fu_system_errors(status, severity, last_seen desc);

create table if not exists fu_health_checks (
  id bigint generated always as identity primary key,
  service text not null, status text not null check (status in ('ok','degraded','down','not_configured')),
  latency_ms int, detail text, checked_at timestamptz not null default now()
);
create index if not exists fu_health_svc on fu_health_checks(service, checked_at desc);

create table if not exists fu_support_tickets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references fu_workspaces(id) on delete cascade,
  user_id uuid references fu_profiles(id) on delete set null,
  contact_name text, contact_email text,
  subject text not null check (char_length(subject) between 3 and 200), body text not null check (char_length(body) between 3 and 5000),
  status text not null default 'open' check (status in ('open','pending','resolved')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  assigned_to uuid references fu_profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists fu_support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references fu_support_tickets(id) on delete cascade,
  author_id uuid references fu_profiles(id) on delete set null, is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 5000), created_at timestamptz not null default now()
);

create table if not exists fu_email_logs (
  id uuid primary key default gen_random_uuid(),
  to_email text not null, template text not null, subject text not null, body text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed','skipped_not_configured')),
  provider_id text, error text, dedupe_key text unique,
  created_at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists fu_email_status on fu_email_logs(status, created_at);
