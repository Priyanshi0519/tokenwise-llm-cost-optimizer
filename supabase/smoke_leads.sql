-- Opt-in only. Run the entire script as the migration owner in Supabase SQL Editor.
-- Fictional data is inserted inside this transaction and rolled back at the end.
begin;
set local statement_timeout = '8s';
set local lock_timeout = '2s';

do $$
declare
  rpc constant text := 'public.save_tokenwise_lead(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean)';
  caller text;
  submitted uuid := pg_catalog.gen_random_uuid();
  collision_submission uuid := pg_catalog.gen_random_uuid();
  public_identifier uuid := pg_catalog.gen_random_uuid();
  failed_identifier uuid := pg_catalog.gen_random_uuid();
  digest constant text := repeat('a', 64);
  totals constant jsonb := '{
    "currentMonthlyCost":0,"currentAnnualCost":0,"operationalMonthlyCost":0,"operationalAnnualCost":0,
    "monthlySavings":0,"annualSavings":0,"savingsPercentage":null,
    "attribution":{"modelSwitch":0,"routing":0,"caching":0,"batching":0}
  }';
  report jsonb;
begin
  foreach caller in array array['anon', 'authenticated', 'service_role'] loop
    if has_table_privilege(caller, 'public.reports', 'SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege(caller, 'public.leads', 'SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege(caller, rpc, 'EXECUTE') <> (caller = 'service_role')
    then raise exception 'Unexpected application ACL'; end if;
  end loop;
  if (select count(*) from pg_catalog.pg_class
      where oid in ('public.reports'::regclass, 'public.leads'::regclass) and relrowsecurity) <> 2
  then raise exception 'Expected RLS on both tables'; end if;

  report := jsonb_build_object(
    'schemaVersion', 1, 'catalogueAsOf', '2026-12-23', 'catalogueVerifiedAt', '2026-12-23', 'currency', 'USD',
    'totals', totals || '{"conditionalCommitmentSavings":0,"conditionalFinalMonthlyCost":0}'::jsonb,
    'workloads', jsonb_build_array(jsonb_build_object(
      'label', 'Workload 1', 'modelKey', 'openai:gpt-4o', 'taskType', 'chat',
      'qualityRequirement', 'good_enough_is_fine',
      'totals', totals,
      'selectedPlan', '{"monthlyCost":0,"strategies":[],"segments":[{"modelKey":"openai:gpt-4o","role":"single","mode":"standard","cacheBasis":"none"}]}'::jsonb,
      'conditionalRouting', null, 'commitment', '{"status":"conditional","discount":0.2,"monthlySavings":0,"finalMonthlyCost":0}'::jsonb,
      'alternatives', '[]'::jsonb, 'pricingSources', '["https://openai.com/api/pricing/"]'::jsonb
    ))
  );

  set local role service_role;
  if public.save_tokenwise_lead(submitted, digest, public_identifier, report,
    'tokenwise-smoke@example.invalid', 'Fictional Test Company', null, null, 'price_alert', true, true) <> 'saved'
  then raise exception 'Initial RPC failed'; end if;

  if public.save_tokenwise_lead(submitted, digest, pg_catalog.gen_random_uuid(), report,
    'tokenwise-smoke@example.invalid', 'Fictional Test Company', null, null, 'price_alert', true, true) <> 'saved'
  then raise exception 'Replay did not resolve to saved'; end if;

  if public.save_tokenwise_lead(submitted, repeat('b', 64), pg_catalog.gen_random_uuid(), report,
    'other@example.invalid', null, null, null, 'price_alert', true, true) <> 'conflict'
  then raise exception 'Conflicting replay accepted'; end if;

  if public.save_tokenwise_lead(collision_submission, digest, public_identifier, report,
    'collision-smoke@example.invalid', null, null, null, 'price_alert', true, true) <> 'saved'
  then raise exception 'Public UUID collision recovery failed'; end if;

  begin
    perform public.save_tokenwise_lead(pg_catalog.gen_random_uuid(), digest, failed_identifier, report,
      'tokenwise-smoke@example.invalid', null, null, 'unknown', 'price_alert', true, true);
    raise exception 'Invalid lead unexpectedly saved';
  exception when check_violation then null;
  end;
  reset role;

  if (select count(*) from public.leads l join public.reports r on r.id = l.report_id
    where l.submission_id = submitted and r.public_id = public_identifier and l.alert_consent
      and l.consent_timestamp is not null and l.acknowledged_at is not null and r.report_data = report
      and r.report_data::text not like '%example.invalid%' and r.report_data::text not like '%Fictional Test Company%') <> 1
    or (select count(*) from public.leads l join public.reports r on r.id = l.report_id
      where l.submission_id = collision_submission and r.public_id <> public_identifier) <> 1
    or exists (select 1 from public.reports where public_id = failed_identifier)
  then raise exception 'Unexpected storage or transaction result'; end if;
end;
$$;

rollback;
select 'TokenWise smoke passed and fictional records rolled back' as result;
