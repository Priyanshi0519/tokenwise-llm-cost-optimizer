begin;

create table public.reports (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  public_id uuid not null constraint reports_public_id_key unique,
  schema_version integer not null check (schema_version = 1),
  report_data jsonb not null,
  catalogue_as_of date not null,
  created_at timestamptz not null default pg_catalog.now(),
  constraint reports_payload check (
    pg_catalog.jsonb_typeof(report_data) = 'object'
    and pg_catalog.octet_length(report_data::text) <= 131072
    and report_data -> 'schemaVersion' = pg_catalog.to_jsonb(schema_version)
    and report_data ->> 'catalogueAsOf' = pg_catalog.to_char(catalogue_as_of, 'YYYY-MM-DD')
    and pg_catalog.jsonb_typeof(report_data -> 'totals') = 'object'
    and case when pg_catalog.jsonb_typeof(report_data -> 'workloads') = 'array'
      then pg_catalog.jsonb_array_length(report_data -> 'workloads') between 1 and 20
      else false end
    and (report_data -> 'schemaVersion') is not null
    and (report_data ->> 'catalogueAsOf') is not null
    and (report_data -> 'totals') is not null
  )
);

create table public.leads (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  report_id uuid not null unique references public.reports (id) on delete cascade,
  submission_id uuid not null unique,
  submission_fingerprint text not null check (submission_fingerprint ~ '^[0-9a-f]{64}$'),
  email text not null check (
    char_length(email) between 3 and 254 and email = pg_catalog.lower(email)
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'
  ),
  company text check (char_length(company) between 1 and 120 and company !~ '[[:cntrl:]]'),
  role text check (char_length(role) between 1 and 100 and role !~ '[[:cntrl:]]'),
  spend_band text check (spend_band in ('under_100', 'from_100_to_999', 'from_1000_to_9999', 'from_10000')),
  intent text not null check (intent in ('report', 'price_alert', 'consultation')),
  alert_consent boolean not null,
  consent_timestamp timestamptz,
  acknowledged_at timestamptz not null default pg_catalog.now(),
  created_at timestamptz not null default pg_catalog.now(),
  check (alert_consent = (intent = 'price_alert') and alert_consent = (consent_timestamp is not null))
);

alter table public.reports enable row level security;
alter table public.leads enable row level security;
revoke all on table public.reports, public.leads from public, anon, authenticated, service_role;

create function public.save_tokenwise_lead(
  p_submission_id uuid, p_fingerprint text, p_public_id uuid, p_report jsonb,
  p_email text, p_company text, p_role text, p_spend_band text,
  p_intent text, p_alert_consent boolean, p_acknowledged boolean
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  prior_fingerprint text;
  saved_report uuid;
  public_identifier uuid := p_public_id;
  constraint_hit text;
begin
  if p_submission_id is null or p_public_id is null or p_fingerprint is null
    or p_fingerprint !~ '^[0-9a-f]{64}$'
    or p_acknowledged is distinct from true
    or p_email is null or p_report is null or p_intent is null or p_alert_consent is null
    or p_report -> 'schemaVersion' is distinct from '1'::jsonb
    or (p_report ->> 'catalogueAsOf') is null
    or (p_report ->> 'catalogueAsOf') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception using errcode = '22023', message = 'Invalid submission';
  end if;

  -- Serialize submissions for the same UUID. The unique constraint also protects the invariant.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tokenwise-lead:' || p_submission_id::text, 0));
  select submission_fingerprint into prior_fingerprint
    from public.leads where submission_id = p_submission_id;
  if found then
    return case when prior_fingerprint = p_fingerprint then 'saved' else 'conflict' end;
  end if;

  for attempt in 1..3 loop
    begin
      insert into public.reports (public_id, schema_version, report_data, catalogue_as_of)
        values (public_identifier, 1, p_report, (p_report ->> 'catalogueAsOf')::date)
        returning id into saved_report;
      exit;
    exception when unique_violation then
      get stacked diagnostics constraint_hit = constraint_name;
      if constraint_hit <> 'reports_public_id_key' or attempt = 3 then raise; end if;
      public_identifier := pg_catalog.gen_random_uuid();
    end;
  end loop;

  insert into public.leads (
    report_id, submission_id, submission_fingerprint, email, company, role,
    spend_band, intent, alert_consent, consent_timestamp
  ) values (
    saved_report, p_submission_id, p_fingerprint, p_email, p_company, p_role,
    p_spend_band, p_intent, p_alert_consent, case when p_alert_consent then pg_catalog.now() end
  );
  return 'saved';
end;
$$;

revoke all on function public.save_tokenwise_lead(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.save_tokenwise_lead(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean)
  to service_role;

notify pgrst, 'reload schema';
commit;
