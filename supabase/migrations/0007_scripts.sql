-- Kịch bản chương trình cho từng dịp (Dạm ngõ, Ăn hỏi, Lễ cưới…):
-- dịp (events) → phần (event_sections) → bước (event_items) có giờ bắt đầu/kết thúc.
-- Chạy sau 0006_subtask_details.sql. Chạy lại nhiều lần không sao.

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  phase_id uuid references public.phases(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  event_date date,
  location text,
  notes text,
  sort_order int not null default 0,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_wedding_idx on public.events(wedding_id, sort_order);

create table if not exists public.event_sections (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists event_sections_event_idx on public.event_sections(event_id, sort_order);

create table if not exists public.event_items (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  section_id uuid not null references public.event_sections(id) on delete cascade,
  -- giờ dạng 'HH:MM' (24h)
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  title text not null check (length(trim(title)) > 0),
  description text,
  person text,
  sort_order int not null default 0,
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_items_section_idx on public.event_items(section_id, sort_order);

-- Phần / bước phải thuộc cùng đám cưới và cùng dịp
create or replace function public.scripts_check()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'events' then
    if new.phase_id is not null
       and not exists (select 1 from public.phases p where p.id = new.phase_id and p.wedding_id = new.wedding_id) then
      raise exception 'Giai đoạn không thuộc đám cưới này';
    end if;
  elsif tg_table_name = 'event_sections' then
    if not exists (select 1 from public.events e where e.id = new.event_id and e.wedding_id = new.wedding_id) then
      raise exception 'Dịp không thuộc đám cưới này';
    end if;
  elsif tg_table_name = 'event_items' then
    if not exists (
      select 1 from public.event_sections s
      where s.id = new.section_id and s.event_id = new.event_id and s.wedding_id = new.wedding_id
    ) then
      raise exception 'Phần không thuộc dịp này';
    end if;
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.updated_at := now();
  end if;
  if tg_table_name = 'events' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists events_check on public.events;
create trigger events_check before insert or update on public.events
for each row execute function public.scripts_check();
drop trigger if exists event_sections_check on public.event_sections;
create trigger event_sections_check before insert or update on public.event_sections
for each row execute function public.scripts_check();
drop trigger if exists event_items_check on public.event_items;
create trigger event_items_check before insert or update on public.event_items
for each row execute function public.scripts_check();

-- Phân quyền: chỉ thành viên của đám cưới
alter table public.events enable row level security;
alter table public.event_sections enable row level security;
alter table public.event_items enable row level security;

drop policy if exists "events_all" on public.events;
create policy "events_all" on public.events for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));
drop policy if exists "event_sections_all" on public.event_sections;
create policy "event_sections_all" on public.event_sections for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));
drop policy if exists "event_items_all" on public.event_items;
create policy "event_items_all" on public.event_items for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

grant select, insert, update, delete on public.events, public.event_sections, public.event_items to authenticated;
revoke all on public.events, public.event_sections, public.event_items from anon;

-- Realtime để người kia thấy ngay khi sửa kịch bản
do $$
declare
  t text;
begin
  foreach t in array array['events', 'event_sections', 'event_items'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
