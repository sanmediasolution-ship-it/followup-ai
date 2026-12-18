-- FollowUp AI :: 002 helper functions, triggers, RLS, seed data
insert into fu_plans(key,name,price_monthly_cents,price_annual_cents,lead_limit,ai_limit,seat_limit,features,sort) values
 ('free','Free',0,0,25,10,1,'["25 lead records","Basic reminders","10 AI messages / month"]',0),
 ('starter','Starter',900,9000,500,100,2,'["500 lead records","Follow-up reminders","100 AI messages / month","2 team seats"]',1),
 ('pro','Pro',1900,19000,5000,1000,5,'["5,000 lead records","Advanced analytics","1,000 AI messages / month","5 team seats","More integrations"]',2),
 ('agency','Agency',4900,49000,50000,5000,15,'["Multiple workspaces","Team management","Advanced reports","5,000 AI messages / month","15 team seats"]',3)
on conflict (key) do nothing;

insert into fu_roles(key,description,rank) values
 ('ceo','Full business-level access',100),('admin','Operations and customer management',80),
 ('manager','Permission-based access assigned by CEO/Admin',50),('staff','Assigned leads only',20),('customer','Own workspace only',0)
on conflict (key) do nothing;

insert into fu_permissions(key,description,grantable) values
 ('dashboard','Admin dashboard overview',true),('leads','Prospect leads',true),('customers','Customer accounts',true),
 ('revenue','Revenue analytics',true),('subscriptions','Subscriptions',true),('reports','Marketing and reports',true),
 ('support','Support requests',true),('settings','Platform settings',true),
 ('health','System health and errors',false),('audit','Audit logs and email logs',false),
 ('manage_roles','Assign roles and permissions',false),('manage_admins','Manage administrators',false)
on conflict (key) do nothing;

insert into fu_role_permissions(role,permission)
select 'ceo', key from fu_permissions
on conflict do nothing;
insert into fu_role_permissions(role,permission)
select 'admin', key from fu_permissions where key <> 'manage_admins'
on conflict do nothing;
insert into fu_role_permissions(role,permission) values ('staff','leads') on conflict do nothing;

insert into fu_platform_settings(key,value) values
 ('enforce_staff_mfa','true'::jsonb),
 ('ceo_bootstrap_email','"sanmediasolution@gmail.com"'::jsonb),
 ('app_url','null'::jsonb)
on conflict (key) do nothing;

-- ---------- helpers ----------
create or replace function fu_role() returns text language sql stable security definer set search_path=public as $$
  select platform_role from fu_profiles where id = auth.uid() and status = 'active'
$$;

create or replace function fu_mfa_ok() returns boolean language plpgsql stable security definer set search_path=public as $$
declare enforce boolean;
begin
  select coalesce((value)::text::boolean, true) into enforce from fu_platform_settings where key='enforce_staff_mfa';
  enforce := coalesce(enforce, true);
  return (not enforce) or coalesce(auth.jwt()->>'aal','') = 'aal2';
end $$;

create or replace function fu_has_perm(p text) returns boolean language plpgsql stable security definer set search_path=public as $$
declare r text := fu_role();
begin
  if r is null or r = 'customer' then return false; end if;
  if r in ('ceo','admin') and not fu_mfa_ok() then return false; end if;
  if r = 'manager' then
    return exists(select 1 from fu_member_permissions where user_id = auth.uid() and permission = p);
  end if;
  return exists(select 1 from fu_role_permissions where role = r and permission = p);
end $$;

create or replace function fu_is_staff() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(fu_role() in ('ceo','admin','manager','staff'), false)
$$;

create or replace function fu_ws_role(ws uuid) returns text language sql stable security definer set search_path=public as $$
  select m.role from fu_workspace_members m join fu_profiles p on p.id = m.user_id
  where m.workspace_id = ws and m.user_id = auth.uid() and p.status = 'active'
$$;

create or replace function fu_is_member(ws uuid) returns boolean language sql stable security definer set search_path=public as $$
  select fu_ws_role(ws) is not null
