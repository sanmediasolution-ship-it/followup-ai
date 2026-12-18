create or replace function fu_webhook_url_ok(u text) returns boolean language sql immutable as $$
  select u is not null and length(u) < 500
    and u ~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{2,5})?(/.*)?$'
    and u !~* '^https://(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.)'
    and u !~* '^https://[0-9.]+(:|/|$)'
    and u !~* '\.(local|internal|localhost)(:|/|$)'
$$;
alter table fu_integrations drop constraint if exists fu_integrations_webhook_url;
alter table fu_integrations add constraint fu_integrations_webhook_url check (provider <> 'webhook' or fu_webhook_url_ok(config->>'url'));

create or replace function fu_webhook_lead() returns trigger language plpgsql security definer set search_path=public, extensions as $$
declare i record; ev text;
begin
  ev := case when tg_op = 'INSERT' then 'lead.created' when new.status is distinct from old.status then 'lead.status_changed' else null end;
  if ev is null then return new; end if;
  for i in select config from fu_integrations where workspace_id = new.workspace_id and provider = 'webhook' and status = 'connected' loop
    begin
      perform net.http_post(url := i.config->>'url',
        body := jsonb_build_object('event', ev, 'workspace_id', new.workspace_id, 'lead', jsonb_build_object('id', new.id, 'name', new.name, 'phone', new.phone, 'email', new.email, 'status', new.status, 'source', new.source, 'created_at', new.created_at)),
        headers := jsonb_build_object('Content-Type', 'application/json', 'X-FollowUp-Event', ev, 'X-FollowUp-Secret', coalesce(i.config->>'secret', '')),
        timeout_milliseconds := 5000);
    exception when others then null; end;
  end loop;
  return new;
end $$;
revoke all on function fu_webhook_lead() from public, anon, authenticated;
drop trigger if exists fu_webhook_lead_trg on fu_crm_leads;
create trigger fu_webhook_lead_trg after insert or update of status on fu_crm_leads for each row execute function fu_webhook_lead();
