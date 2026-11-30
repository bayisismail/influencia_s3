-- Admin-only atomic update for participant details and editable registration answers.
create or replace function admin_update_participant_and_registration(
  p_registration uuid,
  p_participant uuid,
  p_participant_data jsonb,
  p_category participant_category,
  p_previous_participation boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare reg registrations;
begin
  select * into reg from registrations where id = p_registration for update;
  if not found or reg.participant_id <> p_participant then
    raise exception 'registration_not_found' using errcode = 'P0001';
  end if;

  update participants set
    full_name = p_participant_data->>'full_name',
    email = p_participant_data->>'email',
    mobile = p_participant_data->>'mobile',
    whatsapp = nullif(p_participant_data->>'whatsapp', ''),
    organization = nullif(p_participant_data->>'organization', ''),
    designation = nullif(p_participant_data->>'designation', ''),
    department = nullif(p_participant_data->>'department', ''),
    city = nullif(p_participant_data->>'city', ''),
    updated_at = now()
  where id = p_participant;
  if not found then raise exception 'participant_not_found' using errcode = 'P0001'; end if;

  update registrations set
    category = p_category,
    previous_participation = p_previous_participation,
    updated_at = now()
  where id = p_registration;
end $$;

revoke all on function admin_update_participant_and_registration(uuid, uuid, jsonb, participant_category, boolean) from public, anon, authenticated;
grant execute on function admin_update_participant_and_registration(uuid, uuid, jsonb, participant_category, boolean) to service_role;
