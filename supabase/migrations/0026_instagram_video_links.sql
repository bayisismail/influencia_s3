alter table public.media_videos
  drop constraint if exists media_videos_source_check;

alter table public.media_videos
  add constraint media_videos_source_check
  check (source in ('youtube', 'vimeo', 'instagram', 'upload'));
