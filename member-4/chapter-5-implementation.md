# Chương 5. Thực hiện và triển khai

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Draft — mô tả cấu trúc mã nguồn và môi trường triển khai tại `member-4/source-code/`.

## 5.1. Cấu trúc mã nguồn và thành phần triển khai

### 5.1.1. Cây thư mục mã nguồn chính

Thư mục mã nguồn triển khai `member-4/source-code/` được tổ chức theo cấu trúc sau:

```text
member-4/source-code/
├── package.json                 # Metadata dự án, script chạy/kiểm tra, phụ thuộc frontend & Playwright
├── Dockerfile                   # Cấu hình đóng gói container Node 24 (chưa triển khai thực tế lên cloud)
├── .github/workflows/ci.yml     # Pipeline CI kiểm tra cú pháp, test, browser smoke và build Docker
├── docs/đề.txt                  # Bản đề bài được đồng bộ với đặc tả Thành viên 1–3
├── server/
│   ├── index.js                 # Điểm khởi động HTTP server (mặc định 127.0.0.1:4173)
│   ├── app.js                   # Router HTTP API, phục vụ tệp tĩnh và xử lý nghiệp vụ/giao dịch SQLite
│   ├── db.js                    # Khởi tạo SQLite, băm PBKDF2, migration cột/chỉ mục và dữ liệu mẫu
│   ├── pricing.js               # Đọc chính sách giá từ pricing_policies và tính phí lượt thuê
│   └── reset-db.js              # Tiện ích tái tạo CSDL SQLite cục bộ
├── public/
│   ├── index.html               # Trang vỏ SPA
│   ├── app.js                   # Giao diện web responsive: Khách hàng, Nhân viên/Admin và /gd
│   ├── scene.js                 # Cảnh quan 3D minh họa bãi xe bằng Three.js
│   └── styles.css               # Hệ thống giao diện & responsive layout
├── test/
│   └── app.test.js              # 24 ca kiểm thử đơn vị/tích hợp cho hệ thống
└── scripts/
    ├── ui-smoke.js              # Kiểm tra giao diện bằng Playwright
    ├── uc-flow-smoke.js         # Kiểm tra luồng nghiệp vụ bằng Playwright
    ├── capture-uc001-screenshots.js
    └── render-tech-stack-diagram.js
```

### 5.1.2. Ánh xạ cấu trúc mã với kiến trúc logic (Chương 4.1.1)

Thiết kế mục tiêu ở Chương 4.1.1 mô tả 5 thành phần nghiệp vụ (`AccountService`, `FleetService`, `RentalService`, `PricingService`, `ReportingService`) cùng tầng Repository. Theo phương án chỉnh sửa tối thiểu, `server/app.js` giữ cấu trúc tập trung router + xử lý nghiệp vụ và `server/pricing.js` tách riêng tính phí; ánh xạ trách nhiệm cụ thể như sau:

| Thành phần kiến trúc (Chương 4.1.1) | Tệp thực tế | Các hàm tương ứng |
|---|---|---|
| Giao diện Khách hàng (`CustomerWeb`) | `public/app.js`, `public/index.html`, `public/scene.js`, `public/styles.css` | Đăng ký/đăng nhập, cập nhật hồ sơ (`#profile-form`), khai báo cư dân, tìm bãi/xe, gửi/hủy yêu cầu, xác nhận trả, lịch sử |
| Giao diện Vận hành & Quản trị (`OperationsWeb`) | `public/app.js` và `/gd` | Bàn giao, từ chối bàn giao (`[data-reject-request]`), đổi xe, tiếp nhận trả xe, quản lý đội xe (gồm `retired`), quản lý bãi, thống kê, xuất CSV |
| Tầng định tuyến HTTP API | `server/index.js`, `server/app.js` | `createServer()`, `handleApi()` |
| `AccountService` + `AccountRepository` | `server/app.js`, `server/db.js` | `registerCustomer()`, `login()` (email/SĐT), `updateCustomerProfile()`, `verifyEmail()`, `resetPassword()`, `submitResidentCard()`, `getResidentCards()`, `verifyResidentCard()`, `getStaffAccounts()`, `createStaffAccount()`, `updateStaffAccount()`, `updateUserStatus()`, `blockIdentity()`, `unblockIdentity()` |
| `FleetService` + `FleetRepository` | `server/app.js` | `getStations()`, `getStationBikes()`, `getBikeTypes()`, `getAllBikes()`, `createStation()`, `updateStation()`, `createBike()`, `updateBike()`, `updateBikeStatus()`, `insertBikeLog()` |
| `RentalService` + `RentalRepository` | `server/app.js` | `createRentalRequest()`, `cancelRentalRequest()`, `rejectRentalRequest()`, `exchangeRentalRequestBike()`, `handoverBike()`, `confirmRentalReturn()`, `returnBike()`, `expirePendingRequests()` |
| `PricingService` | `server/pricing.js` | `getPricingPolicy()`, `getBasePrice()`, `calculateTicket()` |
| `ReportingService` + `ReportRepository` | `server/app.js`, `public/app.js` | `getCustomerHistory()`, `getReports()` (lọc `from`/`to`, tính `late_rate`), `getBikeStatusLogs()`, `exportReportCsv()` (client) |
| Tầng lưu trữ SQLite | `server/db.js` | `openDatabase()`, `migrate()`, `seedDatabase()`, `ensureDemoAccounts()` |

