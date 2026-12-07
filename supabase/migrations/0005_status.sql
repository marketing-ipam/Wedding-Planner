-- Trạng thái công việc mới: Chưa thực hiện / Đang thực hiện / Hoàn thành / Quá hạn
-- áp dụng cho cả công việc chính (tasks) và hạng mục con (subtasks).
-- Chạy sau 0004_subtasks.sql. Chạy lại nhiều lần không sao.

-- ===== tasks: cho phép thêm trạng thái 'overdue' =====
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check check (status in ('todo', 'in_progress', 'done', 'overdue'));

-- ===== subtasks: thêm cột status (giữ cột done để tương thích, luôn = status 'done') =====
alter table public.subtasks add column if not exists status text not null default 'todo';
alter table public.subtasks drop constraint if exists subtasks_status_check;
alter table public.subtasks
  add constraint subtasks_status_check check (status in ('todo', 'in_progress', 'done', 'overdue'));

update public.subtasks set status = 'done' where done and status <> 'done';

create or replace function public.subtasks_before_write()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;

  -- Bản cũ chỉ gửi cột done: suy ra status từ done
  if tg_op = 'UPDATE' and new.done is distinct from old.done and new.status is not distinct from old.status then
    new.status := case when new.done then 'done' else 'todo' end;
  elsif tg_op = 'INSERT' and new.done and new.status = 'todo' then
    new.status := 'done';
  end if;
  new.done := (new.status = 'done');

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
