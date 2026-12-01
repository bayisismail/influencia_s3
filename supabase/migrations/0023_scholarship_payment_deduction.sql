alter table public.registrations
  add column payment_ready boolean not null default false;

update public.registrations r set payment_ready = true
where r.status in ('payment_pending', 'proof_submitted', 'under_verification', 'confirmed')
   or exists (select 1 from public.payments p where p.registration_id = r.id);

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
  if not reg.payment_ready then
    raise exception 'payment_not_approved' using errcode = 'P0001';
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

create function public.set_registration_scholarship(
  p_registration uuid,
  p_scholarship_amount numeric,
  p_actor uuid
)
returns void
language plpgsql security definer set search_path = public as $$
declare reg registrations;
begin
  if p_scholarship_amount is null or p_scholarship_amount < 0
    or p_scholarship_amount > 10000000
    or p_scholarship_amount <> round(p_scholarship_amount, 2) then
    raise exception 'invalid_scholarship_amount' using errcode = 'P0001';
  end if;

  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
  if reg.status in ('confirmed', 'rejected', 'cancelled') then
    raise exception 'scholarship_payment_started' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from payments
    where registration_id = reg.id and status not in ('failed', 'rejected')
  ) then
    raise exception 'scholarship_payment_started' using errcode = 'P0001';
  end if;

  perform set_config('app.actor', coalesce(p_actor::text, ''), true);
  update registrations set scholarship_amount = p_scholarship_amount, payment_ready = true where id = reg.id;
end $$;

drop function public.create_payment(uuid, text, numeric, jsonb);

create function public.create_payment(
  p_registration uuid,
  p_method text,
  p_fee numeric,
  p_discount jsonb default '[]',
  p_scholarship_amount numeric default 0
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare reg registrations; s payment_settings; old payments; pid uuid; final_amount numeric;
begin
  select * into reg from registrations where id = p_registration for update;
  if not found then raise exception 'registration_not_found' using errcode='P0001'; end if;
  if reg.status in ('confirmed','rejected','cancelled') then raise exception 'invalid_state' using errcode='P0001'; end if;
  if not reg.payment_ready then raise exception 'payment_not_approved' using errcode='P0001'; end if;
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

  select * into old from payments where registration_id = reg.id
    and status in ('pending','proof_submitted','under_verification','verified') for update;
  if found then
    if old.status <> 'pending' then raise exception 'payment_in_progress' using errcode='P0001'; end if;
    update payments set status='failed' where id = old.id;
    perform log_payment_event(old.id,'superseded','pending','failed',old.amount,null,jsonb_build_object('new_method',p_method));
  end if;

  insert into payments (registration_id,method_code,status,amount,currency,fee_snapshot,settings_version)
  values (reg.id,p_method,'pending',final_amount,s.currency,
          jsonb_build_object('base_fee',s.fee_amount,'discounts',p_discount,'scholarship_amount',reg.scholarship_amount,
            'final',final_amount,'currency',s.currency,'settings_version',s.version),
          s.version)
  returning id into pid;
  perform log_payment_event(pid,'created',null,'pending',final_amount,null,jsonb_build_object('method',p_method));
  if reg.status = 'submitted' then
    update registrations set status='payment_pending' where id = reg.id;
  end if;
  return pid;
end $$;

revoke all on function public.set_registration_scholarship(uuid, numeric, uuid) from public, anon, authenticated;
grant execute on function public.set_registration_scholarship(uuid, numeric, uuid) to service_role;
revoke all on function public.create_payment(uuid, text, numeric, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.create_payment(uuid, text, numeric, jsonb, numeric) to service_role;
