# Báo cáo đối chiếu sai lệch giữa mã nguồn, đề bài và tài liệu thiết kế

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Đã hoàn tất khắc phục các mục **Mục 1, 2, 3** trên `member-4/source-code/` và `member-4/source-code/docs/đề.txt`. **Mục 4 và Mục 5 giữ nguyên để phản ánh trung thực phạm vi còn tồn tại.**

## 1. Chức năng thiếu hoặc chưa hoàn thiện so với FR/UC (Thành viên 1 & 2)

| Mã | Nguồn kỳ vọng | Hiện trạng ban đầu | Trạng thái trên `member-4/source-code/` (v0.2) | Bằng chứng / Ghi chú |
|---|---|---|---|---|
| DV-01 | FR-02, UC003 — Khách hàng xem và cập nhật hồ sơ cá nhân | Chưa có API/UI cập nhật hồ sơ | **Đã khắc phục** | Bổ sung `GET/PATCH/PUT /api/customer/profile`, `updateCustomerProfile()`, form `#profile-form` (`TC003-01` **Đạt**) |
| DV-02 | FR-24, UC015 — Quản trị viên xác minh hoặc từ chối hồ sơ cư dân | Tự xét duyệt bằng hàm heuristic `evaluateResidentCard` | **Đã khắc phục** | Thẻ mới luôn ở `pending`; bổ sung `GET /api/admin/resident-cards` và `POST /api/admin/resident-cards/:id/verify` (`TC004-01`, `TC015-01` **Đạt**) |
| DV-03 | FR-20, UC017 — Quản trị viên tạo tài khoản nhân viên, phân công bãi | Chỉ có khóa/mở tài khoản và khóa CCCD | **Đã khắc phục** | Bổ sung `GET/POST /api/admin/staff` và `PATCH /api/admin/staff/:id` (`TC017-01` **Đạt**) |
| DV-04 | FR-09, UC010 E2 — Nhân viên từ chối bàn giao kèm lý do | Thiếu endpoint & trạng thái `rejected` | **Đã khắc phục** | Bổ sung cột `rejection_reason/rejected_by/rejected_at`, `POST /api/staff/rental-requests/:id/reject` và nút UI (`TC010-03b` **Đạt**) |
| DV-05 | BR-16, UC016 — Không ngừng hoạt động bãi khi còn xe sẵn sàng/đang giữ | `updateStation` không kiểm tra xe/yêu cầu | **Đã khắc phục** | `updateStation` chặn chuyển sang `paused`/`maintenance` khi còn xe `available` hoặc yêu cầu `pending_pickup` (`TC016-02b` **Đạt**) |
| DV-06 | FR-21, BR-15, UC018 — Thống kê lọc khoảng thời gian, hiển thị tỷ lệ trả muộn | Thiếu `from`/`to` và `late_rate` | **Đã khắc phục** | `getReports` hỗ trợ `from`/`to`, kiểm tra `from <= to` và trả `late_count`, `late_rate` (`TC018-01`, `TC018-02` **Đạt**) |
| DV-07 | BR-02, Q-20 — Trạng thái xe `Ngừng sử dụng` | `bike_status` chỉ có 3 giá trị | **Đã khắc phục** | Thêm `'retired'` vào `bikes.bike_status`, `updateBikeStatus` và giao diện (`TC014-01` **Đạt**) |
| DV-08 | BR-02, BR-03, FR-18, UC014 E2 — Chuyển trạng thái xe hợp lệ | Cho phép chuyển tay `available → rented` | **Đã khắc phục** | Chặn chuyển tay sang `rented` và chặn đổi trạng thái xe đang có `pending_pickup` (`TC014-02b` **Đạt**) |

## 2. Mâu thuẫn giữa mã triển khai và ghi chú / đặc tả Thành viên 1–3

> Trên `member-4/source-code/`, các điểm có thể đồng bộ mà không xóa tính năng mở rộng đã được cập nhật vào mã nguồn, đồng thời bản [source-code/docs/đề.txt](source-code/docs/đề.txt) được chỉnh sửa tương ứng để thống nhất tài liệu.

