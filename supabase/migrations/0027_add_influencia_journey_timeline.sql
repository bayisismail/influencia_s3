-- Add an editable, global homepage timeline without duplicating one already created in the CMS.
update homepage_sections
set content = jsonb_set(content, '{title}', '"Previous editions"'::jsonb)
where edition_id is null
  and type = 'editions'
  and content->>'title' = 'The Influencia journey';

insert into homepage_sections (edition_id, type, sort_order, status, content)
select null, 'journey', 65, 'published',
       '{"eyebrow":"Our story","title":"The Influencia journey","body":""}'::jsonb
where not exists (
  select 1 from homepage_sections where type = 'journey'
);
