begin;

-- Retain all existing rows, payload constraints, RLS and function grants.
alter table public.reports
  drop constraint reports_schema_version_check,
  add constraint reports_schema_version_check check (schema_version in (1, 2));

-- Keep the writer signature and ownership so the existing RPC wrapper and ACLs still apply.
create or replace function public.save_tokenwise_lead(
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
  payload_version integer;
begin
  if p_submission_id is null or p_public_id is null or p_fingerprint is null
    or p_fingerprint !~ '^[0-9a-f]{64}$'
    or p_acknowledged is distinct from true
    or p_email is null or p_report is null or p_intent is null or p_alert_consent is null
    or (p_report -> 'schemaVersion') is null
    or p_report -> 'schemaVersion' not in ('1'::jsonb, '2'::jsonb)
    or (p_report ->> 'catalogueAsOf') is null
    or (p_report ->> 'catalogueAsOf') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception using errcode = '22023', message = 'Invalid submission';
  end if;

  payload_version := case when p_report -> 'schemaVersion' = '2'::jsonb then 2 else 1 end;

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
        values (public_identifier, payload_version, p_report, (p_report ->> 'catalogueAsOf')::date)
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

notify pgrst, 'reload schema';
commit;
