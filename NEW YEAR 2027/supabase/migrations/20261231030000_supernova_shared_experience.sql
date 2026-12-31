create extension if not exists pgcrypto;

create table if not exists public.event_settings (
  id integer primary key,
  event_name text not null,
  registration_closes_at timestamptz not null,
  reveal_at timestamptz not null,
  registration_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.event_settings (
  id, event_name, registration_closes_at, reveal_at, registration_enabled
) values (
  1, 'SUPERNOVA NEW YEAR 2027',
  '2026-12-31T21:59:59Z', '2026-12-31T22:00:00Z', true
) on conflict (id) do nothing;

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  batch text not null,
  message text not null,
  ornament_slot integer not null,
  ornament_color text not null,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  constraint participants_name_length check (char_length(btrim(display_name)) between 2 and 60),
  constraint participants_message_length check (char_length(btrim(message)) between 1 and 250),
  constraint participants_batch_allowed check (batch in ('batch_1','batch_2')),
  constraint participants_slot_range check (ornament_slot between 1 and 280),
  constraint participants_slot_unique unique (ornament_slot)
);

create index if not exists participants_created_at_idx on public.participants(created_at desc);
create index if not exists winner_result_participant_id_idx on public.winner_result(participant_id);

create table if not exists public.winner_result (
  event_id integer primary key references public.event_settings(id),
  participant_id uuid not null references public.participants(id),
  drawn_at timestamptz not null default now(),
  revealed_at timestamptz not null
);

alter table public.event_settings enable row level security;
alter table public.participants enable row level security;
alter table public.winner_result enable row level security;

revoke all on public.event_settings from anon, authenticated;
revoke all on public.participants from anon, authenticated;
revoke all on public.winner_result from anon, authenticated;

drop policy if exists "public read event settings" on public.event_settings;
create policy "public read event settings" on public.event_settings
  for select to anon, authenticated using (true);
drop policy if exists "public read participants" on public.participants;
create policy "public read participants" on public.participants
  for select to anon, authenticated using (true);
drop policy if exists "winner never public" on public.winner_result;
create policy "winner never public" on public.winner_result
  for select to anon, authenticated using (false);

grant select on public.event_settings to anon, authenticated;
grant select on public.participants to anon, authenticated;

create or replace function public.submit_participant(p_display_name text,p_batch text,p_message text,p_request_key text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_name text; v_message text; v_slot integer;
  v_existing public.participants%rowtype; v_settings public.event_settings%rowtype;
begin
  select s.* into v_settings from public.event_settings s where s.id=1;
  if v_settings.id is null or v_settings.registration_enabled=false or now()>=v_settings.registration_closes_at then
    raise exception 'registration_closed' using errcode='P0001';
  end if;
  v_name:=regexp_replace(btrim(p_display_name),'\s+',' ','g');
  v_message:=regexp_replace(btrim(p_message),'\s+',' ','g');
  if char_length(v_name) not between 2 and 60 then raise exception 'invalid_name' using errcode='22023'; end if;
  if char_length(v_message) not between 1 and 250 then raise exception 'invalid_message' using errcode='22023'; end if;
  if p_batch not in ('batch_1','batch_2') then raise exception 'invalid_batch' using errcode='22023'; end if;
  if p_request_key is not null then
    select p.* into v_existing from public.participants p where p.idempotency_key=p_request_key limit 1;
    if v_existing.id is not null then
      return jsonb_build_object('id',v_existing.id,'display_name',v_existing.display_name,'batch',v_existing.batch,'message',v_existing.message,'ornament_slot',v_existing.ornament_slot,'ornament_color',v_existing.ornament_color,'created_at',v_existing.created_at);
    end if;
  end if;
  with open_slots(slot) as (
    select s.slot from generate_series(1,280) s(slot)
    where not exists(select 1 from public.participants p where p.ornament_slot=s.slot)
  ) select o.slot into v_slot from open_slots o order by o.slot limit 1;
  if v_slot is null then raise exception 'tree_full' using errcode='P0001'; end if;
  insert into public.participants(display_name,batch,message,ornament_slot,ornament_color,idempotency_key)
  values(v_name,p_batch,v_message,v_slot,case v_slot%4 when 0 then '#d4af37' when 1 then '#9f1f32' when 2 then '#1d6a45' else '#9aa7b2' end,p_request_key)
  returning * into v_existing;
  return jsonb_build_object('id',v_existing.id,'display_name',v_existing.display_name,'batch',v_existing.batch,'message',v_existing.message,'ornament_slot',v_existing.ornament_slot,'ornament_color',v_existing.ornament_color,'created_at',v_existing.created_at);
end;
$$;
revoke all on function public.submit_participant(text,text,text,text) from public;
revoke execute on function public.submit_participant(text,text,text,text) from anon,authenticated;
grant execute on function public.submit_participant(text,text,text,text) to anon,authenticated;

create or replace function public.get_public_result()
returns table(event_id integer,name text,batch text,participant_id uuid,revealed_at timestamptz)
language sql security definer set search_path=public,pg_temp as $$
  select w.event_id,p.display_name,p.batch,w.participant_id,w.revealed_at
  from public.winner_result w
  join public.participants p on p.id=w.participant_id
  join public.event_settings e on e.id=w.event_id
  where w.revealed_at<=now()
  limit 1;
$$;
revoke all on function public.get_public_result() from public;
revoke execute on function public.get_public_result() from anon,authenticated;
grant execute on function public.get_public_result() to anon,authenticated;

create or replace function public.draw_official_winner()
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_event public.event_settings%rowtype; v_existing uuid; v_winner uuid;
begin
  select e.* into v_event from public.event_settings e where e.id=1 for update;
  if v_event.id is null then raise exception 'event_missing' using errcode='P0001'; end if;
  if now()<v_event.registration_closes_at then raise exception 'draw_too_early' using errcode='P0001'; end if;
  select w.participant_id into v_existing from public.winner_result w where w.event_id=1;
  if v_existing is not null then return v_existing; end if;
  select p.id into v_winner from public.participants p order by gen_random_uuid() limit 1;
  if v_winner is null then raise exception 'no_eligible_participants' using errcode='P0001'; end if;
  insert into public.winner_result(event_id,participant_id,revealed_at)
  values(1,v_winner,v_event.reveal_at)
  on conflict (event_id) do nothing;
  select w.participant_id into v_existing from public.winner_result w where w.event_id=1;
  return v_existing;
end;
$$;
revoke all on function public.draw_official_winner() from public;
revoke execute on function public.draw_official_winner() from anon,authenticated;

do $$ begin
  alter publication supabase_realtime add table public.participants;
exception when duplicate_object then null;
end $$;
