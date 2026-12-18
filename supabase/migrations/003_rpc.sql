-- FollowUp AI :: 003 business RPCs (SECURITY DEFINER with explicit authorisation checks)
alter table fu_email_logs drop constraint if exists fu_email_logs_status_check;
alter table fu_email_logs add constraint fu_email_logs_status_check check (status in ('queued','sending','sent','failed','skipped_not_configured'));

-- ---------- internal helpers ----------
create or replace function fu_safe_tz(t text) returns text language sql stable as $$
  select coalesce((select name from pg_timezone_names where name = t limit 1), 'UTC')
$$;

create or replace function fu_check_secret(p text) returns boolean language sql stable security definer set search_path=public as $$
  select p is not null and length(p) >= 32 and exists(select 1 from vault.decrypted_secrets where name = 'fu_internal_secret' and decrypted_secret = p)
$$;

create or replace function fu_notify_staff(p_type text, p_title text, p_body text, p_link text, p_dedupe text) returns void
language plpgsql security definer set search_path=public as $$
begin
  insert into fu_notifications(user_id, type, title, body, link, dedupe_key)
  select p.id, p_type, p_title, p_body, p_link, p_dedupe || ':' || p.id
  from fu_profiles p where p.platform_role in ('ceo','admin') and p.status = 'active'
  on conflict (dedupe_key) do nothing;
end $$;

