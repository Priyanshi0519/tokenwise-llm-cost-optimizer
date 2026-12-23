-- Opt-in. Run as the migration owner after both migrations. All fictional writes roll back.
begin;
set local statement_timeout = '8s';
set local lock_timeout = '2s';

do $$
declare
  caller text;
  rpc text;
  relation text;
  submission uuid := pg_catalog.gen_random_uuid();
  first_public_id uuid := pg_catalog.gen_random_uuid();
  collision_id uuid;
  delivery uuid;
  prior_reports bigint := (select count(*) from public.reports);
  prior_leads bigint := (select count(*) from public.leads);
  fingerprint constant text := repeat('a', 64);
  totals constant jsonb := '{
    "currentMonthlyCost":0,"currentAnnualCost":0,"operationalMonthlyCost":0,"operationalAnnualCost":0,
    "monthlySavings":0,"annualSavings":0,"savingsPercentage":null,
    "attribution":{"modelSwitch":0,"routing":0,"caching":0,"batching":0}
  }';
  payload jsonb;
  result jsonb;
begin
  foreach relation in array array['public.reports', 'public.leads', 'public.report_email_deliveries'] loop
    if not (select relrowsecurity from pg_catalog.pg_class where oid = relation::regclass)
    then raise exception 'Expected RLS on %', relation; end if;
    foreach caller in array array['anon', 'authenticated', 'service_role'] loop
      if has_table_privilege(caller, relation, 'SELECT,INSERT,UPDATE,DELETE')
      then raise exception 'Unexpected table privileges on %', relation; end if;
    end loop;
  end loop;
  foreach rpc in array array[
    'public.save_tokenwise_lead(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean)',
    'public.save_tokenwise_lead_v2(uuid,text,uuid,jsonb,text,text,text,text,text,boolean,boolean)',
    'public.get_tokenwise_public_report(uuid)', 'public.claim_tokenwise_report_email(uuid)',
    'public.settle_tokenwise_report_email(uuid,text,text,text)'
  ] loop
    foreach caller in array array['anon', 'authenticated', 'service_role'] loop
      if has_function_privilege(caller, rpc, 'EXECUTE') <> (caller = 'service_role')
      then raise exception 'Unexpected RPC privileges on %', rpc; end if;
    end loop;
  end loop;

  payload := jsonb_build_object(
    'schemaVersion', 1, 'catalogueAsOf', '2026-12-23', 'catalogueVerifiedAt', '2026-12-23', 'currency', 'USD',
    'totals', totals || '{"conditionalCommitmentSavings":0,"conditionalFinalMonthlyCost":0}'::jsonb,
    'workloads', jsonb_build_array(jsonb_build_object(
      'label', 'Workload 1', 'modelKey', 'openai:gpt-4o', 'taskType', 'chat',
      'qualityRequirement', 'good_enough_is_fine', 'totals', totals,
      'selectedPlan', '{"monthlyCost":0,"strategies":[],"segments":[{"modelKey":"openai:gpt-4o","role":"single","mode":"standard","cacheBasis":"none"}]}'::jsonb,
      'conditionalRouting', null, 'commitment', '{"status":"ineligible","discount":0.2,"monthlySavings":0,"finalMonthlyCost":0}'::jsonb,
      'alternatives', '[]'::jsonb, 'pricingSources', '["https://openai.com/api/pricing/"]'::jsonb
    ))
  );

  set local role service_role;
  result := public.save_tokenwise_lead_v2(submission, fingerprint, first_public_id, payload,
    'tokenwise-smoke@example.invalid', 'Fictional Company', null, null, 'report', false, true);
  if result is distinct from jsonb_build_object(
    'status', 'saved', 'publicId', first_public_id, 'created', true, 'emailStatus', null::text
  ) then raise exception 'Unexpected initial save result'; end if;

  result := public.save_tokenwise_lead_v2(submission, fingerprint, pg_catalog.gen_random_uuid(), payload,
    'tokenwise-smoke@example.invalid', 'Fictional Company', null, null, 'report', false, true);
  if result is distinct from jsonb_build_object(
    'status', 'saved', 'publicId', first_public_id, 'created', false, 'emailStatus', null::text
  ) then raise exception 'Replay did not return the original report identifier'; end if;

  result := public.save_tokenwise_lead_v2(submission, repeat('b', 64), pg_catalog.gen_random_uuid(), payload,
    'other@example.invalid', null, null, null, 'report', false, true);
  if result is distinct from '{"status":"conflict"}'::jsonb then raise exception 'Conflicting submission accepted'; end if;

  result := public.save_tokenwise_lead_v2(pg_catalog.gen_random_uuid(), fingerprint, first_public_id, payload,
    'collision@example.invalid', null, null, null, 'report', false, true);
  collision_id := (result ->> 'publicId')::uuid;
  if collision_id is null or collision_id = first_public_id
    or public.get_tokenwise_public_report(collision_id) is distinct from jsonb_build_object('schemaVersion', 1, 'report', payload)
  then raise exception 'Collision did not return its actual persisted report identifier'; end if;

  if public.get_tokenwise_public_report(first_public_id) is distinct from jsonb_build_object('schemaVersion', 1, 'report', payload)
    or public.get_tokenwise_public_report(pg_catalog.gen_random_uuid()) is not null
    or public.get_tokenwise_public_report('00000000-0000-0000-0000-000000000000') is not null
  then raise exception 'Unexpected public lookup result'; end if;

  result := public.claim_tokenwise_report_email(first_public_id);
  delivery := (result ->> 'deliveryId')::uuid;
  if delivery is null or result ->> 'recipient' is distinct from 'tokenwise-smoke@example.invalid'
    or public.claim_tokenwise_report_email(first_public_id) is not null
    or public.claim_tokenwise_report_email(pg_catalog.gen_random_uuid()) is not null
  then raise exception 'Dispatch claim was missing or allowed twice'; end if;

  if public.settle_tokenwise_report_email(delivery, 'accepted', '<offline-fixture>', null) is distinct from true
    or public.settle_tokenwise_report_email(delivery, 'unknown', null, 'ambiguous') is distinct from false
    or public.claim_tokenwise_report_email(first_public_id) is not null
  then raise exception 'Delivery could not be settled once'; end if;

  result := public.save_tokenwise_lead_v2(submission, fingerprint, pg_catalog.gen_random_uuid(), payload,
    'tokenwise-smoke@example.invalid', 'Fictional Company', null, null, 'report', false, true);
  if result is distinct from jsonb_build_object(
    'status', 'saved', 'publicId', first_public_id, 'created', false, 'emailStatus', 'accepted'
  ) then raise exception 'Replay did not return the existing delivery state'; end if;
  reset role;

  if (select count(*) from public.reports) <> prior_reports + 2
    or (select count(*) from public.leads) <> prior_leads + 2
  then raise exception 'Unexpected report or lead counts'; end if;
end;
$$;

rollback;
select 'TokenWise public report smoke passed and fictional records rolled back' as result;