### 5.1.3. Đối chiếu lược đồ cơ sở dữ liệu với ERD (Chương 4.3.6)

`server/db.js` quản lý 15 bảng trong SQLite (`PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`):

- **12 bảng tương ứng ERD Thành viên 3:** `users`, `customer_profiles`, `resident_cards`, `staff`, `stations`, `bike_types`, `bikes`, `rental_requests`, `rentals`, `rental_deposits`, `rental_tickets`, `bike_status_logs`.
- **3 bảng bổ sung:** `pricing_policies` (đã nối với `server/pricing.js`), `app_settings` (đồng hồ demo và vị trí `/gd`), `blocked_identities` (danh sách khóa CCCD).
- **Các đồng bộ đã thực hiện với Chương 4.3.6:**
  1. `bikes.bike_status` hỗ trợ đủ 4 trạng thái lưu trữ `'available' | 'rented' | 'broken' | 'retired'` (cộng trạng thái suy diễn `held_for_pickup`).
  2. `rental_requests.request_status` hỗ trợ đủ 5 trạng thái `'pending_pickup' | 'cancelled' | 'expired' | 'converted' | 'rejected'` cùng `rejection_reason`, `rejected_by`, `rejected_at`.
  3. `rental_tickets` bổ sung `ticket_no` (unique index `idx_rental_tickets_ticket_no`) và `other_charge`.
  4. Tạo 4 partial unique index chống tranh chấp đồng thời (`idx_rental_requests_active_bike`, `idx_rental_requests_active_customer`, `idx_rentals_active_bike`, `idx_rentals_active_customer`) và 4 index tra cứu/thống kê theo tài liệu Thành viên 3.
- **Điểm khác biệt còn giữ theo phương án sửa tối thiểu:** `rental_deposits` vẫn gắn theo `rental_id` thay vì `request_id` (do cọc thu lúc bàn giao).

### 5.1.4. Thư viện và thành phần triển khai

| Thành phần | Công nghệ / Thư viện | Phiên bản khai báo (`package.json`) | Vai trò |
|---|---|---|---|
| Runtime & Web Server | Node.js (`node:http`, `node:sqlite`, `node:crypto`) | `>=24.0.0` (thử trên `v24.14.1`, SQLite `3.51.2`) | Máy chủ HTTP đơn tiến trình, CSDL SQLite nhúng, băm mật khẩu `pbkdf2_sha256` |
| Bản đồ tương tác | `leaflet` | `^1.9.4` | Bản đồ bãi xe và tọa độ người dùng |
| Đồ họa 3D | `three` | `^0.184.0` | Mô hình 3D khu vực đỗ xe đạp |
| Hiệu ứng chuyển động | `gsap` | `^3.15.0` | Motion layer giao diện SPA |
| Biểu tượng UI | `lucide-static` | `^1.16.0` | Icon SVG tại `/vendor/icons/` |
| Kiểm thử trình duyệt | `playwright` (`devDependencies`) | `^1.56.1` | Hỗ trợ `smoke:ui` và `smoke:uc` (chưa cài trình duyệt trong môi trường kiểm thử hiện tại) |

### 5.1.5. Sai lệch giữa mã nguồn và thiết kế

Sau đợt đồng bộ v0.2, phần lớn sai lệch ở Mục 1–3 đã được xử lý: `createRentalRequest`, `cancelRentalRequest`, `rejectRentalRequest`, `exchangeRentalRequestBike`, `handoverBike`, `returnBike`, `updateBikeStatus`, `updateStation` đều bọc `BEGIN IMMEDIATE`; `pricing.js` đọc bảng `pricing_policies`; các chức năng thiếu (`UC003`, `UC015`, `UC017`, `BR-16`, `Q-04`, `Q-09`) đã được bổ sung. Các điểm khác biệt còn giữ gồm kiến trúc đơn tệp `server/app.js`, cọc gắn `rental_id` và các mục bảo mật ở Mục 4 (`discrepancy-report.md`).