$$;

create or replace function fu_shares_workspace(uid uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from fu_workspace_members a join fu_workspace_members b on a.workspace_id = b.workspace_id
                where a.user_id = auth.uid() and b.user_id = uid)
$$;

create or replace function fu_recent_auth() returns boolean language sql stable as $$
  select coalesce((select max((e->>'timestamp')::bigint) from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) e), 0)
         > extract(epoch from now())::bigint - 600
$$;

create or replace function fu_audit(p_action text, p_entity text, p_entity_id text, p_meta jsonb default '{}') returns void
language plpgsql security definer set search_path=public as $$
begin
  insert into fu_audit_logs(actor_id, actor_role, action, entity, entity_id, meta)
  values (auth.uid(), (select platform_role from fu_profiles where id = auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_meta,'{}'));
end $$;

create or replace function fu_effective_plan(ws uuid) returns text language sql stable security definer set search_path=public as $$
  select coalesce((select case
      when s.status = 'trial' and s.trial_end > now() then s.plan
      when s.status in ('active','past_due') then s.plan
      else 'free' end from fu_subscriptions s where s.workspace_id = ws), 'free')
$$;

create or replace function fu_mrr_cents(p_plan text, p_interval text, p_status text) returns int language sql stable as $$
  select case when p_status = 'active' then
    coalesce((select case when p_interval = 'annual' then round(price_annual_cents / 12.0)::int else price_monthly_cents end from fu_plans where key = p_plan), 0)
  else 0 end
$$;

-- ---------- generic triggers ----------
create or replace function fu_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create or replace function fu_audit_trg() returns trigger language plpgsql security definer set search_path=public as $$
declare diff jsonb; rid text;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb) into diff
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key not in ('updated_at','last_seen_at');
    if diff = '{}'::jsonb then return new; end if;
  elsif tg_op = 'INSERT' then diff := jsonb_build_object('new', to_jsonb(new));
  else diff := jsonb_build_object('old', to_jsonb(old)); end if;
  rid := coalesce(to_jsonb(coalesce(new, old))->>'id', to_jsonb(coalesce(new, old))->>'workspace_id', to_jsonb(coalesce(new, old))->>'user_id', '');
  insert into fu_audit_logs(actor_id, actor_role, action, entity, entity_id, meta)
  values (auth.uid(), (select platform_role from fu_profiles where id = auth.uid()), lower(tg_op), tg_table_name, rid, diff);
  return coalesce(new, old);
end $$;

create or replace function fu_audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'Audit records are immutable'; end $$;

drop trigger if exists fu_audit_no_change on fu_audit_logs;
create trigger fu_audit_no_change before update or delete on fu_audit_logs for each row execute function fu_audit_immutable();

do $$ declare t text; begin
  foreach t in array array['fu_prospect_leads','fu_profiles','fu_subscriptions','fu_workspace_members','fu_member_permissions'] loop
    execute format('drop trigger if exists fu_audit_%1$s on %1$s', t);
    execute format('create trigger fu_audit_%1$s after insert or update or delete on %1$s for each row execute function fu_audit_trg()', t);
  end loop;
end $$;

drop trigger if exists fu_touch_prospects on fu_prospect_leads;
create trigger fu_touch_prospects before update on fu_prospect_leads for each row execute function fu_touch();

-- ---------- profile guard (anti privilege escalation) ----------
create or replace function fu_profiles_guard() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(current_setting('fu.bypass', true), '') <> '1' and auth.uid() is not null then
    if new.platform_role is distinct from old.platform_role or new.status is distinct from old.status
       or new.email is distinct from old.email or new.id is distinct from old.id
       or new.terms_accepted_at is distinct from old.terms_accepted_at or new.created_at is distinct from old.created_at
       or new.deletion_requested_at is distinct from old.deletion_requested_at then
      raise exception 'Not permitted to change protected account fields';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists fu_profiles_guard_trg on fu_profiles;
