-- Permanently remove only an unused, closed, unfeatured draft edition.
create or replace function delete_unused_edition(p_edition uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare ed event_editions;
begin
  select * into ed from event_editions where id = p_edition for update;
  if not found then raise exception 'edition_not_found' using errcode = 'P0001'; end if;
  if ed.status <> 'draft' or ed.registration_open or ed.is_featured then
    raise exception 'edition_not_deletable' using errcode = 'P0001';
  end if;
  if exists (select 1 from registrations where edition_id = ed.id)
    or exists (select 1 from media_gallery where edition_id = ed.id)
    or exists (select 1 from media_videos where edition_id = ed.id)
    or exists (select 1 from testimonials where edition_id = ed.id)
    or exists (select 1 from homepage_sections where edition_id = ed.id)
    or exists (select 1 from certificate_templates where edition_id = ed.id) then
    raise exception 'edition_in_use' using errcode = 'P0001';
  end if;

  delete from event_editions where id = ed.id;
end $$;

revoke all on function delete_unused_edition(uuid) from public, anon, authenticated;
grant execute on function delete_unused_edition(uuid) to service_role;
