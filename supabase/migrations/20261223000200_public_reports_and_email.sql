begin;

create table public.report_email_deliveries (
  report_id uuid primary key references public.reports (id) on delete cascade,
  delivery_id uuid not null unique default pg_catalog.gen_random_uuid(),
  status text not null default 'sending',
  provider_message_id text,
  error_category text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  check ((
    (status = 'sending' and provider_message_id is null and error_category is null)
    or (status = 'accepted' and char_length(provider_message_id) between 1 and 512 and error_category is null)
    or (status = 'failed' and provider_message_id is null and error_category in ('rate_limited', 'security_unavailable', 'rejected'))
    or (status = 'unknown' and provider_message_id is null and error_category = 'ambiguous')
  ) is true)
);
alter table public.report_email_deliveries enable row level security;
revoke all on table public.report_email_deliveries from public, anon, authenticated, service_role;

create function public.save_tokenwise_lead_v2(
  p_submission_id uuid, p_fingerprint text, p_public_id uuid, p_report jsonb,
  p_email text, p_company text, p_role text, p_spend_band text,
  p_intent text, p_alert_consent boolean, p_acknowledged boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  already_saved boolean;
  outcome text;
  result jsonb;
begin
  -- Share the original RPC's lock so old and new application versions can overlap.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tokenwise-lead:' || p_submission_id::text, 0));
  select exists(select 1 from public.leads where submission_id = p_submission_id) into already_saved;
  outcome := public.save_tokenwise_lead(
    p_submission_id, p_fingerprint, p_public_id, p_report, p_email, p_company, p_role,
    p_spend_band, p_intent, p_alert_consent, p_acknowledged
  );
  if outcome = 'conflict' then
    return '{"status":"conflict"}'::jsonb;
  end if;

  select pg_catalog.jsonb_build_object(
    'status', 'saved', 'publicId', r.public_id, 'created', not already_saved,
    'emailStatus', case
      when d.status = 'accepted' then 'accepted'
      when d.status in ('sending', 'unknown') then 'uncertain'
      when d.error_category = 'rate_limited' then 'rate_limited'
      when d.status = 'failed' then 'unavailable'
    end
  ) into strict result
  from public.leads l join public.reports r on r.id = l.report_id
  left join public.report_email_deliveries d on d.report_id = r.id
  where l.submission_id = p_submission_id;
  return result;
end;
$$;

create function public.get_tokenwise_public_report(p_public_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('schemaVersion', schema_version, 'report', report_data)
  from public.reports
  where public_id = p_public_id
    and p_public_id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
$$;

create function public.claim_tokenwise_report_email(p_public_id uuid) returns jsonb
language sql security definer set search_path = ''
as $$
  with claim as (
    insert into public.report_email_deliveries (report_id)
      select r.id from public.reports r join public.leads l on l.report_id = r.id
      where r.public_id = p_public_id
    on conflict (report_id) do nothing
    returning report_id, delivery_id
  )
  select pg_catalog.jsonb_build_object('deliveryId', claim.delivery_id, 'recipient', l.email)
  from claim join public.leads l on l.report_id = claim.report_id;
$$;

create function public.settle_tokenwise_report_email(
  p_delivery_id uuid, p_status text, p_message_id text, p_error_category text
) returns boolean
language sql security definer set search_path = ''
as $$
  with settled as (
    update public.report_email_deliveries
    set status = p_status, provider_message_id = p_message_id,
        error_category = p_error_category, updated_at = pg_catalog.now()
    where delivery_id = p_delivery_id and status = 'sending'
      and p_status in ('accepted', 'failed', 'unknown')
    returning 1
  )
  select exists(select 1 from settled);
$$;

revoke all on function public.save_tokenwise_lead_v2(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean),
  public.get_tokenwise_public_report(uuid), public.claim_tokenwise_report_email(uuid),
  public.settle_tokenwise_report_email(uuid,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.save_tokenwise_lead_v2(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean),
  public.get_tokenwise_public_report(uuid), public.claim_tokenwise_report_email(uuid),
  public.settle_tokenwise_report_email(uuid,text,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