create or replace function fu_queue_email(p_to text, p_template text, p_subject text, p_body text, p_dedupe text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if p_to is null then return; end if;
  insert into fu_email_logs(to_email, template, subject, body, dedupe_key) values (p_to, p_template, p_subject, p_body, p_dedupe)
  on conflict (dedupe_key) do nothing;
end $$;

create or replace function fu_uuid_or_null(t text) returns uuid language sql immutable as $$
  select case when t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then t::uuid else null end
$$;

-- ---------- public RPCs ----------
create or replace function fu_submit_prospect(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare em text; cc text; num text; e164 text; ex record; u jsonb := coalesce(p->'utm','{}'::jsonb); consent boolean; trial boolean; rid uuid; nm text;
begin
  if coalesce(p->>'website','') <> '' then return jsonb_build_object('ok', true); end if;  -- honeypot
  nm := trim(coalesce(p->>'full_name',''));
  if char_length(nm) < 2 or char_length(nm) > 120 then raise exception 'Please enter your full name'; end if;
  if char_length(trim(coalesce(p->>'business_name',''))) not between 2 and 160 then raise exception 'Please enter your business name'; end if;
  if char_length(trim(coalesce(p->>'business_category',''))) not between 2 and 80 then raise exception 'Please choose a business category'; end if;
  if char_length(trim(coalesce(p->>'location',''))) not between 2 and 160 then raise exception 'Please enter your business location'; end if;
  if coalesce(p->>'timeline','') not in ('Immediately','Within 7 days','Within 30 days','Just exploring') then raise exception 'Please choose when you need the software'; end if;
  em := lower(trim(coalesce(p->>'email','')));
  if em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or char_length(em) > 200 then raise exception 'Please enter a valid email address'; end if;
  cc := trim(coalesce(p->>'country_code',''));
  if cc !~ '^\+[0-9]{1,4}$' then raise exception 'Please choose a country code'; end if;
  num := regexp_replace(coalesce(p->>'whatsapp_number',''), '\D', '', 'g');
  if char_length(num) not between 6 and 14 then raise exception 'Please enter a valid WhatsApp number'; end if;
  e164 := cc || num;
  consent := coalesce((p->>'marketing_consent')::boolean, false);
  trial := coalesce((p->>'wants_trial')::boolean, false);

  select id, marketing_consent into ex from fu_prospect_leads where email_norm = em or whatsapp_e164 = e164 limit 1;
  if found then
    update fu_prospect_leads set submission_count = submission_count + 1, wants_trial = wants_trial or trial,
      marketing_consent = marketing_consent or consent, consent_at = case when consent and consent_at is null then now() else consent_at end, updated_at = now()
    where id = ex.id;
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  insert into fu_prospect_leads(full_name, business_name, business_category, country_code, whatsapp_number, whatsapp_e164, email, email_norm,
    location, gender, timeline, wants_trial, marketing_consent, consent_at, utm)
  values (nm, trim(p->>'business_name'), trim(p->>'business_category'), cc, num, e164, em, em, trim(p->>'location'),
    nullif(trim(coalesce(p->>'gender','')), ''), p->>'timeline', trial, consent, case when consent then now() end, u)
  returning id into rid;
  insert into fu_marketing_attribution(entity_type, entity_id, utm_source, utm_medium, utm_campaign, referrer, landing_path)
  values ('prospect', rid::text, left(u->>'source',100), left(u->>'medium',100), left(u->>'campaign',100), left(u->>'referrer',300), left(u->>'landing',200));
  perform fu_notify_staff('new_lead', 'New prospect: ' || nm, trim(p->>'business_name') || ' (' || trim(p->>'business_category') || ')', '/admin/prospects', 'prospect:' || rid);
  return jsonb_build_object('ok', true, 'duplicate', false);
end $$;

create or replace function fu_track_pageview(p_session text, p_path text, p_source text default null, p_medium text default null, p_campaign text default null, p_referrer text default null)
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_session is null or char_length(p_session) not between 8 and 64 or p_path is null or left(p_path,1) <> '/' then return; end if;
  if (select count(*) from fu_page_views where session_id = p_session and created_at > now() - interval '1 hour') > 200 then return; end if;
  insert into fu_page_views(session_id, path, utm_source, utm_medium, utm_campaign, referrer)
  values (p_session, left(p_path,200), left(p_source,100), left(p_medium,100), left(p_campaign,100), left(p_referrer,300));
end $$;

create or replace function fu_submit_contact(p_name text, p_email text, p_subject text, p_body text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if lower(trim(coalesce(p_email,''))) !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'Please enter a valid email address'; end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then raise exception 'Please enter your name'; end if;
  insert into fu_support_tickets(user_id, contact_name, contact_email, subject, body)
  values (auth.uid(), left(trim(p_name),120), lower(trim(p_email)), left(trim(p_subject),200), left(trim(p_body),5000));
  perform fu_notify_staff('support', 'New contact message', left(trim(p_subject),120), '/admin/support', 'contact:' || gen_random_uuid());
end $$;

create or replace function fu_log_error(p_severity text, p_service text, p_category text, p_message text, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path=public as $$
declare msg text; fp text; det text;
begin
  if p_severity not in ('critical','high','medium','low') then return; end if;
  if p_service not in ('api','database','auth','payments','jobs','integrations','email','ai','web') then return; end if;
  msg := left(coalesce(p_message,'unknown error'), 500);
  msg := regexp_replace(msg, '(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,})', '[redacted-token]', 'g');
  msg := regexp_replace(msg, '((sk|rk|pk|whsec)_(live|test)?_?[A-Za-z0-9]{8,})', '[redacted-key]', 'g');
  msg := regexp_replace(msg, '(password|secret|token|apikey|api_key|authorization)(["'':= ]+)[^ ,"'']+', '\1\2[redacted]', 'gi');
  msg := regexp_replace(msg, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[redacted-email]', 'g');
  det := left(regexp_replace(coalesce(p_details,'{}')::text, '(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,})|((sk|rk|pk|whsec)_(live|test)?_?[A-Za-z0-9]{8,})', '[redacted]', 'g'), 1500);
  fp := md5(p_service || '|' || left(coalesce(p_category,''),60) || '|' || left(msg, 80));
  insert into fu_system_errors(fingerprint, severity, service, category, message, details)
  values (fp, p_severity, p_service, left(coalesce(p_category,'general'),60), msg, jsonb_build_object('note', det))
  on conflict (fingerprint) do update set occurrences = fu_system_errors.occurrences + 1, last_seen = now(),
    status = case when fu_system_errors.status = 'resolved' then 'open' else fu_system_errors.status end,
    resolved_at = case when fu_system_errors.status = 'resolved' then null else fu_system_errors.resolved_at end;
  if p_severity in ('critical','high') then
    perform fu_notify_staff(case when p_severity = 'critical' then 'critical_error' else 'system_warning' end,
      case when p_severity = 'critical' then 'Critical error: ' else 'Warning: ' end || p_service, left(msg, 160), '/admin/health', 'err:' || fp || ':' || to_char(now(), 'YYYYMMDDHH24'));
  end if;
end $$;

-- ---------- bootstrap CEO ----------
create or replace function fu_claim_ceo() returns jsonb language plpgsql security definer set search_path=public as $$
declare em text; me record; confirmed timestamptz;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists(select 1 from fu_profiles where platform_role = 'ceo') then raise exception 'A CEO account already exists'; end if;
  select value #>> '{}' into em from fu_platform_settings where key = 'ceo_bootstrap_email';
  select email into me from fu_profiles where id = auth.uid();
  select email_confirmed_at into confirmed from auth.users where id = auth.uid();
  if em is null or lower(em) <> lower(me.email) or confirmed is null then raise exception 'This account is not authorised to claim the CEO role'; end if;
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set platform_role = 'ceo' where id = auth.uid();
  perform fu_audit('claim_ceo', 'fu_profiles', auth.uid()::text, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- role & permission management ----------
create or replace function fu_set_role(p_user uuid, p_role text) returns jsonb language plpgsql security definer set search_path=public as $$
declare r text := fu_role(); t text;
begin
  if not fu_has_perm('manage_roles') then raise exception 'Not authorised'; end if;
  if not fu_recent_auth() then raise exception 'Please re-enter your password to confirm this action'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if p_role not in ('admin','manager','staff','customer') then raise exception 'Invalid role'; end if;
  select platform_role into t from fu_profiles where id = p_user;
  if t is null then raise exception 'User not found'; end if;
  if t = 'ceo' then raise exception 'The CEO role cannot be changed'; end if;
  if r = 'admin' and (p_role = 'admin' or t = 'admin') then raise exception 'Only the CEO can manage administrators'; end if;
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set platform_role = p_role where id = p_user;
  if p_role <> 'manager' then delete from fu_member_permissions where user_id = p_user; end if;
  perform fu_audit('set_role', 'fu_profiles', p_user::text, jsonb_build_object('from', t, 'to', p_role));
  return jsonb_build_object('ok', true);
end $$;

create or replace function fu_set_permissions(p_user uuid, p_perms text[]) returns jsonb language plpgsql security definer set search_path=public as $$
declare t text; bad int;
begin
  if not fu_has_perm('manage_roles') then raise exception 'Not authorised'; end if;
  if not fu_recent_auth() then raise exception 'Please re-enter your password to confirm this action'; end if;
  select platform_role into t from fu_profiles where id = p_user;
  if t is distinct from 'manager' then raise exception 'Permissions can only be assigned to managers'; end if;
  select count(*) into bad from unnest(coalesce(p_perms,'{}')) x where not exists(select 1 from fu_permissions where key = x and grantable);
  if bad > 0 then raise exception 'One or more permissions cannot be granted'; end if;
  delete from fu_member_permissions where user_id = p_user and permission <> all(coalesce(p_perms,'{}'));
  insert into fu_member_permissions(user_id, permission, granted_by) select p_user, x, auth.uid() from unnest(coalesce(p_perms,'{}')) x on conflict do nothing;
  perform fu_audit('set_permissions', 'fu_member_permissions', p_user::text, jsonb_build_object('permissions', p_perms));
  return jsonb_build_object('ok', true);
end $$;

create or replace function fu_set_user_status(p_user uuid, p_status text, p_confirm text) returns jsonb language plpgsql security definer set search_path=public as $$
declare t text; r text := fu_role();
begin
  if p_confirm is distinct from 'CONFIRM' then raise exception 'Confirmation required'; end if;
  if p_status not in ('active','suspended') then raise exception 'Invalid status'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own status'; end if;
  select platform_role into t from fu_profiles where id = p_user;
  if t is null then raise exception 'User not found'; end if;
  if t = 'ceo' then raise exception 'The CEO account cannot be suspended'; end if;
  if t = 'customer' then
    if not fu_has_perm('customers') then raise exception 'Not authorised'; end if;
  else
    if not fu_has_perm('manage_roles') or (r = 'admin' and t = 'admin') then raise exception 'Not authorised'; end if;
  end if;
  if r in ('ceo','admin') and not fu_recent_auth() then raise exception 'Please re-enter your password to confirm this action'; end if;
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set status = p_status where id = p_user;
  perform fu_audit('set_status', 'fu_profiles', p_user::text, jsonb_build_object('status', p_status));
  return jsonb_build_object('ok', true);
end $$;

create or replace function fu_staff_directory() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not (fu_has_perm('leads') or fu_has_perm('customers') or fu_has_perm('manage_roles')) then raise exception 'Not authorised'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', coalesce(full_name, email), 'role', platform_role) order by platform_role, full_name)
    from fu_profiles where platform_role in ('ceo','admin','manager','staff') and status = 'active'), '[]'::jsonb);
end $$;

create or replace function fu_admin_users(p_q text default null, p_plan text default null, p_status text default null, p_role text default null, p_limit int default 25, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare tot int; rows jsonb; seeall boolean := fu_has_perm('manage_roles'); per text := to_char(now(), 'YYYY-MM-01');
begin
  if not (fu_has_perm('customers') or seeall) then raise exception 'Not authorised'; end if;
  p_limit := least(greatest(coalesce(p_limit,25),1),100);
  with base as (
    select p.id, p.email, p.full_name, p.phone, p.platform_role, p.status, p.created_at, p.last_seen_at, p.deletion_requested_at,
      w.id ws_id, w.name ws_name, fu_effective_plan(w.id) plan, s.status sub_status,
      (select count(*) from fu_crm_leads l where l.workspace_id = w.id and l.deleted_at is null) leads,
      coalesce((select u.count from fu_ai_usage u where u.workspace_id = w.id and u.period = per::date), 0) ai_used
    from fu_profiles p
    left join lateral (select * from fu_workspaces x where x.owner_id = p.id order by x.created_at limit 1) w on true
    left join fu_subscriptions s on s.workspace_id = w.id
    where (seeall or p.platform_role = 'customer')
      and (p_q is null or p.email ilike '%' || p_q || '%' or p.full_name ilike '%' || p_q || '%' or w.name ilike '%' || p_q || '%')
      and (p_plan is null or fu_effective_plan(w.id) = p_plan)
      and (p_status is null or p.status = p_status)
      and (p_role is null or p.platform_role = p_role)
  )
  select (select count(*) from base), coalesce(jsonb_agg(to_jsonb(b) order by b.created_at desc), '[]'::jsonb)
  into tot, rows from (select * from base order by created_at desc limit p_limit offset greatest(p_offset,0)) b;
  return jsonb_build_object('total', tot, 'rows', rows);
end $$;

-- ---------- analytics ----------
create or replace function fu_admin_overview() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare mrr int; trials int; conv int; startc int; res jsonb;
begin
  if not fu_has_perm('dashboard') then raise exception 'Not authorised'; end if;
  select coalesce(sum(fu_mrr_cents(plan, billing_interval, status)), 0) into mrr from fu_subscriptions;
  select count(*) filter (where type = 'trial_start'), count(*) filter (where type = 'trial_convert') into startc, conv from fu_subscription_events;
  res := jsonb_build_object(
    'total_users', (select count(*) from fu_profiles),
    'active_users', (select count(*) from fu_profiles where last_seen_at > now() - interval '30 days'),
    'new_7d', (select count(*) from fu_profiles where created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from fu_profiles where created_at > now() - interval '30 days'),
    'trial_users', (select count(*) from fu_subscriptions where status = 'trial' and trial_end > now()),
    'paid_users', (select count(*) from fu_subscriptions where status = 'active'),
    'cancelled', (select count(*) from fu_subscriptions where status = 'cancelled'),
    'mrr_cents', mrr, 'arr_cents', mrr * 12,
    'collected_cents', coalesce((select sum(case when kind = 'payment' and status = 'collected' then amount_cents when kind = 'refund' then -amount_cents else 0 end) from fu_payments), 0),
    'trial_conversion', case when startc = 0 then null else round(conv * 100.0 / startc, 1) end,
    'active_businesses', (select count(distinct w.id) from fu_workspaces w where exists(select 1 from fu_lead_activities a where a.workspace_id = w.id and a.created_at > now() - interval '30 days')),
    'prospects_new_7d', (select count(*) from fu_prospect_leads where created_at > now() - interval '7 days'),
    'signups_series', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'signups', coalesce(c, 0)) order by d)
        from generate_series((now() - interval '29 days')::date, now()::date, interval '1 day') d
        left join (select created_at::date dd, count(*) c from fu_profiles group by 1) x on x.dd = d::date), '[]'::jsonb),
    'subs_series', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'subs', coalesce(c, 0)) order by d)
        from generate_series((now() - interval '29 days')::date, now()::date, interval '1 day') d
        left join (select occurred_at::date dd, count(*) c from fu_subscription_events where type in ('new','trial_convert') group by 1) x on x.dd = d::date), '[]'::jsonb),
    'activity_series', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'events', coalesce(c, 0)) order by d)
        from generate_series((now() - interval '29 days')::date, now()::date, interval '1 day') d
        left join (select created_at::date dd, count(*) c from fu_lead_activities group by 1) x on x.dd = d::date), '[]'::jsonb)
  );
  return res;
