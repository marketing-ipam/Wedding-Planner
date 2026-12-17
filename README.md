# Sổ tay cưới

Website theo dõi công việc và chi phí chuẩn bị đám cưới cho **cô dâu & chú rể** — mỗi người một tài khoản, dùng chung một bộ dữ liệu, cập nhật theo thời gian thực.

- **Công việc** chia theo giai đoạn nghi lễ Việt Nam (Chuẩn bị chung, Dạm ngõ, Ăn hỏi, Lễ vu quy, Lễ thành hôn, Tiệc cưới, Sau cưới), có sẵn việc mẫu; lọc theo người phụ trách / trạng thái / hạng mục; tích để đánh dấu xong (ghi lại ai xong, lúc nào).
- **Chi phí** cho từng việc: dự kiến, thực tế, bên chịu chi phí (nhà trai / nhà gái / chung).
- **Thanh toán**: ghi từng lần trả tiền — ai trả (cô dâu, chú rể, gia đình nhà trai/nhà gái, khác), bao nhiêu, ngày nào. "Đã trả" của mỗi việc tự cộng từ các lần này.
- **Ảnh đính kèm** cho từng việc: ảnh kết quả công việc và ảnh hóa đơn; ảnh được nén ở trình duyệt trước khi tải lên.
- **Cảnh báo hạn chót**: việc có màu đỏ (≤ 3 ngày hoặc quá hạn), vàng (≤ 14 ngày), xanh (còn xa); mốc sự kiện dùng ngưỡng 7 / 30 ngày. Thanh cảnh báo trên đầu trang khi có việc quá hạn/gần hạn.
- **Tổng quan**: đồng hồ đếm ngược ngày cưới, các mốc sự kiện (ngày của từng giai đoạn) có đếm ngược, % tiến độ, ngân sách, mỗi người đã chi bao nhiêu, biểu đồ chi phí, việc sắp đến hạn.
- **Chi phí**: bảng theo giai đoạn, bảng giai đoạn × người trả, nhật ký thanh toán, ma trận giai đoạn × hạng mục, xuất CSV công việc / thanh toán (mở được bằng Excel).

Công nghệ: Next.js 15 (App Router) · Supabase (Auth + Postgres + RLS + Realtime) · Tailwind CSS 4 · Recharts.

## Chạy thử nhanh (chế độ demo, không cần Supabase)
Thêm `NEXT_PUBLIC_DEMO_MODE=1` vào `.env.local` rồi `npm run dev`. App dùng một backend giả lưu ở file `.demo-data.json`, có sẵn 2 tài khoản test (cô dâu, chú rể) và dữ liệu mẫu; màn hình đăng nhập có nút đăng nhập nhanh. Thông tin tài khoản nằm trong `src/lib/demo/store.ts`. Trang Cài đặt có nút **Khôi phục dữ liệu mẫu**. Xoá dòng này khi chuyển sang Supabase thật.

## Cài đặt

### 1. Tạo project Supabase (miễn phí)
1. Vào https://supabase.com → **New project**.
2. Mở **SQL Editor**, lần lượt dán và **Run** theo đúng thứ tự:
   - `supabase/migrations/0001_init.sql` — bảng chính, phân quyền RLS, hàm tạo/tham gia đám cưới
   - `supabase/migrations/0002_payments_attachments.sql` — thanh toán, ảnh đính kèm, bucket Storage riêng tư `attachments`
   - `supabase/migrations/0003_grants.sql` — cấp quyền bảng cho người dùng đã đăng nhập (project Supabase mới không tự cấp; thiếu bước này sẽ gặp lỗi *permission denied*)
   - `supabase/migrations/0004_subtasks.sql` — hạng mục con của công việc (danh sách việc nhỏ, hạn chót riêng)
   - `supabase/migrations/0005_status.sql` — trạng thái Chưa thực hiện / Đang thực hiện / Hoàn thành / Quá hạn cho công việc và hạng mục con
   - `supabase/migrations/0006_subtask_details.sql` — chi phí, thanh toán, ảnh, ghi chú chuyển xuống việc con; công việc lớn chỉ còn tên, người thực hiện, hạn chót
   - `supabase/migrations/0007_scripts.sql` — kịch bản chương trình (timeline) cho từng dịp
3. **Authentication → Sign In / Providers → Email**: nếu không muốn phải xác nhận email khi đăng ký, tắt *Confirm email*.
4. **Project Settings → API**: chép *Project URL* và *anon public key*.

### 2. Chạy trên máy
```bash
cp .env.example .env.local   # rồi điền URL và anon key
npm install
npm run dev                  # http://localhost:3000
```

> **Lỗi "fetch failed" khi đăng ký/đăng nhập?** Thường do phần mềm diệt virus hoặc proxy công ty kiểm tra HTTPS bằng chứng chỉ riêng. Lệnh `npm run dev` / `npm run start` đã chạy Node với `--use-system-ca` để dùng kho chứng chỉ của Windows/macOS; nếu tự chạy `next` trực tiếp, hãy đặt biến `NODE_USE_SYSTEM_CA=1`.

### 3. Sử dụng
1. Người thứ nhất **Đăng ký** → chọn vai (cô dâu/chú rể), ngày cưới, ngân sách → nhận **mã mời** 6 ký tự ở trang Cài đặt.
2. Người thứ hai **Đăng ký** tài khoản riêng → chọn **Tham gia bằng mã mời** → nhập mã.
3. Cả hai cùng thấy, cùng sửa; thay đổi của người này hiện ngay ở màn hình người kia.

### 4. Deploy lên Vercel
1. Đẩy code lên GitHub, import vào https://vercel.com.
2. Thêm 2 biến môi trường `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Trong Supabase → **Authentication → URL Configuration**, đặt *Site URL* là domain Vercel của bạn.

## Lệnh
| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy môi trường phát triển |
| `npm run build` | Build production |
| `npm test` | Unit test phần thống kê |
| `npm run test:e2e` | Test E2E (Playwright, chế độ demo): đăng ký, mời người kia, thêm việc, ghi thanh toán |
| `npm run lint` | Kiểm tra code |

### Test E2E
Lần đầu cài trình duyệt cho Playwright: `npx playwright install chromium`. Sau đó `npm run test:e2e`.
Test tự chạy `next dev` ở cổng 3100 với `NEXT_PUBLIC_DEMO_MODE=1` (không gọi Supabase thật, kể cả khi `.env.local` có khoá thật), dữ liệu lưu riêng ở `e2e/.data/` và được xoá trước mỗi lần chạy, nên không ảnh hưởng `.demo-data.json`. Đổi cổng bằng biến `E2E_PORT`.

## Bảo mật dữ liệu
Mọi bảng bật Row Level Security: chỉ 2 thành viên của một đám cưới mới đọc/ghi được dữ liệu của đám cưới đó. Tạo đám cưới và tham gia chỉ đi qua hàm `create_wedding` / `join_wedding` (tối đa 2 người, mỗi vai một người). Mã mời không sửa được từ phía trình duyệt.

## Cấu trúc
```
supabase/migrations/0001_init.sql   Schema, RLS, RPC, realtime
src/lib/stats.ts                    Tính tiến độ & chi phí (có test)
src/lib/templates.ts                Giai đoạn & việc mẫu — sửa ở đây để đổi mẫu
src/app/(auth)                      Đăng nhập / đăng ký
src/app/onboarding                  Tạo / tham gia đám cưới
src/app/(app)                       Tổng quan, Công việc, Chi phí, Cài đặt + server actions
```
