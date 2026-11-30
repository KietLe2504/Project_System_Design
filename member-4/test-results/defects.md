# Danh sách lỗi và hạn chế tồn tại (M4-06)

**Phiên bản:** v0.2 — 2026-11-29  
**Đối tượng:** `member-4/source-code/`

## 1. Các lỗi Mục 1–3 đã được khắc phục trên `member-4/source-code/`

| Mã lỗi | Ca kiểm thử | Nội dung lỗi ban đầu | Trạng thái v0.2 | Bằng chứng xác nhận |
|---|---|---|---|---|
| **BUG-01** | `TC003-01` | Thiếu API và giao diện cập nhật hồ sơ khách hàng (`UC003`) | **Đã sửa** trên `member-4/source-code/` | `TC003-01` **Đạt** (`acceptance-run.txt:7`) |
| **BUG-02** | `TC007-05` | Thời hạn giữ xe 45 phút thay vì 10 phút (`Q-04`) | **Đã sửa** (`HOLD_DURATION_MINUTES = 10`) | `TC007-05` **Đạt** (`acceptance-run.txt:16`) |
| **BUG-03** | `TC010-03b` | Thiếu API từ chối bàn giao kèm lý do và trạng thái `rejected` | **Đã sửa** trên `member-4/source-code/` | `TC010-03b` **Đạt** (`acceptance-run.txt:22`) |
| **BUG-04** | `TC011-02b` | Trả xe khác bãi không kiểm tra sức chứa (`Q-09`) | **Đã sửa** (chặn `409` khi đủ sức chứa) | `TC011-02b` **Đạt** (`acceptance-run.txt:27`) |
| **BUG-05** | `TC014-02b` | Cho phép chuyển tay trạng thái xe `available → rented` (`BR-02`) | **Đã sửa** (trả `409`) | `TC014-02b` **Đạt** (`acceptance-run.txt:38`) |
| **BUG-06** | `TC015-01` | Thiếu API quản trị viên duyệt/từ chối thẻ cư dân (`UC015`) | **Đã sửa** (bỏ tự duyệt, thêm API admin) | `TC015-01` **Đạt** (`acceptance-run.txt:39`) |
| **BUG-07** | `TC016-02b` | Cho phép tạm dừng bãi còn xe sẵn sàng (`BR-16`) | **Đã sửa** (trả `409`) | `TC016-02b` **Đạt** (`acceptance-run.txt:42`) |
| **BUG-08** | `TC017-01` | Thiếu API tạo tài khoản nhân viên & gán bãi (`UC017`) | **Đã sửa** (`/api/admin/staff`) | `TC017-01` **Đạt** (`acceptance-run.txt:43`) |
| **BUG-09** | `TC018-02` | Thống kê thiếu lọc `from`/`to`, validation `from <= to` và `late_rate` | **Đã sửa** (`getReports`) | `TC018-01`, `TC018-02` **Đạt** (`:45-46`) |

## 2. Các lỗi thuộc Mục 4 còn tồn tại (Ngoài phạm vi sửa Mục 1–3)

| Mã lỗi | Ca / Nguồn | Mức độ | Hiện tượng & bước tái hiện | Nguyên nhân (`source-code/server/app.js`) | Trạng thái | Người xử lý |
|---|---|---|---|---|---|---|
| **BUG-10** | `NFR-02-GPS` (`DV-23`) | **Nghiêm trọng** | `GET /api/gps-demo/users` khi chưa đăng nhập trả `200` kèm tên và email khách; `POST /api/gps-demo/position` cho phép bên ngoài đổi tọa độ GPS dùng lúc bàn giao. | Nhóm route `/api/gps-demo/*` không gọi `requireRole` (`server/app.js:210-230`). | **Mở** *(ngoài phạm vi sửa Mục 1–3)* | Chủ repo |
| **BUG-11** | Đối chiếu mã (`DV-24`) | Cao | `POST /api/staff/return` chấp nhận `returnedAt` gửi từ client thay vì ép dùng đồng hồ server (lưu ý: việc hoàn cọc khi xe hỏng trong `BUG-11` cũ đã được sửa sang `review`). | `server/app.js` (`returnBike`). | **Mở** *(ngoài phạm vi sửa Mục 1–3)* | Chủ repo |
| **BUG-12** | Kiểm chứng chạy sạch (`DV-26`) | Trung bình | `GET /api/stations` khi không truyền `lat`/`lng` vẫn trả `distance_km: 11659.24` (xác nhận lại trong `clean-env-run.txt`). | `Number(searchParams.get('lat'))` với `null` cho `0`, thỏa `Number.isFinite(0)`. | **Mở** *(ngoài phạm vi sửa Mục 1–3)* | Chủ repo |
