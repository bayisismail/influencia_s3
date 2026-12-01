alter table public.registrations
  add column scholarship_amount numeric(12,2) not null default 0
  check (scholarship_amount >= 0);

drop function public.confirm_registration(uuid, uuid);

create function public.confirm_registration(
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
  if reg.status = 'confirmed' then return 'confirmed'; end if;
  if reg.status in ('rejected','cancelled') then
    raise exception 'invalid_state' using errcode = 'P0001'; end if;
  select * into ed from event_editions where id = reg.edition_id for update;
  select count(*) into taken from registrations where edition_id = ed.id and status = 'confirmed';
  if taken < ed.capacity then
    update registrations set status='confirmed', confirmed_at=now(), waitlist_position=null,
      scholarship_amount=p_scholarship_amount where id = reg.id;
    result := 'confirmed';
  elsif ed.waitlist_enabled then
    update registrations set status='waitlisted',
      waitlist_position = coalesce((select max(waitlist_position) from registrations
                                    where edition_id = ed.id), 0) + 1,
      scholarship_amount=p_scholarship_amount where id = reg.id;
    result := 'waitlisted';
  else
    raise exception 'capacity_reached' using errcode = 'P0001';
  end if;
  return result;
end $$;

revoke all on function public.confirm_registration(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.confirm_registration(uuid, uuid, numeric) to service_role;
