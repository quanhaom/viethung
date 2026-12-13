# DriveTrack v1.1 – Trung tâm Minh Khang

Bộ nguồn đầy đủ: React/Vite, Supabase Auth/Postgres/Storage/Edge Functions/Cron, Resend, GitHub Actions, Vercel. Có 2 admin (Việt Hưng, Hà Vy), 1 KTV, 8 hồ sơ giáo viên, 3 xe, 3 ca. Học viên chỉ cần email nhận lịch, không có tài khoản trong phiên bản này. Giáo viên có tài khoản riêng do Admin cấp.

## 1. Nâng cấp từ v0.5 (khuyến nghị nếu đã có dữ liệu)

1. Sao lưu thư mục dự án và database; dừng Vite. Chép các thư mục `src`, `supabase`, `tests`, `.github` và file cấu hình gốc từ ZIP vào dự án, ghi đè file trùng. Giữ `.env.local`, `.git`, và file lock hiện tại; không ghi đè dữ liệu Supabase.
2. SQL Editor: chạy **006_admin_names.sql**, **007_accounts_notifications.sql** theo thứ tự, một lần (006 có thể chạy lại). Không chạy lại 001–005 nếu đã áp dụng. 008 chỉ chạy khi cấu hình mail ở mục 5.
3. Nếu tên admin đã được tùy chỉnh trước đó, 006 không đoán danh tính. Kiểm tra `select p.id,p.name,u.email from public.staff_profiles p join auth.users u on u.id=p.id where p.role='admin';` và cập nhật theo email chính xác, ví dụ:
   `update public.staff_profiles p set name='Việt Hưng' from auth.users u where p.id=u.id and p.role='admin' and lower(u.email)=lower('EMAIL_THAT_CUA_HUNG');`
   Tương tự Hà Vy. Không đổi mật khẩu hay ID.
4. PowerShell: `npm install`, `npm test`, `npm run build`, `npm run dev`. Commit `package-lock.json` mới.

## 2. Cài mới (chỉ khi database chưa có schema DriveTrack)

Cài Node.js 22 LTS (>=22.12), Git, VS Code. Giải nén vào thư mục dự án. Tạo Supabase Project. Chạy 001 trong SQL Editor; tạo 3 user qua Authentication > Users, tắt đăng ký công khai. Điền ba email thật vào 002, chạy 002 một lần. Chạy 003, 004, 005, 006, 007 lần lượt. Không chạy 008 cho đến khi có mail secrets.

```powershell
npm install
Copy-Item .env.example .env.local
code .
npm test
npm run build
npm run dev
```

Điền Project URL và publishable/anon key thật vào `.env.local` (không dùng service role). Khởi động lại Vite. Mở http://localhost:5173. Không gửi password/token lên chat, không commit secret.

## 3. Quy tắc vận hành

- Admin sửa hồ sơ GV, xe, chương trình B1/B2; KTV nhập học viên, xếp lịch, DAT. Chương trình và loại hộp số cấu hình riêng, không hard-code chỉ tiêu. Ca 07–12, 12–18, 18–24, ngày ca 3 tính theo ngày bắt đầu. Xe số tự động dùng được cho học viên số sàn; không cho chiều ngược. Xếp lịch greedy có trọng số, chưa tối ưu toàn cục. Mỗi ca/xe chỉ 1 học viên trong mô hình hiện tại.
- DAT: OCR trên trình duyệt, đọc phiên và tổng tích lũy; xác nhận thủ công trước khi lưu. GV lấy từ lịch xe, không lấy tên trên ảnh. Giờ đăng nhập máy chỉ là gợi ý, phải xác nhận thời gian GV thực sự dạy. Bản ghi mới lưu trực tiếp, không chờ duyệt; tổng tích lũy mới nhất không cộng lặp. Chỉ tiêu trên máy không thay thế xác nhận điều kiện sát hạch. Ảnh private; cần quy trình lưu giữ và quyền truy cập hợp pháp.
- Báo cáo ngày/tuần/tháng, giờ công, lịch sử xe, DAT hiện tại, xuất Excel 6 sheet.
- Nhập email liên hệ cho giáo viên và học viên. Admin kích hoạt giáo viên rồi vào **Tài khoản giáo viên** để cấp tài khoản với email đó và mật khẩu tạm >=12 ký tự. Chuyển mật khẩu tạm qua kênh riêng, yêu cầu đổi khi đăng nhập; chưa có bắt buộc đổi lần đầu. Email liên hệ thay đổi không tự đổi login. Reset hoặc đổi login qua Supabase Authentication (chủ dự án). Khi GV ngừng hoạt động, RPC cổng riêng từ chối truy cập. Cổng GV chỉ cho xem lịch và công của mình, tên học viên được phân, đổi mật khẩu; không xem ảnh DAT hay dữ liệu người khác. KTV không cấp được tài khoản. Admin không cần nhập service role vào giao diện.

## 4. Deploy Edge Functions cấp tài khoản và gửi mail

Từ thư mục dự án, dùng Supabase CLI (Node >=20 cho npx). Nếu chưa có `supabase/config.toml`, chạy `npx supabase init` để tạo config, giữ nguyên thư mục functions. Các lệnh dưới đây yêu cầu bạn có quyền quản trị project Supabase. `PROJECT_REF` lấy từ dashboard URL.

```powershell
npx supabase login
npx supabase link --project-ref PROJECT_REF
npx supabase functions deploy teacher-account --project-ref PROJECT_REF --no-verify-jwt
npx supabase functions deploy send-notifications --project-ref PROJECT_REF --no-verify-jwt
```

