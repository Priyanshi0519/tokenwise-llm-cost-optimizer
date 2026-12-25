-- Run after all three migrations as the migration owner. All fixture writes roll back.
begin;
set local statement_timeout = '8s';
set local lock_timeout = '2s';

do $$
declare
  fixture_version integer;
  public_id uuid;
  submission_id uuid;
  rejected_id uuid := pg_catalog.gen_random_uuid();
  fingerprint text := pg_catalog.repeat('c', 64);
  totals jsonb := '{"currentMonthlyCost":0,"currentAnnualCost":0,
    "operationalMonthlyCost":0,"operationalAnnualCost":0,"monthlySavings":0,"annualSavings":0,
    "savingsPercentage":null,"attribution":{"modelSwitch":0,"routing":0,"caching":0,"batching":0}}';
  line jsonb;
  plan jsonb;
  segment jsonb;
  payload jsonb;
  result jsonb;
begin
  set local role service_role;
  for fixture_version in 1..2 loop
    public_id := pg_catalog.gen_random_uuid();
    submission_id := pg_catalog.gen_random_uuid();
    segment := '{"modelKey":"openai:gpt-6.2-sol","role":"single","mode":"standard","cacheBasis":"none"}';
    if fixture_version = 2 then
      segment := segment || '{"monthlyRequests":0,"monthlyCost":0,"routingOverhead":0}';
    end if;
    plan := pg_catalog.jsonb_build_object('monthlyCost', 0, 'strategies', '[]'::jsonb,
      'segments', pg_catalog.jsonb_build_array(segment));
    if fixture_version = 2 then plan := plan || '{"routing":null}'; end if;
    line := pg_catalog.jsonb_build_object('label', 'Workload 1', 'modelKey', 'openai:gpt-6.2-sol',
      'taskType', 'chat', 'qualityRequirement', 'good_enough_is_fine', 'totals', totals,
      'selectedPlan', plan, 'conditionalRouting', null,
      'commitment', '{"status":"ineligible","discount":0.2,"monthlySavings":0,"finalMonthlyCost":0}'::jsonb,
      'alternatives', '[]'::jsonb, 'pricingSources', '["https://developers.openai.com/api/docs/pricing"]'::jsonb);
    if fixture_version = 2 then
      line := line || '{"monthlyRequests":0,"baselineQualityCompliant":true,"accountingOnlyBaseline":false}';
    end if;
    payload := pg_catalog.jsonb_build_object('schemaVersion', fixture_version, 'catalogueAsOf', '2026-12-21',
      'catalogueVerifiedAt', '2026-12-21', 'currency', 'USD',
      'totals', totals || '{"conditionalCommitmentSavings":0,"conditionalFinalMonthlyCost":0}',
      'workloads', pg_catalog.jsonb_build_array(line));

    result := public.save_tokenwise_lead_v2(submission_id, fingerprint, public_id, payload,
      'version@example.invalid', null, null, null, 'report', false, true);
    if result is distinct from pg_catalog.jsonb_build_object(
      'status', 'saved', 'publicId', public_id, 'created', true, 'emailStatus', null::text
    ) or public.get_tokenwise_public_report(public_id) is distinct from
      pg_catalog.jsonb_build_object('schemaVersion', fixture_version, 'report', payload)
    then raise exception 'Unexpected save or lookup for schema %', fixture_version; end if;

    result := public.save_tokenwise_lead_v2(submission_id, fingerprint, pg_catalog.gen_random_uuid(), payload,
      'version@example.invalid', null, null, null, 'report', false, true);
    if result is distinct from pg_catalog.jsonb_build_object(
      'status', 'saved', 'publicId', public_id, 'created', false, 'emailStatus', null::text
    ) then raise exception 'Versioned replay did not return the original report'; end if;
  end loop;

  begin
    perform public.save_tokenwise_lead_v2(pg_catalog.gen_random_uuid(), fingerprint, rejected_id, payload,
      'invalid-address', null, null, null, 'report', false, true);
    raise exception 'Expected lead constraint failure';
  exception when check_violation then null;
  end;
  if public.get_tokenwise_public_report(rejected_id) is not null
  then raise exception 'Report persisted after lead insertion failed'; end if;

  begin
    perform public.save_tokenwise_lead_v2(pg_catalog.gen_random_uuid(), fingerprint, rejected_id,
      payload || '{"schemaVersion":3}', 'version@example.invalid', null, null, null, 'report', false, true);
    raise exception 'Expected unsupported version rejection';
  exception when invalid_parameter_value then null;
  end;
  reset role;
end;
$$;

rollback;
select 'TokenWise report v2 smoke passed and fictional records rolled back' as result;