end $$;

create or replace function fu_revenue_report(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare mrr int; paid int; res jsonb;
begin
  if not fu_has_perm('revenue') then raise exception 'Not authorised'; end if;
  select coalesce(sum(fu_mrr_cents(plan, billing_interval, status)), 0), count(*) filter (where status = 'active') into mrr, paid from fu_subscriptions;
  res := jsonb_build_object(
    'collected_cents', coalesce((select sum(amount_cents) from fu_payments where kind = 'payment' and status = 'collected' and occurred_at between p_from and p_to), 0),
    'refunds_cents', coalesce((select sum(amount_cents) from fu_payments where kind = 'refund' and occurred_at between p_from and p_to), 0),
    'failed_payments', (select count(*) from fu_invoices where status = 'failed' and created_at between p_from and p_to),
    'invoices_paid_cents', coalesce((select sum(amount_cents) from fu_invoices where status = 'paid' and created_at between p_from and p_to), 0),
    'invoices_open_cents', coalesce((select sum(amount_cents) from fu_invoices where status = 'open'), 0),
    'new_subscriptions', (select count(*) from fu_subscription_events where type in ('new','trial_convert') and occurred_at between p_from and p_to),
    'upgrades', (select count(*) from fu_subscription_events where type = 'upgrade' and occurred_at between p_from and p_to),
    'downgrades', (select count(*) from fu_subscription_events where type = 'downgrade' and occurred_at between p_from and p_to),
    'churned', (select count(*) from fu_subscription_events where type = 'cancel' and occurred_at between p_from and p_to),
    'churned_mrr_cents', coalesce((select -sum(mrr_delta_cents) from fu_subscription_events where type = 'cancel' and occurred_at between p_from and p_to), 0),
    'mrr_cents', mrr, 'arr_cents', mrr * 12,
    'arpu_cents', case when paid = 0 then null else round(mrr::numeric / paid) end,
    'by_plan', coalesce((select jsonb_agg(jsonb_build_object('plan', plan, 'cents', c)) from (select coalesce(plan,'unknown') plan, sum(amount_cents) c from fu_payments where kind = 'payment' and status = 'collected' and occurred_at between p_from and p_to group by 1) x), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(jsonb_build_object('country', country, 'cents', c)) from (select coalesce(country,'unknown') country, sum(amount_cents) c from fu_payments where kind = 'payment' and status = 'collected' and occurred_at between p_from and p_to group by 1) x), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'cents', coalesce(c, 0)) order by d)
        from generate_series(p_from::date, p_to::date, interval '1 day') d
        left join (select occurred_at::date dd, sum(amount_cents) c from fu_payments where kind = 'payment' and status = 'collected' group by 1) x on x.dd = d::date), '[]'::jsonb),
    'forecast', jsonb_build_object('label', 'Forecast from active subscriptions (not collected revenue)', 'next_30d_cents', mrr)
  );
  return res;
end $$;

