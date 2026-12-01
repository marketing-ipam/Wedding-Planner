-- Hạng mục con của công việc: danh sách việc nhỏ, đánh dấu xong từng mục, có hạn chót riêng.
-- Chạy sau 0003_grants.sql. Chạy lại nhiều lần không sao.

create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  done boolean not null default false,
  due_date date,
  sort_order int not null default 0,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subtasks_task_idx on public.subtasks(task_id, sort_order);
create index if not exists subtasks_wedding_idx on public.subtasks(wedding_id);

-- Hạng mục con phải thuộc cùng đám cưới với công việc; tự ghi ai/lúc nào hoàn thành
create or replace function public.subtasks_before_write()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;
  new.updated_at := now();
  if new.done and (tg_op = 'INSERT' or not old.done) then
    new.completed_by := auth.uid();
    new.completed_at := now();
  elsif new.done then
    new.completed_by := old.completed_by;
    new.completed_at := old.completed_at;
  else
    new.completed_by := null;
    new.completed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists subtasks_before_write on public.subtasks;
create trigger subtasks_before_write
before insert or update on public.subtasks
for each row execute function public.subtasks_before_write();

alter table public.subtasks enable row level security;
drop policy if exists "subtasks_all" on public.subtasks;
create policy "subtasks_all" on public.subtasks for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

grant select, insert, update, delete on public.subtasks to authenticated;
revoke all on public.subtasks from anon;

-- Realtime để người kia thấy ngay khi tích xong
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'subtasks'
  ) then
    alter publication supabase_realtime add table public.subtasks;
  end if;
end;
$$;
