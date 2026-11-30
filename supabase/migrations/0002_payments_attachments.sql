-- Thanh toán theo từng lần (ai trả, bao nhiêu, khi nào) + ảnh đính kèm (kết quả công việc, hóa đơn).
-- Chạy sau 0001_init.sql.

-- ============ Thanh toán ============

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  amount bigint not null check (amount > 0),
  paid_by text not null check (paid_by in ('bride', 'groom', 'family_groom', 'family_bride', 'other')),
  paid_at date not null default current_date,
  note text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index payments_task_idx on public.payments(task_id);
create index payments_wedding_idx on public.payments(wedding_id);

-- payment phải thuộc cùng đám cưới với task
create or replace function public.payments_check_task()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.tasks t where t.id = new.task_id and t.wedding_id = new.wedding_id) then
    raise exception 'Công việc không thuộc đám cưới này';
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;

create trigger payments_check_task
before insert or update on public.payments
for each row execute function public.payments_check_task();

-- tasks.paid_amount luôn bằng tổng các lần thanh toán
create or replace function public.payments_sync_paid()
returns trigger
language plpgsql
as $$
declare
  tid uuid := coalesce(new.task_id, old.task_id);
begin
  update public.tasks
     set paid_amount = (select coalesce(sum(amount), 0) from public.payments where task_id = tid)
   where id = tid;
  if tg_op = 'UPDATE' and old.task_id <> new.task_id then
    update public.tasks
       set paid_amount = (select coalesce(sum(amount), 0) from public.payments where task_id = old.task_id)
     where id = old.task_id;
  end if;
  return null;
end;
$$;

create trigger payments_sync_paid
after insert or update or delete on public.payments
for each row execute function public.payments_sync_paid();

-- Chuyển số "đã trả" cũ thành một lần thanh toán (người trả: Khác)
insert into public.payments (wedding_id, task_id, amount, paid_by, note, created_by)
select wedding_id, id, paid_amount, 'other', 'Chuyển từ số đã trả trước đây', created_by
from public.tasks
where paid_amount > 0;

alter table public.payments enable row level security;
create policy "payments_all" on public.payments for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

-- ============ Ảnh đính kèm ============

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  kind text not null default 'result' check (kind in ('result', 'invoice')),
  storage_path text not null unique,
  file_name text,
  size_bytes int,
  uploaded_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index attachments_task_idx on public.attachments(task_id);

alter table public.attachments enable row level security;
create policy "attachments_all" on public.attachments for all to authenticated
  using (public.is_member(wedding_id)) with check (public.is_member(wedding_id));

-- Bucket riêng tư, file nằm ở <wedding_id>/<task_id>/<file>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

create or replace function public.storage_wedding_id(object_name text)
returns uuid
language plpgsql
immutable
as $$
begin
  return (storage.foldername(object_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

create policy "attachments_read" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_member(public.storage_wedding_id(name)));
create policy "attachments_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.is_member(public.storage_wedding_id(name)));
create policy "attachments_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.is_member(public.storage_wedding_id(name)));

-- ============ Realtime ============
alter publication supabase_realtime add table public.payments;
alter publication supabase_realtime add table public.attachments;
