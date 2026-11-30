# M4-01 — Phạm vi cài đặt thực tế và câu hỏi mở

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Draft — đã cài đặt và đồng bộ tại `member-4/source-code/` theo đặc tả Thành viên 1–3  
**Mã nguồn:** [source-code/](source-code/)

## 1. Tổng quan giải pháp cài đặt

Hệ thống được xây dựng dưới dạng ứng dụng web responsive full-stack bằng Node.js (`>= 24` với `node:sqlite`) và HTML/CSS/JavaScript thuần tại [source-code/](source-code/), đáp ứng các yêu cầu chức năng, quy tắc nghiệp vụ và thiết kế CSDL/giao dịch nêu trong Chương 2–4, cùng tài liệu bài toán tại [source-code/docs/đề.txt](source-code/docs/đề.txt).

## 2. Bảng phạm vi thực tế theo danh mục UC (UC001–UC020)

| Mã UC | Tên UC | Trạng thái trong `source-code/` | Vị trí cài đặt chính | Ghi chú phạm vi & cập nhật v0.2 |
|---|---|---|---|---|
| UC001 | Đăng ký tài khoản | Đã cài đặt | `server/app.js` (`registerCustomer`) | Kiểm tra trùng email/SĐT/CCCD, chặn CCCD bị khóa; thẻ cư dân mới luôn tạo ở trạng thái `pending` chờ admin duyệt |
| UC002 | Đăng nhập | Đã cài đặt | `server/app.js` (`login`, `clearSessionCookie`) | Hỗ trợ đăng nhập bằng **email hoặc số điện thoại** (`Q-02`), đăng xuất, reset mật khẩu demo |
| UC003 | Cập nhật hồ sơ | **Đã cài đặt** | `server/app.js` (`updateCustomerProfile`), `public/app.js` (`#profile-form`) | Bổ sung `GET/PATCH/PUT /api/customer/profile` xem và sửa `fullName`, `phone`, `address`; chặn sửa trường bị khóa (`403`) |
| UC004 | Khai báo hồ sơ cư dân | Đã cài đặt | `server/app.js` (`submitResidentCard`) | Nộp thẻ + địa chỉ luôn ghi nhận `verification_status = 'pending'`, không còn tự xét duyệt bằng heuristic |
| UC005 | Tra cứu bãi xe | Đã cài đặt | `server/app.js` (`getStations`) | Hiển thị danh sách bãi, số xe sẵn sàng, sắp xếp theo khoảng cách GPS/mô phỏng |
| UC006 | Tra cứu xe khả dụng | Đã cài đặt | `server/app.js` (`getStationBikes`, `getBikeTypes`) | Lọc theo bãi và loại xe; loại trừ xe `broken`, `retired`, `rented` và xe đang giữ |
| UC007 | Gửi yêu cầu thuê | Đã cài đặt | `server/app.js` (`createRentalRequest`), `server/db.js` | Bọc `BEGIN IMMEDIATE` + partial unique index; thời hạn giữ xe đổi về **10 phút** (`Q-04`) |
| UC008 | Hủy yêu cầu thuê | Đã cài đặt | `server/app.js` (`cancelRentalRequest`) | Hủy yêu cầu `pending_pickup` trong giao dịch `BEGIN IMMEDIATE`, giải phóng giữ xe |
| UC009 | Xem lịch sử thuê | Đã cài đặt | `server/app.js` (`getCustomerHistory`) | Trả yêu cầu chờ, lượt đang hoạt động, lượt hoàn tất (kèm `ticket_no`, `other_charge`) và các yêu cầu đã hủy/hết hạn/từ chối |
| UC010 | Bàn giao xe | Đã cài đặt | `server/app.js` (`handoverBike`, `rejectRentalRequest`, `exchangeRentalRequestBike`) | Bọc `BEGIN IMMEDIATE`; bổ sung `POST /api/staff/rental-requests/:id/reject` ghi nhận lý do và chuyển `rejected` (`FR-09`) |
| UC011 | Ghi nhận trả xe | Đã cài đặt | `server/app.js` (`confirmRentalReturn`, `returnBike`) | Bọc `BEGIN IMMEDIATE`; bổ sung kiểm tra sức chứa bãi nhận trả (`Q-09`), giữ cọc trạng thái `review` khi xe hỏng (`BR-08`), nhận `otherCharge` tùy chọn (`Q-15`) |
| UC012 | Tính phí lượt thuê | Đã cài đặt | `server/pricing.js` (`calculateTicket`, `getPricingPolicy`) | Đọc cấu hình động từ bảng `pricing_policies` (`NFR-09`), mặc định `50k/70k/100k`, trễ `30k/30'`, giảm `40%` cư dân, hỗ trợ `other_charge` |
| UC013 | Tra cứu xe | Đã cài đặt | `server/app.js` (`getAllBikes`) | Nhân viên tra cứu theo bãi được phân công; quản trị viên xem toàn bộ xe |
| UC014 | Cập nhật trạng thái xe | Đã cài đặt | `server/app.js` (`updateBikeStatus`, `updateBike`, `getBikeStatusLogs`) | Bổ sung trạng thái `retired` (`Ngừng sử dụng`, `Q-20`), chặn chuyển tay `available → rented` (`BR-02`) và chặn sửa trạng thái xe đang được giữ |
| UC015 | Xác minh hồ sơ cư dân | **Đã cài đặt** | `server/app.js` (`getResidentCards`, `verifyResidentCard`) | Bổ sung `GET /api/admin/resident-cards` và `POST /api/admin/resident-cards/:id/verify` (`verified`/`rejected` kèm lý do, chặn duyệt lại `409`) |
| UC016 | Quản lý bãi xe | Đã cài đặt | `server/app.js` (`createStation`, `updateStation`) | Thêm, sửa bãi; bổ sung chặn chuyển bãi sang `paused`/`maintenance` khi còn xe `available` hoặc yêu cầu `pending_pickup` (`BR-16`) |
| UC017 | Quản lý tài khoản | **Đã cài đặt** | `server/app.js` (`getStaffAccounts`, `createStaffAccount`, `updateStaffAccount`, `updateUserStatus`) | Bổ sung `GET/POST /api/admin/staff` và `PATCH /api/admin/staff/:id` để cấp tài khoản nhân viên và gán/đổi bãi (`FR-20`) |
| UC018 | Xem thống kê | Đã cài đặt | `server/app.js` (`getReports`) | Bổ sung lọc khoảng thời gian `from`/`to` (kiểm tra `from <= to`), bổ sung `late_count` và `late_rate` (`FR-21`, `BR-15`) |
| UC019 | Xuất báo cáo | Giữ lại (UI client) | `public/app.js` (`exportReportCsv`) | Xuất CSV phía trình duyệt theo bộ lọc hiện tại (không xóa phần sẵn có, chờ chốt `Q-13`) |
| UC020 | Tra cứu nhật ký thay đổi | Ngoài phạm vi (chỉ giữ nhật ký xe) | `server/app.js` (`getBikeStatusLogs`) | Chỉ giữ nhật ký trạng thái/vị trí xe (`FR-18`), không cài đặt nhật ký thao tác tổng quát (`Q-14`) |

