-- Wedding Tracker schema
-- Chạy file này trong Supabase SQL Editor (hoặc `supabase db push`).

-- ============ Bảng ============

create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  wedding_date date,
  total_budget bigint not null default 0 check (total_budget >= 0),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.members (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('bride', 'groom')),
  display_name text not null,
  created_at timestamptz not null default now(),
  primary key (wedding_id, user_id),
  unique (wedding_id, role),
  unique (user_id) -- mỗi tài khoản chỉ thuộc một đám cưới
);

create table public.phases (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  target_date date,
  created_at timestamptz not null default now()
);
create index phases_wedding_idx on public.phases(wedding_id, sort_order);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  phase_id uuid not null references public.phases(id) on delete restrict,
  title text not null,
  notes text,
  category text not null default 'other' check (category in (
    'attire', 'rings', 'photo', 'venue', 'decor', 'offerings', 'transport', 'invitations', 'beauty', 'other'
  )),
  assignee text not null default 'both' check (assignee in ('bride', 'groom', 'both')),
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  estimated_cost bigint not null default 0 check (estimated_cost >= 0),
  actual_cost bigint not null default 0 check (actual_cost >= 0),
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  payer text not null default 'chung' check (payer in ('nha_trai', 'nha_gai', 'chung')),
  vendor text,
  sort_order int not null default 0,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_wedding_idx on public.tasks(wedding_id);
create index tasks_phase_idx on public.tasks(phase_id);

-- ============ Hàm tiện ích ============

create or replace function public.is_member(w uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members m where m.wedding_id = w and m.user_id = auth.uid()
  );
$$;

-- Tự ghi lại ai sửa / ai hoàn thành
create or replace function public.tasks_before_write()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_by := auth.uid();
    new.completed_at := now();
  elsif new.status = 'done' then
    new.completed_by := old.completed_by;
    new.completed_at := old.completed_at;
  else
    new.completed_by := null;
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_before_write
before insert or update on public.tasks
for each row execute function public.tasks_before_write();

-- Đảm bảo phase thuộc cùng đám cưới với task
create or replace function public.tasks_check_phase()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.phases p where p.id = new.phase_id and p.wedding_id = new.wedding_id) then
    raise exception 'Giai đoạn không thuộc đám cưới này';
  end if;
  return new;
end;
$$;

create trigger tasks_check_phase
before insert or update of phase_id, wedding_id on public.tasks
for each row execute function public.tasks_check_phase();

-- Tạo đám cưới + thêm người tạo làm thành viên
create or replace function public.create_wedding(
  p_name text,
  p_wedding_date date,
  p_total_budget bigint,
  p_role text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  w_id uuid;
  code text;
begin
  if auth.uid() is null then
    raise exception 'Chưa đăng nhập';
  end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Tài khoản đã thuộc một đám cưới';
  end if;
  if p_role not in ('bride', 'groom') then
    raise exception 'Vai trò không hợp lệ';
  end if;

  loop
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.weddings where invite_code = code);
  end loop;

  insert into public.weddings (name, wedding_date, total_budget, invite_code)
  values (p_name, p_wedding_date, coalesce(p_total_budget, 0), code)
  returning id into w_id;

  insert into public.members (wedding_id, user_id, role, display_name)
  values (w_id, auth.uid(), p_role, p_display_name);

  return w_id;
end;
$$;

-- Tham gia bằng mã mời (vai trò còn lại)
create or replace function public.join_wedding(p_invite_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  w_id uuid;
  taken_role text;
  new_role text;
begin
  if auth.uid() is null then
    raise exception 'Chưa đăng nhập';
  end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Tài khoản đã thuộc một đám cưới';
  end if;

  select id into w_id from public.weddings where invite_code = upper(trim(p_invite_code));
  if w_id is null then
    raise exception 'Mã mời không đúng';
  end if;

  if (select count(*) from public.members where wedding_id = w_id) >= 2 then
    raise exception 'Đám cưới này đã đủ 2 người';
  end if;

  select role into taken_role from public.members where wedding_id = w_id limit 1;
  new_role := case when taken_role = 'bride' then 'groom' else 'bride' end;

  insert into public.members (wedding_id, user_id, role, display_name)
  values (w_id, auth.uid(), new_role, p_display_name);

  return w_id;
end;
$$;

revoke all on function public.create_wedding(text, date, bigint, text, text) from public, anon;
revoke all on function public.join_wedding(text, text) from public, anon;
grant execute on function public.create_wedding(text, date, bigint, text, text) to authenticated;
grant execute on function public.join_wedding(text, text) to authenticated;

-- ============ Row Level Security ============

alter table public.weddings enable row level security;
alter table public.members enable row level security;
alter table public.phases enable row level security;
alter table public.tasks enable row level security;

create policy "weddings_select" on public.weddings for select to authenticated using (public.is_member(id));
create policy "weddings_update" on public.weddings for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy "members_select" on public.members for select to authenticated using (public.is_member(wedding_id));
create policy "members_update_self" on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "phases_all" on public.phases for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

create policy "tasks_all" on public.tasks for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

-- Chỉ cho sửa các cột an toàn (không đổi được invite_code, role...)
revoke update on public.weddings from authenticated, anon;
grant update (name, wedding_date, total_budget) on public.weddings to authenticated;
revoke update on public.members from authenticated, anon;
grant update (display_name) on public.members to authenticated;
-- Thêm thành viên / đám cưới chỉ qua RPC
revoke insert, delete on public.weddings from authenticated, anon;
revoke insert, delete on public.members from authenticated, anon;

-- ============ Realtime ============
alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.phases;