| Mã | Chủ đề / Mã Q | Sai lệch ban đầu | Trạng thái trên `member-4/source-code/` (v0.2) | Chi tiết xử lý |
|---|---|---|---|---|
| DV-09 | Gói giá (`Q-06`) | Viết cứng 3 gói `50k/70k/100k` | **Đã đồng bộ cấu hình & đề bài** | Chuyển sang đọc bảng `pricing_policies` (`server/pricing.js`), cho phép cấu hình gói giá động |
| DV-10 | Phụ thu trễ (`Q-07`) | Viết cứng `30k/30'`, ghi chú `Q-07` nêu miễn phụ thu | **Đã đồng bộ cấu hình & đề bài** | Đọc `late_fee_per_30min` từ `pricing_policies` (có thể đặt `0` nếu nhóm bỏ phụ thu); giữ mặc định `30.000 đ` khớp bản `đề.txt` đã đối chiếu |
| DV-11 | Tiền đặt cọc (`Q-05`, `BR-08`) | Cọc 200k nhưng luôn tự `returned` kể cả khi xe hỏng | **Đã khắc phục phần `BR-08`** | Khi trả xe `broken`, `rental_deposits.deposit_status` chuyển sang `'review'` (`returned_at = NULL`) thay vì `'returned'` (`TC011-03` **Đạt**) |
| DV-12 | Thời hạn giữ xe (`Q-04`) | Giữ `45 phút` (ghi chú `Q-04`: `10 phút`) | **Đã khắc phục** | Đặt `HOLD_DURATION_MINUTES = 10` ở `server/app.js` và seed `server/db.js` (`TC007-05` **Đạt**) |
| DV-13 | Phân loại xe (`Q-16`) | Có bảng `bike_types` (đề bài gốc có nhắc "các loại xe") | **Giữ lại (không xóa)** | Giữ bộ lọc loại xe trong mã và giữ tương ứng trong `source-code/docs/đề.txt` |
| DV-14 | Xuất báo cáo (`Q-13`) | Giao diện xuất CSV phía trình duyệt | **Giữ lại (không xóa)** | Giữ nguyên nút xuất CSV client (`public/app.js:3580`) |
| DV-15 | Sức chứa khi trả khác bãi (`Q-09`) | `returnBike` không kiểm tra sức chứa bãi trả | **Đã khắc phục** | `returnBike` đếm xe đang đỗ tại bãi trả và trả `409` nếu `>= station.capacity` (`TC011-02b` **Đạt**) |
| DV-16 | Phí hư hỏng (`Q-15`) | Chưa có trường ghi nhận khoản phí phát sinh | **Đã khắc phục phần cơ sở** | Thêm `other_charge` vào `rental_tickets`, `calculateTicket` và `returnBike` (`TC011-03` **Đạt**) |
| DV-17 | Định danh đăng nhập (`Q-02`) | Chỉ cho đăng nhập bằng email | **Đã khắc phục** | `login()` hỗ trợ cả **email và số điện thoại** (`TC002-01` **Đạt**) |

## 3. Lệch so với thiết kế hệ thống của Thành viên 3 (`chapter-4-design.md`, `database-design.md`)

| Mã | Thiết kế Thành viên 3 | Hiện trạng ban đầu | Trạng thái trên `member-4/source-code/` (v0.2) | Chi tiết |
|---|---|---|---|---|
| DV-18 | Kiến trúc phân lớp 5 service + repository | Gộp vào `server/app.js` | **Giữ nguyên cấu trúc đơn tệp** *(theo quyết định sửa tối thiểu)* | Không tách `app.js` thành nhiều tệp để giữ thay đổi tối thiểu và tránh xáo trộn |
| DV-19 | `BEGIN IMMEDIATE` bao quanh đọc + ghi cho tạo yêu cầu, bàn giao, trả xe; partial unique index | `createRentalRequest` thiếu `BEGIN IMMEDIATE`, `handover`/`return` đọc ngoài giao dịch, thiếu index | **Đã khắc phục** | Bọc `BEGIN IMMEDIATE` cho toàn bộ thao tác ghi cạnh tranh và tạo 4 partial unique index + 4 index tra cứu trong `server/db.js` |
| DV-20 | `rental_deposits` gắn `request_id` | Gắn `rental_id` | **Giữ nguyên cấu trúc `rental_id`** *(theo phạm vi sửa tối thiểu)* | Cọc tiếp tục thu tại bàn giao (`rental_id`) với trạng thái `held`/`returned`/`review` |
| DV-21 | `rental_tickets` có `ticket_no UQ`, `other_charge` | Thiếu `ticket_no` và `other_charge` | **Đã khắc phục** | Thêm cột `ticket_no` (unique index) và `other_charge` vào `rental_tickets` (`TC012-01`, `TC011-03` **Đạt**) |
| DV-22 | NFR-09: Biểu phí đọc từ cấu hình, không viết cứng | `pricing.js` viết cứng hằng số | **Đã khắc phục** | `getPricingPolicy(db, durationMinutes)` đọc từ bảng `pricing_policies` (`TC012-01` **Đạt**) |

## 4. Lỗ hổng bảo mật, quyền riêng tư và lỗi logic (Ngoài phạm vi sửa Mục 1–3 — Chưa sửa)

> Các mục dưới đây thuộc Mục 4 không nằm trong phạm vi sửa Mục 1–3 nên được giữ nguyên và tiếp tục ghi nhận trung thực:

| Mã | Yêu cầu liên quan | Hiện trạng & bằng chứng (`source-code/server/app.js`) | Mức độ | Trạng thái |
|---|---|---|---|---|
| DV-23 | NFR-01, NFR-02 | Nhóm API `/api/gps-demo/*` không yêu cầu đăng nhập, công khai tên/email khách hàng (`NFR-02-GPS` **Không đạt**) | **Nghiêm trọng** | **Chưa sửa** |
| DV-24 | NFR-01, FR-12 | `returnBike` chấp nhận `body.returnedAt` từ client gửi lên thay vì chỉ dùng đồng hồ server | Cao | **Chưa sửa** |
| DV-25 | NFR-01 | Vai trò `staff` truy cập được `/api/admin/bikes`, `/api/admin/reports`, `/api/admin/bike-status-logs` (có lọc theo bãi) | Thấp | **Chưa sửa** |
| DV-26 | FR-04, FR-05 | `getStations` khi không truyền `lat`/`lng` tính khoảng cách tới `(0, 0)` (~11.659 km) do `Number(null) === 0` | Trung bình | **Chưa sửa** |

## 5. Luồng mở rộng trong mã nguồn (Giữ nguyên không xóa)

| Mã | Hành vi trong mã triển khai | Trạng thái |
|---|---|---|
| DV-27 | Bắt buộc xác minh email trước khi gửi yêu cầu thuê; có quên mật khẩu demo (`demoCode`) | Giữ nguyên |
| DV-28 | Kiểm tra GPS trong bán kính bãi khi bàn giao và khách xác nhận trả xe trước khi xuất vé | Giữ nguyên |