## 3. Chức năng bổ sung hỗ trợ vận hành và trình diễn

Các luồng bổ sung không xung đột với đặc tả trong `member-4/source-code/`:
1. Xác minh email demo và đặt lại mật khẩu 6 số (`/api/auth/request-email-verification`, `/api/auth/verify-email`, `/api/auth/request-password-reset`, `/api/auth/reset-password`).
2. Kiểm tra vị trí GPS trong bán kính bãi khi bàn giao và xác nhận trả xe từ khách hàng (`/api/customer/rentals/:id/confirm-return`).
3. Đồng hồ mô phỏng (`/api/demo-clock`), điều phối GPS demo (`/gd`, `/api/gps-demo/*`) và danh sách khóa CCCD (`/api/admin/blocked-identities`).

## 4. Điểm cấu hình hiện hành cần nhóm trưởng xác nhận cuối

| Chủ đề | Trạng thái sau khi đồng bộ v0.2 | Giá trị cấu hình trong `member-4/source-code/` |
|---|---|---|
| Phạm vi & mã nguồn | Đã đồng bộ trên `member-4/source-code/` | Web responsive Node.js 24 + SQLite, giữ cả phần mở rộng không xung đột |
| Thời hạn giữ xe (`Q-04`) | Đã đồng bộ theo ghi chú `Q-04` | `10 phút` (`HOLD_DURATION_MINUTES = 10`) |
| Biểu phí & phụ thu (`Q-06`, `Q-07`) | Cấu hình động trong `pricing_policies` | Mặc định `50k/1h`, `70k/2h`, `100k/3h`; trễ `30k/30'`; quản trị có thể điều chỉnh bảng `pricing_policies` |
| Giảm giá cư dân (`Q-08`) | Admin xác minh thủ công (`UC015`) | `40%` trên `base_fee` (khai báo ở `pricing_policies.resident_discount_rate`) |
| Đặt cọc & hư hỏng (`Q-05`, `Q-15`) | Cọc 200.000đ lúc bàn giao; giữ `review` nếu xe hỏng | Hỗ trợ truyền `otherCharge`/`damageFee` khi `bicycleCondition = 'broken'` |
| Môi trường chạy | Chạy cục bộ trên Ubuntu 24.04 + Node 24 | `http://127.0.0.1:4173`; cấu hình Docker/GCP chưa triển khai thực tế |