`--no-verify-jwt` ở gateway để hỗ trợ token Auth mới; **teacher-account tự xác thực JWT bằng auth.getUser rồi kiểm tra role admin**, còn send-notifications chỉ nhận POST có x-cron-secret đúng. Không bỏ các kiểm tra này. SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY do runtime Edge Functions cấp; tuyệt đối không đặt chúng vào `VITE_*`.

## 5. Email tự động

Tạo tài khoản Resend tại https://resend.com, xác minh domain gửi qua DNS, tạo API key. Thêm Edge Function Secrets trong Supabase Dashboard (không commit):
- `RESEND_API_KEY`: khóa API Resend
- `MAIL_FROM`: ví dụ `DriveTrack <lich@tenmiencuaban.vn>` (domain đã xác minh)
- `MAIL_CRON_SECRET`: chuỗi bí mật ngẫu nhiên dài, có thể tạo bằng PowerShell `([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))`

Bật pg_cron và pg_net trong Supabase Database > Extensions. Mở `supabase/008_schedule_mail_job.example.sql`, thay hai placeholder bằng URL thật và đúng MAIL_CRON_SECRET, chạy bản đã sửa **trực tiếp trong SQL Editor**, không lưu bản có secret vào repo. Vault lưu secret cho cron. Nếu cần đổi secret, cập nhật secret cũ trong Vault thay vì tạo trùng. Cron mặc định mỗi 5 phút.

- Tạo lịch: email cho GV và HV. Đổi lịch: hủy cũ + tạo mới (2 thông báo). Hủy lịch: email cho cả hai. Lịch được tạo quá khứ không gửi thông báo lịch mới.
- Nhắc trong 24h và 2h trước ca, tối đa một email/mốc/người/lịch. Nếu tạo lịch sát giờ thì chỉ nhắc mốc còn phù hợp; có thể trùng gần thời điểm thư tạo lịch. Điều chỉnh mốc trong `enqueue_reminders` bằng migration mới; chưa có UI cấu hình mốc.
- DAT lưu: HV nhận kết quả trên ảnh, GV theo lịch nhận số phút công. Ca kết thúc trên 1h chưa ghi nhận: nhắc GV liên hệ KTV, không tự quy kết vắng mặt. Nhắc thiếu DAT chỉ quét các ca kết thúc trong 24h gần nhất. Thông báo khác: Admin/KTV chọn hồ sơ và soạn nội dung ở **Thông báo email**. Không gửi tùy ý tới địa chỉ ngoài hồ sơ.
- Worker lấy địa chỉ đang hoạt động khi gửi, bỏ qua nếu thiếu email. Hàng đợi có lease và retry giới hạn, dùng idempotency key của Resend. Trạng thái API đã nhận không bảo đảm thư vào inbox. Không có webhook delivery/bounce hoặc nút gửi lại ở bản này. Giới hạn/gói Resend và Supabase cần phù hợp số lượng gửi thực tế. Dừng cron nếu chưa muốn gửi: `select cron.unschedule('drivetrack-mail-every-5-min');`.
- Test: dùng hồ sơ thử với email bạn kiểm soát. Tạo ca tương lai, kiểm tra mail_outbox và màn hình Thông báo email. Kiểm tra tạo/hủy, nhắc, DAT, lỗi API, không có email, GV không đọc được lịch người khác. Cron chỉ chạy sau cấu hình; không có gửi mail thật từ gói code này.

## 6. GitHub CI/CD và Vercel

```powershell
npm test
npm run build
git init
git branch -M main
git add .
git commit -m "DriveTrack v1.1 - teacher accounts and notifications"
# Nếu chưa có remote, tạo repository private rỗng và thay USER:
git remote add origin https://github.com/USER/drivetrack.git
git push -u origin main
```

Nếu repo đã có origin, bỏ `git init`/`git remote add`; kiểm tra `git status`, `git remote -v` rồi commit/push. `npm install` tạo lockfile cần thiết cho `npm ci`. Không commit `.env.local`, `.vercel/`, bản SQL 008 đã điền secret hoặc dữ liệu cá nhân.

```powershell
npx vercel@latest login
npx vercel@latest link
Get-Content .vercel/project.json
```

Vercel Project Settings > Environment Variables: đặt VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY cho Production. Preset Vite, Node 22, build npm run build, output dist. GitHub > Settings > Secrets and variables > Actions: tạo VERCEL_TOKEN, VERCEL_ORG_ID (orgId), VERCEL_PROJECT_ID (projectId). Variables: ENABLE_DEPLOY=true. GitHub Actions test/build trước, deploy Vercel CLI sau khi pass trên main. vercel.json tắt Git auto deploy để tránh trùng. Không dùng gói Vercel chỉ dành phi thương mại nếu đây là hoạt động kinh doanh; kiểm tra điều khoản/gói phù hợp. Supabase migration, Edge Function và cron được triển khai riêng theo mục 1–5, không tự triển khai bằng workflow frontend.

## 7. Trạng thái kiểm thử / nghiệm thu

26 unit test scheduler, OCR parser, report/Excel chạy được trong môi trường tạo mã. Cú pháp source kiểm tra bằng TypeScript transpile (không phải full Vite build). Migration SQL, RLS, Edge Functions, OCR ảnh thật và gửi email thật chưa chạy trên Supabase/Vercel. Chỉ nhập dữ liệu thật khi xác minh phân quyền, lịch qua nửa đêm, chấm công đúng lịch xe, email đến đúng người, backup và cơ chế khôi phục. Hiện chưa có package-lock trong gói vì cần npm registry; `npm install` trên máy local trước khi push. Chưa tích hợp API chính thức của máy DAT hoặc nhận diện khuôn mặt.
