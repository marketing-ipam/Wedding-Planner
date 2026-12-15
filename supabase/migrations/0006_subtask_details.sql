-- Chuyển thông tin chi tiết từ công việc lớn (tasks) xuống việc con (subtasks):
-- hạng mục, người phụ trách, nhà cung cấp, ghi chú, chi phí, bên chịu chi phí, thanh toán, ảnh.
-- Công việc lớn chỉ còn: tên, người thực hiện, hạn chót (trạng thái tự tính từ việc con).
-- Chạy sau 0005_status.sql. Chạy lại nhiều lần không sao: phần chuyển dữ liệu chỉ chạy lần đầu.

-- ===== 1. Thanh toán tự cộng vào cả việc con =====
create or replace function public.payments_sync_paid()
returns trigger
language plpgsql
as $$
declare
  tid uuid := coalesce(new.task_id, old.task_id);
  sid uuid := coalesce(new.subtask_id, old.subtask_id);
begin
  update public.tasks
     set paid_amount = (select coalesce(sum(amount), 0) from public.payments where task_id = tid)
   where id = tid;
  if sid is not null then
    update public.subtasks
       set paid_amount = (select coalesce(sum(amount), 0) from public.payments where subtask_id = sid)
     where id = sid;
  end if;
  if tg_op = 'UPDATE' then
    if old.task_id <> new.task_id then
      update public.tasks
         set paid_amount = (select coalesce(sum(amount), 0) from public.payments where task_id = old.task_id)
       where id = old.task_id;
    end if;
    if old.subtask_id is not null and old.subtask_id is distinct from new.subtask_id then
      update public.subtasks
         set paid_amount = (select coalesce(sum(amount), 0) from public.payments where subtask_id = old.subtask_id)
       where id = old.subtask_id;
    end if;
  end if;
  return null;
end;
$$;

-- ===== 2. Thêm cột & chuyển dữ liệu (chỉ lần đầu) =====
do $$
declare
  fresh boolean := not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subtasks' and column_name = 'estimated_cost'
  );
begin
  if not fresh then
    return;
  end if;

  alter table public.subtasks
    add column category text not null default 'other' check (category in (
      'attire', 'rings', 'photo', 'venue', 'decor', 'offerings', 'transport', 'invitations', 'beauty', 'other'
    )),
    add column assignee text not null default 'both' check (assignee in ('bride', 'groom', 'both')),
    add column notes text,
    add column vendor text,
    add column estimated_cost bigint not null default 0 check (estimated_cost >= 0),
    add column actual_cost bigint not null default 0 check (actual_cost >= 0),
    add column paid_amount bigint not null default 0 check (paid_amount >= 0),
    add column payer text not null default 'chung' check (payer in ('nha_trai', 'nha_gai', 'chung')),
    add column updated_by uuid references auth.users(id) on delete set null default auth.uid();

  alter table public.payments add column subtask_id uuid references public.subtasks(id) on delete cascade;
  alter table public.attachments add column subtask_id uuid references public.subtasks(id) on delete cascade;
  create index payments_subtask_idx on public.payments(subtask_id);
  create index attachments_subtask_idx on public.attachments(subtask_id);

  -- Việc con hiện có thừa hưởng hạng mục / người phụ trách / bên chịu chi phí của công việc lớn
  update public.subtasks s
     set category = t.category, assignee = t.assignee, payer = t.payer
    from public.tasks t
   where t.id = s.task_id;

  -- Công việc lớn đang có chi tiết → tạo một việc con cùng tên (sort_order = -1, đứng đầu) để giữ dữ liệu
  insert into public.subtasks (
    wedding_id, task_id, title, status, due_date, sort_order,
    category, assignee, notes, vendor, estimated_cost, actual_cost, payer, created_by
  )
  select t.wedding_id, t.id, t.title,
         case when t.status in ('todo', 'in_progress', 'done', 'overdue') then t.status else 'todo' end,
         t.due_date, -1,
         t.category, t.assignee, t.notes, t.vendor, t.estimated_cost, t.actual_cost, t.payer, t.created_by
    from public.tasks t
   where t.estimated_cost > 0 or t.actual_cost > 0 or t.paid_amount > 0
      or coalesce(trim(t.notes), '') <> '' or coalesce(trim(t.vendor), '') <> ''
      or exists (select 1 from public.payments p where p.task_id = t.id)
      or exists (select 1 from public.attachments a where a.task_id = t.id);

  update public.payments p
     set subtask_id = s.id
    from public.subtasks s
   where s.task_id = p.task_id and s.sort_order = -1 and p.subtask_id is null;

  update public.attachments a
     set subtask_id = s.id
    from public.subtasks s
   where s.task_id = a.task_id and s.sort_order = -1 and a.subtask_id is null;

  -- Thông tin đã chuyển xuống việc con: xoá ở công việc lớn để không bị cộng hai lần
  update public.tasks t
     set estimated_cost = 0, actual_cost = 0, notes = null, vendor = null
   where exists (select 1 from public.subtasks s where s.task_id = t.id and s.sort_order = -1);
end;
$$;

-- ===== 3. Kiểm tra tính nhất quán =====
create or replace function public.payments_check_task()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;
  if new.subtask_id is not null
     and not exists (select 1 from public.subtasks s where s.id = new.subtask_id and s.task_id = new.task_id) then
    raise exception 'Việc con không thuộc công việc này';
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;

create or replace function public.attachments_check()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;
  if new.subtask_id is not null
     and not exists (select 1 from public.subtasks s where s.id = new.subtask_id and s.task_id = new.task_id) then
    raise exception 'Việc con không thuộc công việc này';
  end if;
  return new;
end;
$$;

drop trigger if exists attachments_check on public.attachments;
create trigger attachments_check
before insert or update on public.attachments
for each row execute function public.attachments_check();

-- Ghi lại ai sửa việc con lần cuối
create or replace function public.subtasks_before_write()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;

  if tg_op = 'UPDATE' and new.done is distinct from old.done and new.status is not distinct from old.status then
    new.status := case when new.done then 'done' else 'todo' end;
  elsif tg_op = 'INSERT' and new.done and new.status = 'todo' then
    new.status := 'done';
  end if;
  new.done := (new.status = 'done');

  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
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
