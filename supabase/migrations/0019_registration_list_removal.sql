-- Soft-removal keeps registration, payment, and audit history intact.
alter table registrations add column removed_at timestamptz;

create or replace function set_registration_removed(
  p_registration uuid,
  p_removed boolean,
  p_note text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_note is null or length(trim(p_note)) < 3 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if length(p_note) > 500 then raise exception 'invalid_note' using errcode = 'P0001'; end if;

  update registrations
  set removed_at = case when p_removed then coalesce(removed_at, now()) else null end
  where id = p_registration;
  if not found then raise exception 'registration_not_found' using errcode = 'P0001'; end if;
end $$;

revoke all on function set_registration_removed(uuid, boolean, text) from public, anon, authenticated;
grant execute on function set_registration_removed(uuid, boolean, text) to service_role;