create or replace function fu_marketing_report(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare tr int; cv int;
begin
  if not fu_has_perm('reports') then raise exception 'Not authorised'; end if;
  select count(*) filter (where type = 'trial_start'), count(*) filter (where type = 'trial_convert') into tr, cv from fu_subscription_events where occurred_at between p_from and p_to;
  return jsonb_build_object(
    'visitors', (select count(distinct session_id) from fu_page_views where created_at between p_from and p_to),
    'pageviews', (select count(*) from fu_page_views where created_at between p_from and p_to),
    'landing_registrations', (select count(*) from fu_prospect_leads where created_at between p_from and p_to),
    'signups', (select count(*) from fu_profiles where created_at between p_from and p_to),
    'trials', tr, 'paid_conversions', cv,
    'trial_to_paid', case when tr = 0 then null else round(cv * 100.0 / tr, 1) end,
    'referral_registrations', (select count(*) from fu_marketing_attribution where created_at between p_from and p_to and (lower(coalesce(utm_medium,'')) = 'referral' or lower(coalesce(utm_source,'')) = 'referral')),
    'paid_acquisition', jsonb_build_object(
      'registrations', (select count(*) from fu_marketing_attribution where created_at between p_from and p_to and lower(coalesce(utm_medium,'')) in ('cpc','ppc','paid','paid_social','paidsocial')),
      'spend_cents', coalesce((select sum(spend_cents) from fu_marketing_campaigns where channel in ('google_ads','meta_ads','paid_other')), 0)),
    'by_source', coalesce((select jsonb_agg(jsonb_build_object('source', s, 'visitors', v, 'registrations', coalesce(r, 0))) from (
        select coalesce(pv.src, 'direct') s, pv.v, ra.r from
          (select coalesce(nullif(utm_source,''), 'direct') src, count(distinct session_id) v from fu_page_views where created_at between p_from and p_to group by 1) pv
          left join (select coalesce(nullif(utm_source,''), 'direct') src, count(*) r from fu_marketing_attribution where created_at between p_from and p_to group by 1) ra on ra.src = pv.src
        order by pv.v desc limit 12) z), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'channel', c.channel, 'utm_campaign', c.utm_campaign, 'spend_cents', c.spend_cents,
        'registrations', (select count(*) from fu_marketing_attribution a where a.utm_campaign = c.utm_campaign and a.created_at between p_from and p_to))) from fu_marketing_campaigns c), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'visitors', coalesce(v, 0), 'registrations', coalesce(r, 0)) order by d)
        from generate_series(p_from::date, p_to::date, interval '1 day') d
        left join (select created_at::date dd, count(distinct session_id) v from fu_page_views group by 1) a on a.dd = d::date
        left join (select created_at::date dd, count(*) r from fu_prospect_leads group by 1) b on b.dd = d::date), '[]'::jsonb)
  );
end $$;

-- ---------- customer workspace RPCs ----------
create or replace function fu_start_trial(p_ws uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare w record;
begin
  if fu_ws_role(p_ws) is distinct from 'owner' then raise exception 'Only the workspace owner can start a trial'; end if;
  select * into w from fu_workspaces where id = p_ws for update;
  if w.trial_used then raise exception 'The free trial has already been used for this workspace'; end if;
  if exists(select 1 from fu_subscriptions where workspace_id = p_ws and status in ('active','past_due')) then raise exception 'This workspace already has a paid plan'; end if;
  if not exists(select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then raise exception 'Please verify your email before starting a trial'; end if;
  update fu_workspaces set trial_used = true where id = p_ws;
  update fu_subscriptions set plan = 'pro', status = 'trial', trial_start = now(), trial_end = now() + interval '14 days', updated_at = now() where workspace_id = p_ws;
  insert into fu_notifications(user_id, workspace_id, type, title, body, link) values (auth.uid(), p_ws, 'trial_activated', 'Your 14-day Pro trial has started', 'No payment is required. You will not be charged unless you choose a plan.', '/app/subscription');
  perform fu_notify_staff('trial_activated', 'Trial activated', w.name, '/admin/users', 'trial:' || p_ws);
  perform fu_audit('start_trial', 'fu_subscriptions', p_ws::text, '{}');
  return jsonb_build_object('ok', true, 'trial_end', now() + interval '14 days');
end $$;

create or replace function fu_add_member(p_ws uuid, p_email text, p_role text) returns jsonb language plpgsql security definer set search_path=public as $$
declare r text := fu_ws_role(p_ws); seats int; used int; em text := lower(trim(p_email)); wn text;
begin
  if r is null or r = 'staff' then raise exception 'Not authorised'; end if;
  if p_role not in ('manager','staff') then raise exception 'Invalid role'; end if;
  if p_role = 'manager' and r <> 'owner' then raise exception 'Only the owner can invite managers'; end if;
  if em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'Please enter a valid email address'; end if;
  select seat_limit into seats from fu_plans where key = fu_effective_plan(p_ws);
  select (select count(*) from fu_workspace_members where workspace_id = p_ws) + (select count(*) from fu_invitations where workspace_id = p_ws and accepted_at is null) into used;
  if used >= seats then raise exception 'Team seat limit reached for your plan (%). Upgrade to invite more people.', seats; end if;
  if exists(select 1 from fu_workspace_members m join fu_profiles p on p.id = m.user_id where m.workspace_id = p_ws and p.email = em) then raise exception 'This person is already on your team'; end if;
  insert into fu_invitations(workspace_id, email, role, invited_by) values (p_ws, em, p_role, auth.uid())
  on conflict (workspace_id, email) do update set role = excluded.role, accepted_at = null;
  select name into wn from fu_workspaces where id = p_ws;
  perform fu_queue_email(em, 'invitation', 'You have been invited to ' || wn || ' on FollowUp AI', 'You have been invited to join the workspace "' || wn || '" on FollowUp AI as ' || p_role || '. Sign in or create an account with this email address to accept.', 'invite:' || p_ws || ':' || em || ':' || extract(epoch from now())::bigint);
  perform fu_audit('invite_member', 'fu_invitations', p_ws::text, jsonb_build_object('email', em, 'role', p_role));
  return jsonb_build_object('ok', true);
end $$;

create or replace function fu_my_invitations() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'workspace', w.name, 'role', i.role)), '[]'::jsonb)
  from fu_invitations i join fu_workspaces w on w.id = i.workspace_id
  where i.accepted_at is null and lower(i.email) = (select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null)
$$;

