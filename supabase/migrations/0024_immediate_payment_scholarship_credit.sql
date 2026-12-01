-- Participants may start payment immediately. Scholarships are entered by an
-- authorised payment reviewer while verifying (or adjusting an auto-verified payment).
alter table public.registrations
  add column if not exists scholarship_credit_amount numeric not null default 0;
alter table public.registrations
  alter column scholarship_credit_amount set default 0;
update public.registrations set scholarship_credit_amount = 0 where scholarship_credit_amount is null;
alter table public.registrations
  alter column scholarship_credit_amount set not null;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.registrations'::regclass
      and conname = 'registrations_scholarship_credit_nonnegative'
  ) then
    alter table public.registrations
      add constraint registrations_scholarship_credit_nonnegative
      check (scholarship_credit_amount >= 0);
  end if;
end $$;

-- Keep the old column for compatibility with existing deployments, but never
-- let it block payment in either the application or database.
alter table public.registrations
  add column if not exists payment_ready boolean not null default true;
alter table public.registrations
  alter column payment_ready set default true;
update public.registrations set payment_ready = true where payment_ready is distinct from true;

create or replace function public.confirm_registration(
  p_registration uuid,
  p_actor uuid,
  p_scholarship_amount numeric
)
returns registration_status
language plpgsql security definer set search_path = public as $$
declare reg registrations; ed event_editions; taken int; result registration_status;
begin
  if p_scholarship_amount is null or p_scholarship_amount < 0
    or p_scholarship_amount > 10000000
    or p_scholarship_amount <> round(p_scholarship_amount, 2) then
    raise exception 'invalid_scholarship_amount' using errcode = 'P0001';
  end if;

  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  perform set_config('app.note', '', true);
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  if p_scholarship_amount <> reg.scholarship_amount then
    raise exception 'scholarship_changed' using errcode = 'P0001';
  end if;
  if reg.status = 'confirmed' then return 'confirmed'; end if;
  if reg.status in ('rejected','cancelled') then
    raise exception 'invalid_state' using errcode = 'P0001'; end if;
  select * into ed from event_editions where id = reg.edition_id for update;
  select count(*) into taken from registrations where edition_id = ed.id and status = 'confirmed';
  if taken < ed.capacity then
    update registrations set status='confirmed', confirmed_at=now(), waitlist_position=null where id = reg.id;
    result := 'confirmed';
  elsif ed.waitlist_enabled then
    update registrations set status='waitlisted',
      waitlist_position = coalesce((select max(waitlist_position) from registrations
                                    where edition_id = ed.id), 0) + 1 where id = reg.id;
    result := 'waitlisted';
  else
    raise exception 'capacity_reached' using errcode = 'P0001';
  end if;
  return result;
end $$;

