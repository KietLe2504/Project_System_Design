# M4-08 — Ma trận truy vết cuối cùng và rà soát nhất quán

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Draft — tổng hợp sau khi đồng bộ tối thiểu `member-4/source-code/` và `member-4/source-code/docs/đề.txt`.

## 1. Bảng truy vết `FR → UC → Thiết kế (TV3) → Test case → Kết quả`

| FR | Yêu cầu tóm tắt | UC | Thành phần thiết kế (Chương 4) | Mã Test case | Kết quả chạy trên `source-code/` |
|---|---|---|---|---|---|
| **FR-01** | Đăng ký và đăng nhập | UC001, UC002 | `AccountService`, `AccountRepository` (`users`) | `TC001-01`, `TC002-01`, `TC002-02` | **Đạt** |
| **FR-02** | Xem / cập nhật hồ sơ | UC003 | `AccountService`, `AccountRepository` (`customer_profiles`, `users`) | `TC003-01` | **Đạt** |
| **FR-03** | Kiểm tra thông tin định danh | UC001, UC003 | `AccountService`, `AccountRepository` (`users`, `customer_profiles`) | `TC001-01`, `TC001-02`, `TC003-01` | **Đạt** |
| **FR-04** | Xem danh sách bãi xe | UC005 | `FleetService`, `FleetRepository` (`stations`, `bikes`) | `TC005-01` | **Đạt** (lưu ý `BUG-12` khi thiếu GPS) |
| **FR-05** | Tìm bãi gần người dùng | UC005 | `FleetService`, `FleetRepository` (`stations`) | `TC005-02` | **Đạt** |
| **FR-06** | Xem và lọc xe khả dụng | UC006 | `FleetService`, `FleetRepository` (`bikes`, `stations`, `rental_requests`) | `TC006-01`, `TC007-01` | **Đạt** |
| **FR-07** | Gửi yêu cầu thuê | UC007 | `CustomerWeb`, `RentalService.submitRequest`, `RentalRepository`, `RentalRequest` (4.3.2) | `TC007-01`, `TC007-02`, `TC007-03`, `TC007-05` | **Đạt** (giữ xe 10' theo `Q-04`) |
| **FR-08** | Hủy yêu cầu thuê | UC008 | `RentalService`, `RentalRepository` (`rental_requests`) | `TC008-01`, `TC008-02`, `TC010-01` | **Đạt** |
| **FR-09** | Kiểm tra điều kiện bàn giao | UC010 | `OperationsWeb`, `RentalService.handover`, `RentalRequest` (4.3.3) | `TC010-02`, `TC010-03a`, `TC010-03b`, `TC010-05` | **Đạt** (gồm từ chối kèm lý do `rejected`) |
| **FR-10** | Ghi nhận bàn giao xe | UC010 | `RentalService.handover`, `RentalRepository`, `Rental`, `Bike` (4.3.3) | `TC010-01`, `TC010-02`, `TC010-04`, `TC010-05` | **Đạt** |
| **FR-11** | Ghi nhận trả xe | UC011 | `OperationsWeb`, `RentalService.closeRental`, `RentalRepository`, `Station` (4.3.4) | `TC011-01`, `TC011-02a`, `TC011-02b`, `TC011-03`, `TC011-04` | **Đạt** (đủ sức chứa & giữ cọc `review` khi hỏng) |
| **FR-12** | Tính phí thuê | UC012 | `RentalService`, `PricingService.calculate` (4.3.5) | `TC012-01`, `TC012-04` | **Đạt** (đọc từ `pricing_policies`) |
| **FR-13** | Tính phụ thu trả muộn | UC012 | `PricingService.calculate` (4.3.5) | `TC012-02` | **Đạt** *(Tạm — chờ chốt Q-07)* |
| **FR-14** | Áp dụng ưu đãi cư dân | UC012 | `PricingService.calculate` (4.3.5 — `resident_cards`) | `TC012-03` | **Đạt** *(chờ chốt khoản giảm Q-08)* |
| **FR-15** | Tạo phiếu thuê/trả | UC011, UC009 | `RentalService.closeRental`, `Ticket` (`rental_tickets`), `ReportingService` | `TC011-01`, `TC011-04`, `TC012-01`, `TC009-01` | **Đạt** (có `ticket_no` và `other_charge`) |
| **FR-16** | Lịch sử thuê | UC009 | `ReportingService`, `ReportRepository` (`rentals`, `rental_tickets`) | `TC009-01`, `TC009-02` | **Đạt** |
| **FR-17** | Tra cứu xe | UC013 | `FleetService`, `FleetRepository` (`bikes`, `stations`) | `TC013-01`, `TC013-02` | **Đạt** |
| **FR-18** | Cập nhật trạng thái/vị trí xe | UC014 | `FleetService`, `FleetRepository` (`bikes`, `bike_status_logs`) (4.3.6) | `TC014-01`, `TC014-02a`, `TC014-02b` | **Đạt** (gồm `retired`, chặn đổi tay `rented`) |
| **FR-19** | Quản lý bãi xe | UC016 | `FleetService`, `FleetRepository` (`stations`) | `TC016-01`, `TC016-02a`, `TC016-02b` | **Đạt** (chặn tạm dừng bãi còn xe) |
| **FR-20** | Quản lý tài khoản | UC017 | `AccountService`, `AccountRepository` (`users`, `staff`) | `TC017-01`, `TC017-02` | **Đạt** (tạo/đổi bãi nhân viên + khóa/mở) |
| **FR-21** | Thống kê | UC018 | `ReportingService`, `ReportRepository` (`rentals`, `rental_tickets`, `bikes`) | `TC018-01`, `TC018-02` | **Đạt** (lọc `from`/`to` + `late_rate`) |
| **FR-22** | Xuất báo cáo | UC019 | `ReportingService` (Pending scope `Q-13`) | `TC019-01` | **Chưa chạy** (chỉ có CSV ở client UI; `Pending scope`) |
| **FR-23** | Nhật ký thay đổi | UC020 | Nhật ký tổng quát (Pending scope `Q-14`) | `TC020-01` | **Ngoài phạm vi** (chỉ giữ nhật ký xe `FR-18`) |
| **FR-24** | Xác minh hồ sơ cư dân | UC004, UC015 | `AccountService`, `AccountRepository` (`resident_cards`, `customer_profiles`) | `TC004-01`, `TC004-02`, `TC015-01` | **Đạt** (admin duyệt/từ chối thủ công) |

### Tóm tắt độ phủ & thiết kế

- **FR trong phạm vi (`FR-01` → `FR-21`, `FR-24`):** **22/22 FR** đã cài đặt và đạt trong kiểm thử tự động.
- **FR chờ phạm vi:** `FR-22` (`Pending scope Q-13`), `FR-23` (`Ngoài phạm vi Q-14`).
- **Phần thiết kế Chương 4 giữ nguyên đơn giản hóa:** kiến trúc đơn tệp `server/app.js` (`DV-18`) và cọc gắn `rental_id` (`DV-20`).

---

## 2. Rà soát tính nhất quán giữa Chương 1–6 và bản đề bài đã đồng bộ (`member-4/source-code/docs/đề.txt`)

| Hạng mục đối chiếu | Bản `đề.txt` đồng bộ (`member-4/source-code/`) | Chương 1–3 (TV1 & TV2) | Chương 4 (TV3) | Chương 5–6 & Mã `source-code/` | Kết luận nhất quán |
|---|---|---|---|---|---|
| **Giá gói thuê & cấu hình** | `50k/1h`, `70k/2h`, `100k/3h` cấu hình qua `pricing_policies` | `FR-12`/`BR-09` đề xuất gói cố định (`Q-06` mở) | Cấu hình ở `PricingService` | `server/pricing.js` đọc động bảng `pricing_policies` | **Nhất quán** |
| **Phụ thu trả muộn** | `30.000 đ / 30 phút` cấu hình qua `pricing_policies` | `FR-13`/`BR-10` (ghi chú `Q-07` mở) | `PricingService`, chờ chốt `Q-07` | Đọc `late_fee_per_30min` từ `pricing_policies` | **Nhất quán về cơ chế** (chốt giá trị cuối theo `Q-07`) |
| **Đặt cọc & hư hỏng** | `200.000 đ + CCCD`; giữ `review` nếu xe hỏng; hỗ trợ `other_charge` | `BR-08`, `BR-17` | `rental_deposits`, `other_charge` | `depositAmount = 200000`, `deposit_status = 'review'` khi `broken`, hỗ trợ `otherCharge` | **Nhất quán** (chỉ giữ `rental_id` thay `request_id`) |
| **Giữ xe & từ chối** | Giữ `10 phút`; nhân viên từ chối kèm lý do (`rejected`) | `Q-04` (`10 phút`), `UC010 E2` | `RentalRequest`, `expired`/`rejected` | `HOLD_DURATION_MINUTES = 10`, `/reject` | **Nhất quán** |
| **Trả khác bãi** | Trả tại bất kỳ bãi hoạt động nào **còn sức chứa** | `BR-12`, `Q-09` | Kiểm tra sức chứa trong giao dịch | `returnBike` kiểm tra `capacity` trước khi hoàn tất | **Nhất quán** |
| **Tên vai trò (Actor)** | Khách hàng (cư dân là thuộc tính đã xác minh), Nhân viên bãi xe, Quản trị viên | Khách hàng, Nhân viên bãi xe, Quản trị viên | `CustomerWeb`, `OperationsWeb` | `customer` (`visitor`/`resident`), `staff`, `admin` | **Nhất quán** |
| **Trạng thái xe** | `Sẵn sàng`, `Đã đặt`, `Đang thuê`, `Cần sửa chữa`, `Ngừng sử dụng` | 5 trạng thái (`BR-02`, `Q-20`) | 4 trạng thái lưu + suy diễn `Đã đặt` | `'available'`, `'rented'`, `'broken'`, `'retired'` + `held_for_pickup` | **Nhất quán** |
| **Đăng nhập & cập nhật hồ sơ** | Đăng nhập email hoặc SĐT; sửa trường được phép | `FR-01`..`FR-03`, `Q-02` | `AccountService` | `login()` hỗ trợ email/SĐT; `PATCH /api/customer/profile` | **Nhất quán** |
| **Công nghệ** | Website responsive | Web responsive (`Q-12`) | Node.js một tiến trình, SQLite | Node.js `v24.14.1` + SQLite `3.51.2` + HTML/CSS/JS | **Nhất quán** |