create or replace function fu_accept_invitation(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare inv record;
begin
  select i.* into inv from fu_invitations i where i.id = p_id and i.accepted_at is null
    and lower(i.email) = (select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null);
  if not found then raise exception 'Invitation not found'; end if;
  insert into fu_workspace_members(workspace_id, user_id, role) values (inv.workspace_id, auth.uid(), inv.role) on conflict do nothing;
  update fu_invitations set accepted_at = now() where id = p_id;
end $$;

create or replace function fu_remove_member(p_ws uuid, p_user uuid) returns void language plpgsql security definer set search_path=public as $$
declare r text := fu_ws_role(p_ws); t text;
begin
  select role into t from fu_workspace_members where workspace_id = p_ws and user_id = p_user;
  if t is null then raise exception 'Member not found'; end if;
  if t = 'owner' then raise exception 'The owner cannot be removed'; end if;
  if r is distinct from 'owner' and not (r = 'manager' and t = 'staff') then raise exception 'Not authorised'; end if;
  update fu_crm_leads set assigned_to = null where workspace_id = p_ws and assigned_to = p_user;
  delete from fu_workspace_members where workspace_id = p_ws and user_id = p_user;
end $$;

create or replace function fu_consume_ai(p_ws uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare lim int; used int; per date := date_trunc('month', now())::date;
begin
  if fu_ws_role(p_ws) is null then raise exception 'Not authorised'; end if;
  select ai_limit into lim from fu_plans where key = fu_effective_plan(p_ws);
  insert into fu_ai_usage(workspace_id, period, count) values (p_ws, per, 0) on conflict do nothing;
  update fu_ai_usage set count = count + 1 where workspace_id = p_ws and period = per and count < lim returning count into used;
  if used is null then
    select count into used from fu_ai_usage where workspace_id = p_ws and period = per;
    return jsonb_build_object('allowed', false, 'used', used, 'limit', lim);
  end if;
  return jsonb_build_object('allowed', true, 'used', used, 'limit', lim);
end $$;

create or replace function fu_refund_ai(p_ws uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if fu_ws_role(p_ws) is null then return; end if;
  update fu_ai_usage set count = greatest(count - 1, 0) where workspace_id = p_ws and period = date_trunc('month', now())::date;
end $$;

create or replace function fu_ws_stats(p_ws uuid, p_tz text default 'UTC') returns jsonb language plpgsql stable as $$
declare tz text := fu_safe_tz(p_tz); today date := (now() at time zone fu_safe_tz(p_tz))::date; res jsonb;
begin
  select jsonb_build_object(
    'total', count(*), 'new', count(*) filter (where status = 'New'), 'contacted', count(*) filter (where status = 'Contacted'),
    'interested', count(*) filter (where status = 'Interested'), 'followup', count(*) filter (where status = 'Follow-up Required'),
    'converted', count(*) filter (where status = 'Converted'), 'lost', count(*) filter (where status = 'Lost'),
    'conversion_rate', case when count(*) = 0 then 0 else round(count(*) filter (where status = 'Converted') * 100.0 / count(*), 1) end,
    'this_month', count(*) filter (where created_at >= date_trunc('month', now())),
    'last_month', count(*) filter (where created_at >= date_trunc('month', now()) - interval '1 month' and created_at < date_trunc('month', now()))
  ) into res from fu_crm_leads where workspace_id = p_ws and deleted_at is null;
  res := res || jsonb_build_object(
    'due_today', (select count(*) from fu_follow_up_reminders where workspace_id = p_ws and status = 'pending' and (due_at at time zone tz)::date = today),
    'overdue', (select count(*) from fu_follow_up_reminders where workspace_id = p_ws and status = 'pending' and (due_at at time zone tz)::date < today),
    'upcoming', (select count(*) from fu_follow_up_reminders where workspace_id = p_ws and status = 'pending' and (due_at at time zone tz)::date > today),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'count', c) order by c desc) from (select source, count(*) c from fu_crm_leads where workspace_id = p_ws and deleted_at is null group by 1) s), '[]'::jsonb),
    'monthly', coalesce((select jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon'), 'leads', coalesce(c, 0), 'converted', coalesce(cv, 0)) order by m)
        from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
        left join (select date_trunc('month', created_at) mm, count(*) c, count(*) filter (where status = 'Converted') cv from fu_crm_leads where workspace_id = p_ws and deleted_at is null group by 1) x on x.mm = m), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'leads', coalesce(c, 0)) order by d)
        from generate_series(today - 13, today, interval '1 day') d
        left join (select (created_at at time zone tz)::date dd, count(*) c from fu_crm_leads where workspace_id = p_ws and deleted_at is null group by 1) x on x.dd = d::date), '[]'::jsonb)
  );
  return res;
end $$;

create or replace function fu_find_duplicates(p_ws uuid, p_phone text, p_email text, p_exclude uuid default null) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone, 'email', email, 'status', status)), '[]'::jsonb)
  from fu_crm_leads where workspace_id = p_ws and deleted_at is null and (p_exclude is null or id <> p_exclude)
    and ((nullif(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), '') is not null and phone_norm = regexp_replace(p_phone, '\D', '', 'g'))
      or (nullif(trim(coalesce(p_email,'')), '') is not null and email = lower(trim(p_email))))
$$;

create or replace function fu_import_leads(p_ws uuid, p_rows jsonb) returns jsonb language plpgsql as $$
declare r jsonb; cap int; cnt int; imported int := 0; dupes int := 0; invalid int := 0; limited int := 0; nm text;
begin
  if fu_ws_role(p_ws) is null then raise exception 'Not authorised'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Import at most 1000 rows at a time'; end if;
  select p.lead_limit into cap from fu_plans p where p.key = fu_effective_plan(p_ws);
  select count(*) into cnt from fu_crm_leads where workspace_id = p_ws and deleted_at is null;
  for r in select * from jsonb_array_elements(p_rows) loop
    nm := left(trim(coalesce(r->>'name','')), 200);
    if nm = '' then invalid := invalid + 1; continue; end if;
    if jsonb_array_length(fu_find_duplicates(p_ws, r->>'phone', r->>'email')) > 0 then dupes := dupes + 1; continue; end if;
    if cnt >= cap then limited := limited + 1; continue; end if;
    insert into fu_crm_leads(workspace_id, name, phone, email, category, source, description, status, priority, created_by)
    values (p_ws, nm, left(r->>'phone', 40), left(r->>'email', 200), left(r->>'category', 100), coalesce(nullif(left(r->>'source', 60), ''), 'Import'), left(r->>'description', 2000),
      case when r->>'status' in ('New','Contacted','Interested','Follow-up Required','Converted','Lost') then r->>'status' else 'New' end,
      case when r->>'priority' in ('low','medium','high') then r->>'priority' else 'medium' end, auth.uid());
    cnt := cnt + 1; imported := imported + 1;
  end loop;
  return jsonb_build_object('imported', imported, 'duplicates', dupes, 'invalid', invalid, 'over_limit', limited);
end $$;

create or replace function fu_log_export(p_ws uuid, p_count int) returns void language plpgsql security definer set search_path=public as $$
begin
  if fu_ws_role(p_ws) not in ('owner','manager') then raise exception 'Not authorised'; end if;
  perform fu_audit('export_leads', 'fu_crm_leads', p_ws::text, jsonb_build_object('rows', p_count));