create trigger fu_profiles_guard_trg before update on fu_profiles for each row execute function fu_profiles_guard();

-- ---------- signup ----------
create or replace function fu_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); wsid uuid; inv record; nm text; u jsonb := coalesce(m->'utm','{}'::jsonb);
begin
  if coalesce(m->>'terms_accepted','false') <> 'true' then
    raise exception 'You must accept the Terms and Conditions';
  end if;
  nm := nullif(trim(coalesce(m->>'full_name','')), '');
  insert into fu_profiles(id, email, full_name, phone, timezone, marketing_consent, terms_accepted_at)
  values (new.id, lower(new.email), nm, nullif(m->>'phone',''), coalesce(nullif(m->>'timezone',''), 'UTC'), coalesce((m->>'marketing_consent')::boolean, false), now());

  insert into fu_workspaces(name, owner_id, business_category, timezone)
  values (coalesce(nullif(trim(m->>'business_name'),''), coalesce(nm, split_part(new.email,'@',1)) || '''s workspace'), new.id, nullif(m->>'business_category',''), coalesce(nullif(m->>'timezone',''), 'UTC'))
  returning id into wsid;
  insert into fu_workspace_members(workspace_id, user_id, role) values (wsid, new.id, 'owner');
  insert into fu_subscriptions(workspace_id, plan, status) values (wsid, 'free', 'free');

  for inv in select * from fu_invitations where lower(email) = lower(new.email) and accepted_at is null loop
    insert into fu_workspace_members(workspace_id, user_id, role) values (inv.workspace_id, new.id, inv.role) on conflict do nothing;
    update fu_invitations set accepted_at = now() where id = inv.id;
  end loop;

  insert into fu_marketing_attribution(entity_type, entity_id, utm_source, utm_medium, utm_campaign, referrer, landing_path)
  values ('signup', new.id::text, nullif(u->>'source',''), nullif(u->>'medium',''), nullif(u->>'campaign',''), nullif(u->>'referrer',''), nullif(u->>'landing',''));

  insert into fu_notifications(user_id, type, title, body, link, dedupe_key)
  select p.id, 'new_signup', 'New signup', coalesce(nm, new.email) || ' created an account', '/admin/users', 'signup:' || new.id || ':' || p.id
  from fu_profiles p where p.platform_role in ('ceo','admin') and p.id <> new.id;
  return new;
end $$;
drop trigger if exists fu_on_auth_user_created on auth.users;
create trigger fu_on_auth_user_created after insert on auth.users for each row execute function fu_new_user();

-- ---------- CRM lead triggers ----------
create or replace function fu_lead_before() returns trigger language plpgsql security definer set search_path=public as $$
declare cap int; cnt int; r text;
begin
  new.phone_norm := nullif(regexp_replace(coalesce(new.phone,''), '\D', '', 'g'), '');
  new.email := nullif(lower(trim(coalesce(new.email,''))), '');
  if new.assigned_to is not null and not exists(select 1 from fu_workspace_members where workspace_id = new.workspace_id and user_id = new.assigned_to) then
    raise exception 'Assignee must be a member of this workspace';
  end if;
  if tg_op = 'INSERT' then
    select p.lead_limit into cap from fu_plans p where p.key = fu_effective_plan(new.workspace_id);
    select count(*) into cnt from fu_crm_leads where workspace_id = new.workspace_id and deleted_at is null;
    if cnt >= cap then raise exception 'Lead limit reached for your plan (%). Upgrade to add more leads.', cap; end if;
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.updated_at := now();
    new.workspace_id := old.workspace_id;
    if new.assigned_to is distinct from old.assigned_to and auth.uid() is not null then
      r := fu_ws_role(new.workspace_id);
      if r = 'staff' then raise exception 'Only owners and managers can assign leads'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists fu_lead_before_trg on fu_crm_leads;
create trigger fu_lead_before_trg before insert or update on fu_crm_leads for each row execute function fu_lead_before();

create or replace function fu_lead_after() returns trigger language plpgsql security definer set search_path=public as $$
declare done boolean;
begin
  if tg_op = 'INSERT' then
    insert into fu_lead_activities(workspace_id, lead_id, actor_id, type, detail) values (new.workspace_id, new.id, auth.uid(), 'created', jsonb_build_object('status', new.status));
  else
    if new.status is distinct from old.status then
      insert into fu_lead_activities(workspace_id, lead_id, actor_id, type, detail) values (new.workspace_id, new.id, auth.uid(), 'status_changed', jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.assigned_to is distinct from old.assigned_to then
      insert into fu_lead_activities(workspace_id, lead_id, actor_id, type, detail) values (new.workspace_id, new.id, auth.uid(), 'assigned', jsonb_build_object('to', new.assigned_to));
    end if;
    if new.follow_up_at is distinct from old.follow_up_at then
      insert into fu_lead_activities(workspace_id, lead_id, actor_id, type, detail) values (new.workspace_id, new.id, auth.uid(), 'follow_up_set', jsonb_build_object('at', new.follow_up_at));
    end if;
    if new.deleted_at is distinct from old.deleted_at then
      insert into fu_lead_activities(workspace_id, lead_id, actor_id, type, detail) values (new.workspace_id, new.id, auth.uid(), case when new.deleted_at is null then 'restored' else 'deleted' end, '{}');
    end if;
  end if;
  done := new.status in ('Converted','Lost') or new.deleted_at is not null;
  if done then
    update fu_follow_up_reminders set status = 'cancelled' where lead_id = new.id and auto and status = 'pending';
  elsif new.follow_up_at is not null then
    update fu_follow_up_reminders set due_at = new.follow_up_at, assigned_to = coalesce(new.assigned_to, new.created_by), title = 'Follow up with ' || new.name
      where lead_id = new.id and auto and status = 'pending';
    if not found then
      insert into fu_follow_up_reminders(workspace_id, lead_id, title, due_at, auto, assigned_to, created_by)
      values (new.workspace_id, new.id, 'Follow up with ' || new.name, new.follow_up_at, true, coalesce(new.assigned_to, new.created_by), new.created_by);
    end if;
  else
    update fu_follow_up_reminders set status = 'cancelled' where lead_id = new.id and auto and status = 'pending';
  end if;
  return new;
end $$;
drop trigger if exists fu_lead_after_trg on fu_crm_leads;
create trigger fu_lead_after_trg after insert or update on fu_crm_leads for each row execute function fu_lead_after();

-- ---------- subscription events ----------
create or replace function fu_sub_events() returns trigger language plpgsql security definer set search_path=public as $$
declare om int := 0; nm int; typ text; pold int; pnew int;
begin
  nm := fu_mrr_cents(new.plan, new.billing_interval, new.status);
  if tg_op = 'UPDATE' then
    om := fu_mrr_cents(old.plan, old.billing_interval, old.status);
    if new.status = 'trial' and old.status is distinct from 'trial' then typ := 'trial_start';
    elsif old.status = 'trial' and new.status = 'active' then typ := 'trial_convert';
    elsif old.status = 'active' and new.status = 'cancelled' then typ := 'cancel';
    elsif old.status <> 'active' and new.status = 'active' then typ := 'new';
    elsif old.status = 'active' and new.status = 'active' and (old.plan <> new.plan or old.billing_interval <> new.billing_interval) then
      typ := case when nm >= om then 'upgrade' else 'downgrade' end;
    end if;
  else
    if new.status = 'active' then typ := 'new'; elsif new.status = 'trial' then typ := 'trial_start'; end if;
  end if;
  if typ is not null then
    insert into fu_subscription_events(workspace_id, type, from_plan, to_plan, mrr_delta_cents)
    values (new.workspace_id, typ, case when tg_op='UPDATE' then old.plan end, new.plan, nm - om);
  end if;
  update fu_workspaces set plan = fu_effective_plan(new.workspace_id) where id = new.workspace_id;
  return new;
end $$;
drop trigger if exists fu_sub_events_trg on fu_subscriptions;
create trigger fu_sub_events_trg after insert or update on fu_subscriptions for each row execute function fu_sub_events();

-- ---------- RLS ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' and tablename like 'fu\_%' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy plans_read on fu_plans for select using (true);
create policy roles_read on fu_roles for select to authenticated using (fu_is_staff());
create policy perms_read on fu_permissions for select to authenticated using (fu_is_staff());
create policy roleperms_read on fu_role_permissions for select to authenticated using (fu_is_staff());
create policy memperms_read on fu_member_permissions for select to authenticated using (user_id = auth.uid() or fu_has_perm('manage_roles'));
create policy settings_read on fu_platform_settings for select to authenticated using (fu_has_perm('settings'));

create policy profiles_self on fu_profiles for select to authenticated using (id = auth.uid());
create policy profiles_staff on fu_profiles for select to authenticated using (fu_has_perm('customers') or fu_has_perm('manage_roles'));
create policy profiles_team on fu_profiles for select to authenticated using (fu_shares_workspace(id));
create policy profiles_update_self on fu_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy ws_select on fu_workspaces for select to authenticated using (fu_is_member(id) or fu_has_perm('customers'));
create policy ws_update on fu_workspaces for update to authenticated using (fu_ws_role(id) = 'owner') with check (fu_ws_role(id) = 'owner');
create policy wm_select on fu_workspace_members for select to authenticated using (fu_is_member(workspace_id) or fu_has_perm('customers'));
create policy inv_select on fu_invitations for select to authenticated using (fu_ws_role(workspace_id) in ('owner','manager'));

create policy prospects_select on fu_prospect_leads for select to authenticated using (fu_has_perm('leads') and (fu_role() <> 'staff' or assigned_to = auth.uid()));
create policy prospects_update on fu_prospect_leads for update to authenticated using (fu_has_perm('leads') and (fu_role() <> 'staff' or assigned_to = auth.uid())) with check (fu_has_perm('leads'));
create policy prospects_delete on fu_prospect_leads for delete to authenticated using (fu_role() = 'ceo' and fu_has_perm('leads'));

create policy leads_select on fu_crm_leads for select to authenticated using (
  fu_ws_role(workspace_id) in ('owner','manager') or (fu_ws_role(workspace_id) = 'staff' and (assigned_to = auth.uid() or created_by = auth.uid())));
create policy leads_insert on fu_crm_leads for insert to authenticated with check (fu_is_member(workspace_id) and created_by = auth.uid());
create policy leads_update on fu_crm_leads for update to authenticated using (
  fu_ws_role(workspace_id) in ('owner','manager') or (fu_ws_role(workspace_id) = 'staff' and (assigned_to = auth.uid() or created_by = auth.uid())))
  with check (fu_is_member(workspace_id));
create policy leads_delete on fu_crm_leads for delete to authenticated using (fu_ws_role(workspace_id) = 'owner' and deleted_at is not null);

create policy notes_select on fu_lead_notes for select to authenticated using (exists(select 1 from fu_crm_leads l where l.id = lead_id));
create policy notes_insert on fu_lead_notes for insert to authenticated with check (author_id = auth.uid() and exists(select 1 from fu_crm_leads l where l.id = lead_id and l.workspace_id = fu_lead_notes.workspace_id));
create policy act_select on fu_lead_activities for select to authenticated using (exists(select 1 from fu_crm_leads l where l.id = lead_id));

create policy rem_select on fu_follow_up_reminders for select to authenticated using (
  fu_ws_role(workspace_id) in ('owner','manager') or (fu_ws_role(workspace_id) = 'staff' and (assigned_to = auth.uid() or created_by = auth.uid())));
create policy rem_insert on fu_follow_up_reminders for insert to authenticated with check (fu_is_member(workspace_id) and created_by = auth.uid()
  and (assigned_to is null or exists(select 1 from fu_workspace_members m where m.workspace_id = fu_follow_up_reminders.workspace_id and m.user_id = assigned_to))
  and (lead_id is null or exists(select 1 from fu_crm_leads l where l.id = lead_id and l.workspace_id = fu_follow_up_reminders.workspace_id)));
create policy rem_update on fu_follow_up_reminders for update to authenticated using (
  fu_ws_role(workspace_id) in ('owner','manager') or (fu_ws_role(workspace_id) = 'staff' and (assigned_to = auth.uid() or created_by = auth.uid())))
  with check (fu_is_member(workspace_id));
create policy rem_delete on fu_follow_up_reminders for delete to authenticated using (fu_ws_role(workspace_id) in ('owner','manager'));

create policy notif_select on fu_notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on fu_notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on fu_notifications for delete to authenticated using (user_id = auth.uid());

create policy subs_select on fu_subscriptions for select to authenticated using (fu_is_member(workspace_id) or fu_has_perm('subscriptions'));
create policy subev_select on fu_subscription_events for select to authenticated using (fu_has_perm('revenue') or fu_has_perm('subscriptions'));
create policy pay_select on fu_payments for select to authenticated using (fu_ws_role(workspace_id) = 'owner' or fu_has_perm('revenue'));
create policy inv_sel on fu_invoices for select to authenticated using (fu_ws_role(workspace_id) = 'owner' or fu_has_perm('revenue'));
create policy lic_select on fu_licenses for select to authenticated using (fu_ws_role(workspace_id) = 'owner' or fu_has_perm('subscriptions'));

create policy integ_select on fu_integrations for select to authenticated using (fu_is_member(workspace_id));
create policy integ_insert on fu_integrations for insert to authenticated with check (fu_ws_role(workspace_id) in ('owner','manager') and created_by = auth.uid());
create policy integ_update on fu_integrations for update to authenticated using (fu_ws_role(workspace_id) in ('owner','manager')) with check (fu_ws_role(workspace_id) in ('owner','manager'));
create policy integ_delete on fu_integrations for delete to authenticated using (fu_ws_role(workspace_id) in ('owner','manager'));

create policy aiu_select on fu_ai_usage for select to authenticated using (fu_is_member(workspace_id));

create policy camp_select on fu_marketing_campaigns for select to authenticated using (fu_has_perm('reports'));
create policy camp_write on fu_marketing_campaigns for all to authenticated using (fu_has_perm('reports')) with check (fu_has_perm('reports'));
create policy attr_select on fu_marketing_attribution for select to authenticated using (fu_has_perm('reports'));
create policy pv_select on fu_page_views for select to authenticated using (fu_has_perm('reports'));

create policy audit_select on fu_audit_logs for select to authenticated using (fu_has_perm('audit'));
create policy err_select on fu_system_errors for select to authenticated using (fu_has_perm('health'));
create policy err_update on fu_system_errors for update to authenticated using (fu_has_perm('health')) with check (fu_has_perm('health'));
create policy health_select on fu_health_checks for select to authenticated using (fu_has_perm('health'));
create policy email_select on fu_email_logs for select to authenticated using (fu_has_perm('audit'));

create policy tix_select on fu_support_tickets for select to authenticated using (user_id = auth.uid() or fu_has_perm('support'));
create policy tix_insert on fu_support_tickets for insert to authenticated with check (user_id = auth.uid() and (workspace_id is null or fu_is_member(workspace_id)));
create policy tix_update on fu_support_tickets for update to authenticated using (fu_has_perm('support')) with check (fu_has_perm('support'));
create policy msg_select on fu_support_messages for select to authenticated using (exists(select 1 from fu_support_tickets t where t.id = ticket_id));
create policy msg_insert on fu_support_messages for insert to authenticated with check (author_id = auth.uid() and exists(select 1 from fu_support_tickets t where t.id = ticket_id)
  and is_staff = fu_has_perm('support'));

-- Direct writes to sensitive tables are only possible through SECURITY DEFINER functions.
revoke all on fu_encrypted_credentials, fu_webhook_events from anon, authenticated;
revoke update, delete on fu_audit_logs from anon, authenticated;
