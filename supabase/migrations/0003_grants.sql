-- Cấp quyền bảng cho người dùng đã đăng nhập (role "authenticated").
-- Các project Supabase mới không còn tự cấp quyền trên bảng mới tạo, nên cần cấp rõ ràng.
-- Quyền theo từng dòng vẫn do Row Level Security (RLS) ở 0001/0002 quyết định:
-- mỗi người chỉ thấy/sửa dữ liệu đám cưới của mình. Khách chưa đăng nhập (anon) không có quyền gì.
-- Chạy được nhiều lần, không ảnh hưởng dữ liệu.

grant usage on schema public to authenticated;

-- Đám cưới & thành viên: chỉ đọc; sửa giới hạn theo cột (đã cấp ở 0001); thêm qua hàm RPC
grant select on public.weddings to authenticated;
grant update (name, wedding_date, total_budget) on public.weddings to authenticated;
grant select on public.members to authenticated;
grant update (display_name) on public.members to authenticated;

-- Giai đoạn, công việc, thanh toán, ảnh: đầy đủ (RLS giới hạn trong đám cưới của mình)
grant select, insert, update, delete on public.phases to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select, insert, update, delete on public.attachments to authenticated;

-- Hàm dùng trong chính sách RLS / RPC
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.storage_wedding_id(text) to authenticated;
grant execute on function public.create_wedding(text, date, bigint, text, text) to authenticated;
grant execute on function public.join_wedding(text, text) to authenticated;

-- Đảm bảo khách chưa đăng nhập không truy cập được
revoke all on public.weddings, public.members, public.phases, public.tasks, public.payments, public.attachments from anon;
