alter table public.landing_events drop constraint if exists landing_events_event_check;
alter table public.landing_events add constraint landing_events_event_check
  check (event in ('visit','demo','features','pricing','signup','contact'));