end $$;

-- ---------- account lifecycle ----------
create or replace function fu_deactivate_account() returns void language plpgsql security definer set search_path=public as $$
begin
  if fu_role() = 'ceo' then raise exception 'The CEO account cannot be deactivated'; end if;
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set status = 'deactivated' where id = auth.uid() and status = 'active';
  perform fu_audit('deactivate_account', 'fu_profiles', auth.uid()::text, '{}');
end $$;

create or replace function fu_request_deletion() returns void language plpgsql security definer set search_path=public as $$
begin
  if fu_role() in ('ceo') then raise exception 'The CEO account cannot be deleted'; end if;
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set deletion_requested_at = now() where id = auth.uid();
end $$;

create or replace function fu_cancel_deletion() returns void language plpgsql security definer set search_path=public as $$
begin
  perform set_config('fu.bypass', '1', true);
  update fu_profiles set deletion_requested_at = null where id = auth.uid();
end $$;

create or replace function fu_export_my_data() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object('exported_at', now(),
    'profile', (select to_jsonb(p) - 'id' from fu_profiles p where p.id = uid),
    'workspaces', coalesce((select jsonb_agg(to_jsonb(w)) from fu_workspaces w where w.owner_id = uid), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(to_jsonb(l) - 'phone_norm') from fu_crm_leads l where l.workspace_id in (select id from fu_workspaces where owner_id = uid)), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(to_jsonb(r)) from fu_follow_up_reminders r where r.workspace_id in (select id from fu_workspaces where owner_id = uid)), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n)) from fu_lead_notes n where n.workspace_id in (select id from fu_workspaces where owner_id = uid)), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n)) from fu_notifications n where n.user_id = uid), '[]'::jsonb));
end $$;

create or replace function fu_purge_deleted() returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  with d as (delete from auth.users where id in (select id from fu_profiles where deletion_requested_at < now() - interval '30 days' and platform_role = 'customer') returning 1)
  select count(*) into n from d;
  return n;
end $$;

-- ---------- licences ----------
create or replace function fu_issue_license(p_ws uuid, p_plan text, p_expires timestamptz) returns void language plpgsql security definer set search_path=public as $$
declare k text; raw text; master text; pl record;
begin
  select decrypted_secret into master from vault.decrypted_secrets where name = 'fu_master_key';
  if master is null then raise exception 'Licence master key is not configured'; end if;
  select * into pl from fu_plans where key = p_plan;
  raw := upper(encode(extensions.gen_random_bytes(10), 'hex'));
  k := 'FUAI-' || substr(raw, 1, 5) || '-' || substr(raw, 6, 5) || '-' || substr(raw, 11, 5) || '-' || substr(raw, 16, 5);
  update fu_licenses set status = 'revoked' where workspace_id = p_ws and status = 'active';
  insert into fu_licenses(workspace_id, customer_id, plan, key_hash, key_last4, key_enc, limits, expires_at)
  values (p_ws, (select owner_id from fu_workspaces where id = p_ws), p_plan, encode(extensions.digest(k, 'sha256'), 'hex'), right(k, 4),
    extensions.pgp_sym_encrypt(k, master), jsonb_build_object('leads', pl.lead_limit, 'ai_per_month', pl.ai_limit, 'seats', pl.seat_limit), p_expires);
end $$;

create or replace function fu_reveal_license(p_ws uuid) returns text language plpgsql security definer set search_path=public as $$
declare master text; k bytea;
begin
  if fu_ws_role(p_ws) is distinct from 'owner' then raise exception 'Only the owner can view the licence key'; end if;
  select decrypted_secret into master from vault.decrypted_secrets where name = 'fu_master_key';
  select key_enc into k from fu_licenses where workspace_id = p_ws and status = 'active' order by activated_at desc limit 1;
  if k is null then raise exception 'No active licence'; end if;
  perform fu_audit('reveal_license', 'fu_licenses', p_ws::text, '{}');
  return extensions.pgp_sym_decrypt(k, master);
end $$;

create or replace function fu_regenerate_license(p_ws uuid) returns void language plpgsql security definer set search_path=public as $$
declare s record;
begin
  if fu_ws_role(p_ws) is distinct from 'owner' then raise exception 'Only the owner can regenerate the licence'; end if;
  select * into s from fu_subscriptions where workspace_id = p_ws;
  if fu_effective_plan(p_ws) = 'free' then raise exception 'A paid plan or active trial is required'; end if;
  perform fu_issue_license(p_ws, fu_effective_plan(p_ws), coalesce(s.current_period_end, s.trial_end));
  perform fu_audit('regenerate_license', 'fu_licenses', p_ws::text, '{}');
end $$;