create or replace function public.create_payment(
  p_registration uuid,
  p_method text,
  p_fee numeric,
  p_discount jsonb default '[]',
  p_scholarship_amount numeric default 0
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare reg registrations; s payment_settings; old payments; pid uuid; final_amount numeric; base_due numeric;
begin
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  if reg.status in ('confirmed','rejected','cancelled') then raise exception 'invalid_state' using errcode='P0001'; end if;
  if p_scholarship_amount is null or p_scholarship_amount <> reg.scholarship_amount then
    raise exception 'scholarship_changed' using errcode='P0001';
  end if;
  select * into s from payment_settings where edition_id = reg.edition_id and method_code = p_method and enabled;
  if not found then raise exception 'method_unavailable' using errcode='P0001'; end if;
  if s.deadline is not null and now() > s.deadline then raise exception 'payment_deadline_passed' using errcode='P0001'; end if;
  final_amount := greatest(0, p_fee);
  if final_amount > s.fee_amount or final_amount > greatest(0, s.fee_amount - reg.scholarship_amount) then
    raise exception 'invalid_amount' using errcode='P0001';
  end if;

  select coalesce(sum((item->>'value')::numeric), 0) into base_due
  from jsonb_array_elements(coalesce(p_discount, '[]'::jsonb)) item
  where item->>'label' = 'Scholarship award' and item->>'type' = 'fixed';
  base_due := greatest(0, final_amount + base_due);

  select * into old from payments where registration_id = reg.id
    and status in ('pending','proof_submitted','under_verification','verified') for update;
  if found then
    if old.status <> 'pending' then raise exception 'payment_in_progress' using errcode='P0001'; end if;
    update payments set status='failed' where id = old.id;
    perform log_payment_event(old.id,'superseded','pending','failed',old.amount,null,jsonb_build_object('new_method',p_method));
  end if;

  insert into payments (registration_id,method_code,status,amount,currency,fee_snapshot,settings_version)
  values (reg.id,p_method,'pending',final_amount,s.currency,
          jsonb_build_object('base_fee',s.fee_amount,'base_due',base_due,'discounts',p_discount,
            'scholarship_amount',reg.scholarship_amount,'final',final_amount,'currency',s.currency,'settings_version',s.version),
          s.version)
  returning id into pid;
  perform log_payment_event(pid,'created',null,'pending',final_amount,null,jsonb_build_object('method',p_method));
  if reg.status = 'submitted' then
    update registrations set status='payment_pending' where id = reg.id;
  end if;
  return pid;
end $$;

create or replace function public.verify_payment_with_scholarship(
  p_payment uuid,
  p_actor uuid,
  p_scholarship_amount numeric
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_registration_id uuid;
  reg registrations;
  pay payments;
  v_base_due numeric;
  v_old_scholarship numeric;
  v_refunded numeric;
  v_scholarship numeric;
  v_net_due numeric;
  v_credit_due numeric;
  v_discounts jsonb;
  v_verified_now boolean;
begin
  if p_scholarship_amount is null or p_scholarship_amount < 0
    or p_scholarship_amount > 10000000
    or p_scholarship_amount <> round(p_scholarship_amount, 2) then
    raise exception 'invalid_scholarship_amount' using errcode = 'P0001';
  end if;

  select registration_id into v_registration_id from payments where id = p_payment;
  if not found then raise exception 'payment_not_found' using errcode = 'P0001'; end if;
  select * into reg from registrations where id = v_registration_id for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  select * into pay from payments where id = p_payment for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0001'; end if;

  if pay.status not in ('proof_submitted','under_verification','pending','verified','partially_refunded') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;

  select coalesce(sum((item->>'value')::numeric), 0) into v_old_scholarship
  from jsonb_array_elements(coalesce(pay.fee_snapshot->'discounts', '[]'::jsonb)) item
  where item->>'label' = 'Scholarship award' and item->>'type' = 'fixed';
  v_base_due := greatest(0, coalesce(
    nullif(pay.fee_snapshot->>'base_due', '')::numeric,
    nullif(pay.fee_snapshot->>'final', '')::numeric + v_old_scholarship,
    pay.amount
  ));
  v_scholarship := least(p_scholarship_amount, v_base_due);
  v_net_due := round(greatest(0, v_base_due - v_scholarship), 2);
  select coalesce(sum(amount), 0) into v_refunded from refunds where payment_id = pay.id;
  v_credit_due := round(greatest(0, pay.amount - v_net_due - v_refunded), 2);
  v_verified_now := pay.status not in ('verified','partially_refunded');

  select coalesce(jsonb_agg(item), '[]'::jsonb) into v_discounts
  from jsonb_array_elements(coalesce(pay.fee_snapshot->'discounts', '[]'::jsonb)) item
  where item->>'label' <> 'Scholarship award';
  if v_scholarship > 0 then
    v_discounts := v_discounts || jsonb_build_array(jsonb_build_object(
      'label', 'Scholarship award', 'type', 'fixed', 'value', v_scholarship
    ));
  end if;

  if pay.status in ('verified','partially_refunded') and reg.scholarship_amount = v_scholarship
    and reg.scholarship_credit_amount = v_credit_due then
    return jsonb_build_object('scholarship_amount', v_scholarship, 'credit_due', v_credit_due, 'verified_now', false);
  end if;

  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  perform set_config('app.note', 'Scholarship and payment verification updated', true);
  update registrations
    set scholarship_amount = v_scholarship, scholarship_credit_amount = v_credit_due
    where id = reg.id;
  update payments
    set fee_snapshot = pay.fee_snapshot || jsonb_build_object(
      'base_due', v_base_due,
      'discounts', v_discounts,
      'scholarship_amount', v_scholarship,
      'net_due', v_net_due,
      'credit_due', v_credit_due
    ),
    status = case when v_verified_now then 'verified'::payment_status else status end,
    verified_by = case when v_verified_now then p_actor else verified_by end,
    verified_at = case when v_verified_now then now() else verified_at end,
    rejection_reason = case when v_verified_now then null else rejection_reason end
    where id = pay.id;

  if v_verified_now then
    update registrations set status='under_verification'
      where id=reg.id and status in ('payment_pending','proof_submitted');
    perform log_payment_event(pay.id,'verified',pay.status,'verified',pay.amount,p_actor,
      jsonb_build_object('scholarship_amount',v_scholarship,'net_due',v_net_due,'credit_due',v_credit_due));
  else
    perform log_payment_event(pay.id,'scholarship_adjusted',pay.status,pay.status,pay.amount,p_actor,
      jsonb_build_object('previous_scholarship',reg.scholarship_amount,'scholarship_amount',v_scholarship,
        'net_due',v_net_due,'credit_due',v_credit_due));
  end if;

  return jsonb_build_object('scholarship_amount', v_scholarship, 'credit_due', v_credit_due, 'verified_now', v_verified_now);
end $$;

create or replace function public.record_refund(p_payment uuid, p_amount numeric, p_reason text, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare p payments; v_registration_id uuid; refunded numeric; rid uuid; new_status payment_status;
begin
  select registration_id into v_registration_id from payments where id=p_payment;
  if not found then raise exception 'payment_not_found' using errcode='P0001'; end if;
  perform 1 from registrations where id=v_registration_id for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  select * into p from payments where id=p_payment for update;
  if not found then raise exception 'payment_not_found' using errcode='P0001'; end if;
  if p.status not in ('verified','partially_refunded') then raise exception 'invalid_state' using errcode='P0001'; end if;
  select coalesce(sum(amount),0) into refunded from refunds where payment_id=p.id;
  if p_amount <= 0 or refunded + p_amount > p.amount then raise exception 'invalid_amount' using errcode='P0001'; end if;
  insert into refunds (payment_id,amount,reason,recorded_by) values (p.id,p_amount,p_reason,p_actor) returning id into rid;
  new_status := case when refunded + p_amount = p.amount then 'refunded' else 'partially_refunded' end;
  update payments set status=new_status where id=p.id;
  update registrations set scholarship_credit_amount = greatest(0, scholarship_credit_amount - p_amount)
    where id=p.registration_id;
  perform log_payment_event(p.id,'refund_recorded',p.status,new_status,p_amount,p_actor,jsonb_build_object('reason',p_reason));
  return rid;
end $$;

-- Keep the same registration-then-payment lock order used by payment creation
-- and scholarship verification to prevent a gateway/admin deadlock.
create or replace function public.apply_gateway_payment(p_order text, p_gateway_payment text, p_amount numeric, p_source text)
returns uuid language plpgsql security definer set search_path = public as $$
declare p payments; v_registration_id uuid;
begin
  select registration_id into v_registration_id from payments where gateway_order_id = p_order;
  if not found then raise exception 'payment_not_found' using errcode='P0001'; end if;
  perform 1 from registrations where id=v_registration_id for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  select * into p from payments where gateway_order_id = p_order for update;
  if not found then raise exception 'payment_not_found' using errcode='P0001'; end if;
  if p.status = 'verified' then return p.id; end if;
  if p.status not in ('pending','failed','proof_submitted','under_verification') then raise exception 'invalid_state' using errcode='P0001'; end if;
  if p_amount is not null and p_amount <> p.amount then raise exception 'amount_mismatch' using errcode='P0001'; end if;
  update payments set status='verified', gateway_payment_id=p_gateway_payment, verified_at=now(), transaction_ref=p_gateway_payment where id=p.id;
  update registrations set status='under_verification' where id=p.registration_id and status in ('payment_pending','proof_submitted','submitted');
  perform log_payment_event(p.id,'gateway_verified',p.status,'verified',p.amount,null,jsonb_build_object('source',p_source,'gateway_payment_id',p_gateway_payment));
  return p.id;
end $$;

revoke all on function public.confirm_registration(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.confirm_registration(uuid, uuid, numeric) to service_role;
revoke all on function public.create_payment(uuid, text, numeric, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.create_payment(uuid, text, numeric, jsonb, numeric) to service_role;
revoke all on function public.verify_payment_with_scholarship(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.verify_payment_with_scholarship(uuid, uuid, numeric) to service_role;
revoke all on function public.record_refund(uuid, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.record_refund(uuid, numeric, text, uuid) to service_role;
revoke all on function public.apply_gateway_payment(text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.apply_gateway_payment(text, text, numeric, text) to service_role;

-- Populate credit due for existing verified payments without changing payment amounts or recording refunds.
do $$ declare item record; begin
  for item in
    select p.id as payment_id, r.scholarship_amount
    from public.payments p
    join public.registrations r on r.id = p.registration_id
    where p.status in ('verified','partially_refunded') and r.scholarship_amount > 0
  loop
    perform public.verify_payment_with_scholarship(item.payment_id, null, item.scholarship_amount);
  end loop;
end $$;
