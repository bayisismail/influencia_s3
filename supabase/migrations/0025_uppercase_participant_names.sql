create or replace function uppercase_participant_full_name() returns trigger
language plpgsql set search_path = public as $$
begin
  new.full_name := upper(new.full_name);
  return new;
end $$;

create trigger t_participant_full_name_uppercase
  before insert or update of full_name on participants
  for each row execute function uppercase_participant_full_name();