-- ---------- secret-gated server RPCs (called by Next.js routes / cron) ----------
create or replace function fu_apply_stripe_event(p_secret text, p_event jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare eid text := p_event->>'id'; typ text := p_event->>'type'; o jsonb := p_event->'data'->'object'; ws uuid; v_plan text; v_ivl text; v_st text; own record; amt int; refund jsonb; pid text; ps timestamptz;
begin
  if not fu_check_secret(p_secret) then raise exception 'unauthorized'; end if;
  if eid is null or typ is null then raise exception 'malformed event'; end if;
  insert into fu_webhook_events(provider_event_id, type) values (eid, typ) on conflict do nothing;
  if not found then return jsonb_build_object('duplicate', true); end if;

  ws := coalesce(fu_uuid_or_null(o->'metadata'->>'workspace_id'), fu_uuid_or_null(o->>'client_reference_id'), fu_uuid_or_null(o->'subscription_details'->'metadata'->>'workspace_id'));
  if ws is null and o->>'subscription' is not null then select workspace_id into ws from fu_subscriptions where provider_subscription_id = o->>'subscription'; end if;
  if ws is null and typ like 'customer.subscription.%' then select workspace_id into ws from fu_subscriptions where provider_subscription_id = o->>'id'; end if;
  if ws is null and o->>'customer' is not null then select workspace_id into ws from fu_subscriptions where provider_customer_id = o->>'customer' limit 1; end if;
  if ws is null or not exists(select 1 from fu_workspaces where id = ws) then
    update fu_webhook_events set status = 'ignored_no_workspace' where provider_event_id = eid;
    return jsonb_build_object('ignored', 'no workspace');
  end if;
  select owner_id, name into own from fu_workspaces where id = ws;

  if typ = 'checkout.session.completed' then
    if coalesce(o->>'payment_status', 'paid') not in ('paid', 'no_payment_required') then return jsonb_build_object('ignored', 'unpaid'); end if;
    v_plan := o->'metadata'->>'plan'; v_ivl := coalesce(o->'metadata'->>'interval', 'monthly');
    if not exists(select 1 from fu_plans where key = v_plan and key <> 'free') then raise exception 'unknown plan'; end if;
    update fu_subscriptions set plan = v_plan, status = 'active', billing_interval = v_ivl, provider_customer_id = o->>'customer', provider_subscription_id = o->>'subscription',
      cancel_at_period_end = false, trial_end = null, updated_at = now() where workspace_id = ws;
    perform fu_issue_license(ws, v_plan, null);
    insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key) values (own.owner_id, ws, 'payment_success', 'Payment successful', 'Your ' || initcap(v_plan) || ' plan is now active.', '/app/subscription', 'pay:' || eid);
    perform fu_notify_staff('payment_success', 'Payment successful', own.name || ' subscribed to ' || initcap(v_plan), '/admin/revenue', 'payadmin:' || eid);
    perform fu_queue_email((select email from fu_profiles where id = own.owner_id), 'payment_confirmation', 'Your FollowUp AI ' || initcap(v_plan) || ' plan is active', 'Thank you. Your ' || initcap(v_plan) || ' plan is active and your licence key is available in the Subscription page of your dashboard.', 'payemail:' || eid);

  elsif typ = 'invoice.paid' then
    amt := coalesce((o->>'amount_paid')::int, 0);
    insert into fu_invoices(workspace_id, number, amount_cents, currency, status, provider_invoice_id, hosted_url)
    values (ws, o->>'number', amt, coalesce(o->>'currency', 'usd'), 'paid', o->>'id', o->>'hosted_invoice_url')
    on conflict (provider_invoice_id) do update set status = 'paid', amount_cents = excluded.amount_cents;
    if amt > 0 then
      insert into fu_payments(workspace_id, kind, status, amount_cents, currency, provider_payment_id, plan, country)
      values (ws, 'payment', 'collected', amt, coalesce(o->>'currency', 'usd'), o->>'id', (select plan from fu_subscriptions where workspace_id = ws), upper(left(coalesce(o->'customer_address'->>'country', o->'account_country', ''), 2)))
      on conflict (provider_payment_id) do nothing;
    end if;
    update fu_subscriptions set status = 'active', updated_at = now() where workspace_id = ws and status = 'past_due';

  elsif typ = 'invoice.payment_failed' then
    insert into fu_invoices(workspace_id, number, amount_cents, currency, status, provider_invoice_id, hosted_url)
    values (ws, o->>'number', coalesce((o->>'amount_due')::int, 0), coalesce(o->>'currency', 'usd'), 'failed', o->>'id', o->>'hosted_invoice_url')
    on conflict (provider_invoice_id) do update set status = 'failed';
    update fu_subscriptions set status = 'past_due', updated_at = now() where workspace_id = ws and status = 'active';
    insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key) values (own.owner_id, ws, 'payment_failed', 'Payment failed', 'We could not process your payment. Please update your payment method.', '/app/subscription', 'payfail:' || eid);
    perform fu_notify_staff('payment_failed', 'Payment failed', own.name, '/admin/revenue', 'payfailadmin:' || eid);
    perform fu_queue_email((select email from fu_profiles where id = own.owner_id), 'payment_failed', 'Your FollowUp AI payment failed', 'We could not process your latest payment. Please update your payment method from the Subscription page.', 'payfailemail:' || eid);

  elsif typ in ('customer.subscription.updated', 'customer.subscription.deleted') then
    v_st := case when typ = 'customer.subscription.deleted' then 'cancelled'
               else case o->>'status' when 'active' then 'active' when 'trialing' then 'active' when 'past_due' then 'past_due' else 'cancelled' end end;
    v_plan := o->'metadata'->>'plan';
    ps := case when o->>'current_period_end' ~ '^[0-9]+$' then to_timestamp((o->>'current_period_end')::bigint) end;
    update fu_subscriptions set status = v_st, current_period_end = coalesce(ps, current_period_end),
      cancel_at_period_end = coalesce((o->>'cancel_at_period_end')::boolean, cancel_at_period_end),
      plan = case when v_plan in (select key from fu_plans where key <> 'free') then v_plan else fu_subscriptions.plan end,
      billing_interval = coalesce(case when o->'items'->'data'->0->'price'->'recurring'->>'interval' = 'year' then 'annual' when o->'items'->'data'->0->'price'->'recurring'->>'interval' = 'month' then 'monthly' end, billing_interval),
      updated_at = now() where workspace_id = ws;
    if v_st = 'cancelled' then
      update fu_licenses set status = 'revoked' where workspace_id = ws and status = 'active';
      insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key) values (own.owner_id, ws, 'subscription_cancelled', 'Subscription cancelled', 'Your subscription has ended. Your workspace is now on the Free plan.', '/app/subscription', 'cancel:' || eid);
      perform fu_notify_staff('subscription_cancelled', 'Subscription cancelled', own.name, '/admin/revenue', 'canceladmin:' || eid);
    end if;

  elsif typ = 'charge.refunded' then
    refund := o->'refunds'->'data'->0;
    pid := coalesce(refund->>'id', (o->>'id') || ':' || coalesce(o->>'amount_refunded', '0'));
    amt := coalesce((refund->>'amount')::int, (o->>'amount_refunded')::int, 0);
    if amt > 0 then
      insert into fu_payments(workspace_id, kind, status, amount_cents, currency, provider_payment_id, plan)
      values (ws, 'refund', 'refunded', amt, coalesce(o->>'currency', 'usd'), pid, (select plan from fu_subscriptions where workspace_id = ws))
      on conflict (provider_payment_id) do nothing;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'workspace', ws);
end $$;

create or replace function fu_record_health(p_secret text, p_checks jsonb) returns void language plpgsql security definer set search_path=public as $$
declare c jsonb;
begin
  if not fu_check_secret(p_secret) then raise exception 'unauthorized'; end if;
  for c in select * from jsonb_array_elements(p_checks) loop
    insert into fu_health_checks(service, status, latency_ms, detail) values (c->>'service', c->>'status', nullif(c->>'latency_ms','')::int, left(c->>'detail', 300));
    if c->>'status' = 'down' then
      perform fu_log_error('critical', case when c->>'service' in ('api','database','auth','payments','jobs','integrations','email','ai','web') then c->>'service' else 'api' end, 'health_check', coalesce(c->>'detail', 'Health check failed'));
    elsif c->>'status' = 'degraded' then
      perform fu_log_error('high', case when c->>'service' in ('api','database','auth','payments','jobs','integrations','email','ai','web') then c->>'service' else 'api' end, 'slow_response', coalesce(c->>'detail', 'Service degraded'));
    end if;
  end loop;
  delete from fu_health_checks where checked_at < now() - interval '7 days';
end $$;

create or replace function fu_health_latest() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not fu_has_perm('health') then raise exception 'Not authorised'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select distinct on (service) service, status, latency_ms, detail, checked_at from fu_health_checks order by service, checked_at desc) x), '[]'::jsonb);
end $$;

