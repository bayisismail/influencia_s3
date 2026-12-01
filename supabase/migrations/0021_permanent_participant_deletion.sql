-- Permanently erase a participant and all directly linked registration/payment data.
insert into permissions (code) values ('participants.delete') on conflict do nothing;
insert into role_permissions (role_code, permission_code)
values ('super_admin', 'participants.delete') on conflict do nothing;

-- Immutable history is only purgeable from the narrowly scoped service-role erase function.
create or replace function forbid_mutation() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and current_setting('app.allow_participant_erasure', true) = 'on' then
    return old;
  end if;
  raise exception 'immutable_table' using errcode = 'P0001';
end $$;

create or replace function admin_delete_participant(
  p_participant uuid,
  p_actor uuid,
  p_confirmation_email text,
  p_dry_run boolean,
  p_expected_plan jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email citext;
  v_registration_ids uuid[];
  v_registration_refs text[];
  v_payment_ids uuid[];
  v_gateway_order_ids text[];
  v_gateway_payment_ids text[];
  v_proof_ids uuid[];
  v_certificate_ids uuid[];
  v_certificate_codes text[];
  v_proof_paths jsonb;
  v_certificate_paths jsonb;
  v_target_entity_ids text[];
begin
  if p_actor is null then raise exception 'invalid_actor' using errcode = 'P0001'; end if;

  select email into v_email
  from participants
  where id = p_participant
  for update;
  if not found then raise exception 'participant_not_found' using errcode = 'P0001'; end if;
  if lower(btrim(p_confirmation_email)) is distinct from lower(v_email::text) then
    raise exception 'participant_confirmation_mismatch' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(id), '{}'::uuid[]), coalesce(array_agg(reference), '{}'::text[])
  into v_registration_ids, v_registration_refs
  from registrations where participant_id = p_participant;

  select coalesce(array_agg(id), '{}'::uuid[]),
         coalesce(array_agg(gateway_order_id) filter (where gateway_order_id is not null), '{}'::text[]),
         coalesce(array_agg(gateway_payment_id) filter (where gateway_payment_id is not null), '{}'::text[])
  into v_payment_ids, v_gateway_order_ids, v_gateway_payment_ids
  from payments where registration_id = any(v_registration_ids);

  select coalesce(array_agg(id), '{}'::uuid[]),
         coalesce(jsonb_agg(storage_path order by storage_path), '[]'::jsonb)
  into v_proof_ids, v_proof_paths
  from payment_proofs where payment_id = any(v_payment_ids);

  select coalesce(array_agg(id), '{}'::uuid[]),
         coalesce(array_agg(certificate_code), '{}'::text[]),
         coalesce(jsonb_agg(pdf_path order by pdf_path) filter (where pdf_path is not null), '[]'::jsonb)
  into v_certificate_ids, v_certificate_codes, v_certificate_paths
  from certificates where registration_id = any(v_registration_ids);

  if p_dry_run then
    return jsonb_build_object(
      'paymentProofPaths', v_proof_paths,
      'certificatePdfPaths', v_certificate_paths
    );
  end if;
  if p_expected_plan is null
    or p_expected_plan->'paymentProofPaths' is distinct from v_proof_paths
    or p_expected_plan->'certificatePdfPaths' is distinct from v_certificate_paths then
    raise exception 'participant_delete_plan_changed' using errcode = 'P0001';
  end if;

  v_target_entity_ids := array[p_participant::text]
    || v_registration_ids::text[]
    || v_registration_refs
    || v_payment_ids::text[]
    || v_proof_ids::text[]
    || v_certificate_ids::text[]
    || v_certificate_codes;

  perform set_config('app.allow_participant_erasure', 'on', true);

  delete from audit_logs where entity_id = any(v_target_entity_ids);
  delete from registration_history where registration_id = any(v_registration_ids);
  delete from attendance where registration_id = any(v_registration_ids);
  delete from certificates where registration_id = any(v_registration_ids);
  delete from notifications where registration_id = any(v_registration_ids);
  delete from payment_events where payment_id = any(v_payment_ids);
  delete from refunds where payment_id = any(v_payment_ids);
  delete from payment_proofs where payment_id = any(v_payment_ids);
  delete from payment_webhooks
  where provider = 'razorpay'
    and (
      payload #>> '{payload,payment,entity,order_id}' = any(v_gateway_order_ids)
      or payload #>> '{payload,payment,entity,id}' = any(v_gateway_payment_ids)
    );
  delete from payments where id = any(v_payment_ids);
  delete from registrations where id = any(v_registration_ids);
  delete from participants where id = p_participant;

  insert into audit_logs (actor_id, action, entity_type, entity_id, after)
  values (
    p_actor,
    'participant.permanently_deleted',
    'participant',
    null,
    jsonb_build_object(
      'registrations_deleted', cardinality(v_registration_ids),
      'payments_deleted', cardinality(v_payment_ids)
    )
  );

  return jsonb_build_object(
    'registrationsDeleted', cardinality(v_registration_ids),
    'paymentsDeleted', cardinality(v_payment_ids)
  );
end $$;

revoke all on function admin_delete_participant(uuid, uuid, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function admin_delete_participant(uuid, uuid, text, boolean, jsonb) to service_role;