---

## 5.2. Môi trường triển khai

### 5.2.1. Cấu hình môi trường thực tế đã kiểm chứng

Hệ thống **chỉ chạy cục bộ** để cài đặt và kiểm thử (chưa triển khai lên máy chủ đám mây GCP mặc dù có sẵn `Dockerfile`).

| Hạng mục | Thông số thực tế (`test-results/evidence/env.txt`) |
|---|---|
| Hệ điều hành | Ubuntu 24.04.4 LTS (Noble Numbat) — Linux kernel `7.0.0-44-generic x86_64` |
| Runtime | Node.js `v24.14.1`, npm `11.11.0` |
| Cơ sở dữ liệu | SQLite tích hợp qua `node:sqlite` phiên bản `3.51.2` (`data/ecopark.sqlite`, WAL) |
| Địa chỉ chạy cục bộ | `http://127.0.0.1:4173` (hoặc `PORT` cấu hình qua biến môi trường) |
| Kiểm thử đã chạy | `npm run check`, 24 unit/integration test (`impl-unit-tests.txt`), 46 ca nghiệm thu (`acceptance-run.txt`), kiểm chứng môi trường sạch (`clean-env-run.txt`) |
| Phần chưa chạy trên môi trường này | Playwright browser smoke (`smoke:ui`, `smoke:uc`) và triển khai Docker lên GCP |

### 5.2.2. Hướng dẫn cài đặt và chạy hệ thống từng bước

> Chi tiết xem thêm tại [deployment-guide.md](deployment-guide.md).

1. Cài đặt Node.js `>= 24.0.0` và Git.
2. Cài đặt phụ thuộc:
   ```bash
   cd member-4/source-code
   npm install
   ```
3. Khởi tạo CSDL SQLite và dữ liệu mẫu giả:
   ```bash
   npm run reset-db
   ```
4. Kiểm tra cú pháp tĩnh và khởi động máy chủ:
   ```bash
   npm run check
   npm run dev
   ```
   Truy cập ứng dụng tại **`http://127.0.0.1:4173`**.

### 5.2.3. Danh sách tài khoản mẫu theo vai trò (dữ liệu giả)

Các tài khoản mẫu do `server/db.js` khởi tạo (không chứa thông tin cá nhân thật):

| Vai trò | Email (hoặc SĐT) đăng nhập | Mật khẩu | Phạm vi / Ghi chú |
|---|---|---|---|
| Quản trị viên | `admin@ecopark.test` (`0900000001`) | `admin123` | Toàn hệ thống (`ADM-001`) |
| Quản trị viên dự phòng | `admin2@ecopark.test` (`0900000005`) | `admin2123` | Toàn hệ thống (`ADM-002`) |
| Nhân viên bãi xe | `staff.greenbay@ecopark.test` (`0900000006`) | `greenbay123` | Bãi `Green Bay Marina` (ID 1) |
| Nhân viên bãi xe | `staff@ecopark.test` (`0900000002`) | `staff123` | Bãi `Spring Park Gate` (ID 2) |
| Nhân viên bãi xe | `staff.swanlake@ecopark.test` (`0900000007`) | `swanlake123` | Bãi `Swan Lake Plaza` (ID 3) |
| Khách hàng (vãng lai) | `customer@ecopark.test` (`0900000003`) | `customer123` | Khách vãng lai (`visitor`), không giảm 40% |
| Khách hàng (cư dân xác minh) | `resident@ecopark.test` (`0900000004`) | `resident123` | Thẻ `ECO-RES-2026-001` (`verified`), giảm 40% phí cơ bản |

### 5.2.4. Kết quả tự kiểm tra trên môi trường sạch

Ngày 29/11/2026, quy trình chạy thử từ thư mục sạch của `member-4/source-code/` đã được thực hiện trong thư mục tạm tách biệt (`npm install`, `npm run reset-db`, `npm run check`, `PORT=4181 node server/index.js` và gọi HTTP qua `curl`). Toàn bộ lệnh chạy thành công, `GET /api/session`, `GET /api/stations` và `GET /` đều trả `HTTP 200` (`test-results/evidence/clean-env-run.txt`).