create or replace function fu_claim_emails(p_secret text, p_limit int default 20) returns jsonb language plpgsql security definer set search_path=public as $$
declare rows jsonb;
begin
  if not fu_check_secret(p_secret) then raise exception 'unauthorized'; end if;
  with c as (select id from fu_email_logs where status = 'queued' order by created_at limit least(p_limit, 50) for update skip locked),
  u as (update fu_email_logs e set status = 'sending' from c where e.id = c.id returning e.id, e.to_email, e.subject, e.body)
  select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb) into rows from u;
  return rows;
end $$;

create or replace function fu_mark_email(p_secret text, p_id uuid, p_status text, p_provider_id text default null, p_error text default null) returns void language plpgsql security definer set search_path=public as $$
begin
  if not fu_check_secret(p_secret) then raise exception 'unauthorized'; end if;
  if p_status not in ('sent','failed','skipped_not_configured') then raise exception 'invalid status'; end if;
  update fu_email_logs set status = p_status, provider_id = p_provider_id, error = left(p_error, 300), sent_at = case when p_status = 'sent' then now() end where id = p_id;
  if p_status = 'failed' then perform fu_log_error('high', 'email', 'delivery_failed', coalesce(p_error, 'Email delivery failed')); end if;
end $$;

-- ---------- scheduled jobs (called by pg_cron) ----------
create or replace function fu_process_reminders() returns jsonb language plpgsql security definer set search_path=public as $$
declare a int; b int; e int;
begin
  with ins as (
    insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key)
    select coalesce(r.assigned_to, r.created_by), r.workspace_id, 'follow_up_due', 'Follow-up due: ' || r.title,
      'Due ' || to_char(r.due_at at time zone fu_safe_tz(p.timezone), 'DD Mon, HH12:MI AM'), '/app/follow-ups', 'rem:' || r.id || ':due'
    from fu_follow_up_reminders r join fu_profiles p on p.id = coalesce(r.assigned_to, r.created_by)
    where r.status = 'pending' and r.due_at <= now() and p.status = 'active' and coalesce((p.notif_prefs->>'in_app')::boolean, true)
    on conflict (dedupe_key) do nothing returning 1) select count(*) into a from ins;
  with ins as (
    insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key)
    select coalesce(r.assigned_to, r.created_by), r.workspace_id, 'follow_up_overdue', 'Overdue: ' || r.title, 'This follow-up is more than 2 hours late.', '/app/follow-ups', 'rem:' || r.id || ':overdue'
    from fu_follow_up_reminders r join fu_profiles p on p.id = coalesce(r.assigned_to, r.created_by)
    where r.status = 'pending' and r.due_at <= now() - interval '2 hours' and p.status = 'active' and coalesce((p.notif_prefs->>'in_app')::boolean, true)
    on conflict (dedupe_key) do nothing returning 1) select count(*) into b from ins;
  with ins as (
    insert into fu_email_logs(to_email, template, subject, body, dedupe_key)
    select p.email, 'follow_up_due', 'Follow-up due: ' || r.title, 'Your follow-up "' || r.title || '" is due. Open FollowUp AI to take action.', 'rem:' || r.id || ':email'
    from fu_follow_up_reminders r join fu_profiles p on p.id = coalesce(r.assigned_to, r.created_by)
    where r.status = 'pending' and r.due_at <= now() and p.status = 'active' and p.email is not null and coalesce((p.notif_prefs->>'email')::boolean, true)
    on conflict (dedupe_key) do nothing returning 1) select count(*) into e from ins;
  return jsonb_build_object('due_notifications', a, 'overdue_notifications', b, 'emails_queued', e);
end $$;

create or replace function fu_expire_trials() returns jsonb language plpgsql security definer set search_path=public as $$
declare n int; x int;
begin
  with ins as (
    insert into fu_notifications(user_id, workspace_id, type, title, body, link, dedupe_key)
    select w.owner_id, s.workspace_id, 'trial_expiring', 'Your trial ends soon', 'Your Pro trial ends on ' || to_char(s.trial_end, 'DD Mon YYYY') || '. Choose a plan to keep Pro features.', '/app/subscription', 'trial3d:' || s.workspace_id
    from fu_subscriptions s join fu_workspaces w on w.id = s.workspace_id where s.status = 'trial' and s.trial_end between now() and now() + interval '3 days'
    on conflict (dedupe_key) do nothing returning 1) select count(*) into x from ins;
  insert into fu_email_logs(to_email, template, subject, body, dedupe_key)
  select p.email, 'trial_expiring', 'Your FollowUp AI trial ends soon', 'Your Pro trial ends on ' || to_char(s.trial_end, 'DD Mon YYYY') || '. You will not be charged automatically. Choose a plan to keep Pro features.', 'trial3d:email:' || s.workspace_id
  from fu_subscriptions s join fu_workspaces w on w.id = s.workspace_id join fu_profiles p on p.id = w.owner_id
  where s.status = 'trial' and s.trial_end between now() and now() + interval '3 days' and p.email is not null
  on conflict (dedupe_key) do nothing;
  with u as (update fu_subscriptions set status = 'free', plan = 'free', updated_at = now() where status = 'trial' and trial_end < now() returning workspace_id)
  select count(*) into n from u;
  return jsonb_build_object('expiring_notified', x, 'expired', n);
end $$;

create or replace function fu_ping(p_path text) returns void language plpgsql security definer set search_path=public as $$
declare url text; sec text;
begin
  select value #>> '{}' into url from fu_platform_settings where key = 'app_url';
  select decrypted_secret into sec from vault.decrypted_secrets where name = 'fu_internal_secret';
  if url is null or url = 'null' or sec is null then return; end if;
  perform net.http_post(url := url || p_path, headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', sec), body := '{}'::jsonb, timeout_milliseconds := 20000);
end $$;

-- ---------- privileges ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'fu\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
-- helpers used only inside other functions / cron: no client access
revoke execute on function fu_audit(text, text, text, jsonb), fu_notify_staff(text, text, text, text, text), fu_queue_email(text, text, text, text, text), fu_issue_license(uuid, text, timestamptz),
  fu_process_reminders(), fu_expire_trials(), fu_purge_deleted(), fu_ping(text), fu_check_secret(text) from authenticated;
-- public (anonymous) entry points
grant execute on function fu_submit_prospect(jsonb), fu_track_pageview(text, text, text, text, text, text), fu_submit_contact(text, text, text, text), fu_log_error(text, text, text, text, jsonb),
  fu_apply_stripe_event(text, jsonb), fu_record_health(text, jsonb), fu_claim_emails(text, int), fu_mark_email(text, uuid, text, text, text) to anon, authenticated;
grant execute on function fu_has_perm(text), fu_role(), fu_is_staff() to anon;
