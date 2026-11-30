# M4-05 — Chương 6.1: Kịch bản thử nghiệm (Test Cases)

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Draft — đối chiếu từ đặc tả UC (Thành viên 2, commit `4d9c14b`), ma trận FR (Thành viên 1), thiết kế CSDL (Thành viên 3) và bản đồng bộ `member-4/source-code/`.  
**Quy ước tính kết quả mong đợi:** Các giá trị tiền tệ và mốc biên trong kịch bản tính phí được **tính tay trước** từ biểu phí đặc tả (`50.000 đ/1h`, `70.000 đ/2h`, `100.000 đ/3h`, phụ thu `30.000 đ/30 phút`, đặt cọc `200.000 đ`, giảm cư dân `40%`), không lấy đầu ra chương trình làm đáp án. Các ca phụ thuộc chính sách còn ở trạng thái mở (`Q-07`, `Q-08`) được ghi chú rõ.

---

## Kịch bản 1: Tài khoản, hồ sơ và xác minh cư dân (UC001–UC004, UC015, UC017)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC001-01** | UC001 / FR-01, FR-03 | Đăng ký tài khoản khách hàng hợp lệ và xác minh email | Chưa tồn tại email/SĐT/CCCD; dữ liệu hợp lệ | 1. Gửi `POST /api/auth/register`. 2. Nhận `demoCode`. 3. Gửi `POST /api/auth/verify-email` với `code`. | HTTP `201` (đăng ký), HTTP `200` (xác minh); vai trò `customer`, `email_verified_at` khác null. | Tạo 1 dòng `users` và 1 dòng `customer_profiles`. |
| **TC001-02** | UC001 / FR-03 | Từ chối thiếu trường, sai định dạng và trùng email/SĐT/CCCD | Tài khoản thứ nhất đã tồn tại | 1. Gửi thiếu trường. 2. Gửi sai định dạng SĐT/CCCD. 3. Gửi trùng `email`, `phone`, `identityNumber`. | Thiếu/sai trả `400`; trùng trả `409`. | Tài khoản cũ giữ nguyên; không tạo bản ghi rác. |
| **TC002-01** | UC002 / FR-01, NFR-01 | Đăng nhập từng vai trò (email hoặc SĐT) và vô hiệu hóa phiên khi đăng xuất | Tài khoản mẫu đang `active` | 1. Đăng nhập 3 vai trò bằng email → gọi API bảo vệ → đăng xuất → gọi lại API bảo vệ. 2. Đăng nhập bằng SĐT `0900000003`. | Đăng nhập `200` đúng `role`; gọi lại sau logout trả `401`; đăng nhập SĐT trả `200`. | Session token bị xóa khỏi phiên sau đăng xuất. |
| **TC002-02** | UC002 / FR-01 | Từ chối sai mật khẩu và tài khoản bị khóa | Tài khoản vừa bị admin khóa (`blocked`) | 1. Đăng nhập sai mật khẩu. 2. Đăng nhập bằng tài khoản bị khóa. | Sai mật khẩu `401`; tài khoản khóa trả `401`/`403`. | Không cấp phiên mới. |
| **TC003-01** | UC003 / FR-02, FR-03 | Khách hàng xem, cập nhật trường được phép và bị chặn sửa trường khóa | Khách hàng đã đăng nhập (`customer@ecopark.test`) | 1. Gọi `GET /api/customer/profile`. 2. Gọi `PATCH /api/customer/profile` sửa `fullName`, `address`. 3. Thử sửa `email`. | Xem và cập nhật trường hợp lệ trả `200`; sửa trường bị khóa (`email`) trả `403`. | `users.full_name` và `customer_profiles.address` cập nhật; `email` giữ nguyên. |
| **TC004-01** | UC004 / FR-24 | Khai báo thẻ cư dân đều ở trạng thái `pending` chờ quản trị viên xét | Khách hàng mới đã xác minh email | 1. Nộp thẻ `ECO-PENDING-001`. 2. Nộp thẻ `ECO-RES-999` kèm `Aqua Bay, Ecopark`. | Cả hai lần trả `200` với `resident_verification_status = 'pending'`, `discount_eligible = 0`. | Có bản ghi `resident_cards` ở `pending`. |
| **TC004-02** | UC004 / FR-24 | Từ chối khai báo hồ sơ cư dân khi thiếu số thẻ | Khách hàng đã đăng nhập | 1. Gửi `POST /api/customer/resident-card` với `cardNumber = ""`. | HTTP `400` báo thiếu số thẻ cư dân. | Không thay đổi `resident_cards`. |

## Kịch bản 2: Tra cứu bãi, xe khả dụng và gửi/hủy yêu cầu thuê (UC005–UC008)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC005-01** | UC005 / FR-04 | Danh sách bãi hiển thị đúng số xe sẵn sàng | Seed: Bãi 1 (2), Bãi 2 (1, vì `ECO-004` giữ), Bãi 3 (2, vì `ECO-005` hỏng) | 1. Gọi `GET /api/stations`. | HTTP `200`; `available_bikes` là `2`, `1`, `2`. | Chỉ đọc. |
| **TC005-02** | UC005 / FR-05 | Tìm bãi gần theo tọa độ GPS | Truyền tọa độ Bãi 3 (`Swan Lake Plaza`) | 1. Gọi `GET /api/stations?lat=20.946341&lng=105.934224`. | HTTP `200`; bãi đầu tiên là Bãi 3 (`distance_km = 0`), tăng dần theo khoảng cách. | Chỉ đọc. |
| **TC006-01** | UC006 / FR-06 | Tra cứu xe khả dụng loại trừ xe hỏng và xe đang bị giữ | Bãi 2 có `ECO-004` giữ; Bãi 3 có `ECO-005` hỏng | 1. Gọi `GET /api/stations/2/bikes` và `GET /api/stations/3/bikes`. | Bãi 2 chỉ trả `ECO-003`; Bãi 3 trả `ECO-006`, `ECO-007`. | Chỉ đọc. |
| **TC007-01** | UC006, UC007 / FR-06, FR-07 | Hai khách đặt cùng xe tuần tự | Hai khách hàng cùng xem `bikeId = 1` | 1. Khách 1 gửi yêu cầu. 2. Khách 2 gửi cho cùng xe. | Khách 1 `201`; khách 2 `409`. | Chỉ 1 `pending_pickup` của khách 1. |
| **TC007-02** | UC007 / FR-07 | Gửi yêu cầu hợp lệ tạo `pending_pickup` và chưa tạo lượt thuê | Khách chưa có yêu cầu/lượt mở, `bikeId = 1` rảnh | 1. Gửi yêu cầu 120'. 2. Kiểm tra `/api/customer/history` và `/api/stations/1/bikes`. | `201`, `request_status = 'pending_pickup'`; `activeRentals` rỗng; `ECO-001` có `held_for_pickup = 1`. | 1 `rental_requests` (`pending_pickup`), 0 `rentals`. |
| **TC007-03** | UC007 / FR-07, NFR-03 | Tranh chấp đồng thời 1 xe và giới hạn 1 yêu cầu/khách | Hai khách gửi song song (`Promise.all`) cho `bikeId = 2` | 1. Gửi song song 2 yêu cầu. 2. Khách thắng gửi tiếp yêu cầu thứ 2 cho xe khác. | Đúng 1 `201` và 1 `409`; yêu cầu thứ 2 của khách thắng trả `409`. | Tối đa 1 `pending_pickup` cho xe và khách. |
| **TC007-05** | UC007 / Q-04 | Kiểm tra thời hạn giữ xe 10 phút theo đặc tả Q-04 | Khách hàng gửi yêu cầu thuê mới | 1. Gửi `POST /api/rental-requests`. 2. Tính `expires_at - created_at`. | Đúng `10` phút theo `Q-04`. | `expires_at = created_at + 10 phút`. |
| **TC008-01** | UC008 / FR-08 | Chủ yêu cầu hủy hợp lệ, giải phóng xe; hủy lặp lại bị chặn | Yêu cầu `pending_pickup` của khách | 1. Gọi hủy lần 1. 2. Kiểm tra xe Bãi 1. 3. Gọi hủy lần 2. | Lần 1 `200`, xe rảnh lại; lần 2 `409`. | `request_status = 'cancelled'`. |
| **TC008-02** | UC008 / FR-08 | Chặn khách khác hủy và chặn hủy sau bàn giao | Khách 1 có yêu cầu (sau đó bàn giao xong) | 1. Khách 2 hủy. 2. Bàn giao xong rồi khách 1 hủy. | Khách 2 `403`; hủy sau bàn giao `409`. | Lượt thuê giữ nguyên `in_progress`. |

## Kịch bản 3: Bàn giao xe (UC010)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC010-01** | UC008, UC010 / NFR-03 | Xung đột đồng thời giữa hủy và bàn giao | Yêu cầu `pending_pickup`, GPS tại Bãi 1 | 1. Gửi song song `cancel` (khách) và `handover` (nhân viên). | Chỉ 1 thao tác thành công; không tạo lượt nếu đã hủy. | Nhất quán `cancelled` hoặc `converted`. |
| **TC010-02** | UC010 / FR-09, FR-10 | Nhân viên đúng bãi bàn giao hợp lệ (cọc 200.000đ + CCCD khớp) | Yêu cầu tại Bãi 1, GPS tại Bãi 1 | 1. Gửi `POST /api/staff/handover` với `depositAmount = 200000`, CCCD khớp. | `201`, `rental_status = 'in_progress'`; `rental_deposits` (`200000`, `held`); xe `rented`; yêu cầu `converted`. | 1 `rentals`, 1 `rental_deposits`, xe `rented`. |
| **TC010-03a** | UC010 / FR-09, NFR-01 | Từ chối bàn giao khi sai bãi, sai CCCD hoặc sai tiền cọc | Yêu cầu tại Bãi 1; nhân viên Bãi 2 | 1. Nhân viên Bãi 2 giao. 2. Sai CCCD. 3. Cọc `100000`. | Lần lượt `403`, `403`, `400`. | Yêu cầu giữ nguyên `pending_pickup`. |
| **TC010-03b** | UC010 / FR-09 | Nhân viên từ chối bàn giao kèm lý do và giải phóng xe | Yêu cầu `pending_pickup` tại Bãi 1 | 1. Gọi `POST /api/staff/rental-requests/:id/reject` kèm `reason`. | `200`, `request_status = 'rejected'`, lưu `rejection_reason`, xe trở về `is_available = true`. | Yêu cầu `rejected`, xe rảnh. |
| **TC010-04** | UC010 / FR-10, NFR-03 | Hai nhân viên bàn giao đồng thời cùng một yêu cầu | Yêu cầu `pending_pickup` tại Bãi 1 | 1. Nhân viên Bãi 1 và Admin gọi song song `handover`. | Một `201`, một `404`. | Chỉ 1 `rentals` và 1 `rental_deposits`. |
| **TC010-05** | UC010 / FR-09, FR-10 | Đổi xe thay thế tại bãi trước khi bàn giao | Yêu cầu giữ `bikeId = 1`; `bikeId = 2` rảnh tại Bãi 1 | 1. Gọi `exchange-bike` sang `bikeId = 2`. | `200`, yêu cầu trỏ sang `bikeId = 2`; `bikeId = 1` rảnh lại. | `rental_requests.bike_id = 2`, có log. |

## Kịch bản 4: Trả xe, tính phí và lập phiếu (UC011, UC012, UC009)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC011-01** | UC011 / FR-11, FR-15 | Trả xe cùng bãi đúng hạn sau xác nhận vị trí khách | Lượt 60' tại Bãi 1, trả sau 45' | 1. Khách `confirm-return` tại Bãi 1. 2. Nhân viên gọi `return`. | `201`, tổng `50.000 đ`; xe `available` tại Bãi 1; cọc `returned`. | `rentals` `completed`, 1 phiếu, cọc `returned`. |
| **TC011-02a** | UC011 / FR-11, Q-09 | Trả xe khác bãi (Bãi 1 → Bãi 3) cập nhật vị trí xe | Lượt từ Bãi 1; nhân viên Bãi 3 nhận | 1. Khách xác nhận tại Bãi 3. 2. Nhân viên Bãi 3 hoàn tất trả. | `201`; `bikes.station_id = 3`, `bike_status = 'available'`. | Xe chuyển sang Bãi 3. |
| **TC011-02b** | UC011 / Q-09 | Từ chối trả xe khi bãi nhận trả đã đầy sức chứa | Bãi 3 có 3 xe; chỉnh `capacity = 3` | 1. Khách xác nhận tại Bãi 3. 2. Gọi `return` vào Bãi 3. | HTTP `409` báo bãi trả đã đầy sức chứa. | Lượt giữ nguyên `in_progress`. |
| **TC011-03** | UC011 / FR-11, BR-08, BR-17 | Trả xe hư hỏng chuyển `broken`, giữ cọc `review` và tính phí hư hỏng `otherCharge` | Lượt 60' tại Bãi 1; nhập `bicycleCondition = 'broken'`, `otherCharge = 25000` | 1. Khách xác nhận trả. 2. Nhân viên trả xe `broken` kèm `otherCharge = 25000`. | `201`, `other_charge = 25.000 đ`, tổng `50.000 + 25.000 = 75.000 đ`; xe `broken`; `deposit_status = 'review'`, `returned_at = null`. | Xe `broken`, cọc chờ rà soát `review`. |
| **TC011-04** | UC011 / FR-11, FR-15, NFR-03 | Chặn trả xe khi chưa xác nhận, đã hoàn tất hoặc trả đồng thời | Lượt `in_progress` | 1. Trả trước `confirm-return`. 2. Xác nhận rồi gọi 2 lần song song. 3. Gọi lại lần 3. | Chưa xác nhận `409`; song song `201` & `404`; gọi lại `404`. | Tối đa 1 phiếu cho lượt thuê. |
| **TC012-01** | UC012 / FR-12, NFR-09 | Tính phí cơ bản 3 gói, cấp mã `ticket_no` và đọc cấu hình từ `pricing_policies` | 3 lượt 1h/2h/3h; sau đó đổi `pricing_policies` gói 60' thành `55.000 đ` | 1. Hoàn tất 3 lượt chuẩn. 2. Đổi giá gói 60' trong SQLite và hoàn tất thêm 1 lượt 60'. | **Tính tay:** `50.000`, `70.000`, `100.000 đ`, `ticket_no` dạng `TCK-YYYYMMDD-NNNN`; lượt sau cập nhật DB tính đúng `55.000 đ`. | Phiếu lưu đúng `ticket_no` và đơn giá từ `pricing_policies`. |
| **TC012-02** | UC012 / FR-13 | Kiểm tra biên phụ thu trả muộn (30k/30 phút) | 4 lượt gói 60' khách vãng lai ở mốc 60', 61', 90', 91' | 1. Hoàn tất trả tại 4 mốc. | **Tính tay (tạm chờ chốt `Q-07`):** 60'=`50.000`; 61'=`80.000`; 90'=`80.000`; 91'=`110.000`. | Phiếu lưu đúng `late_fee`. |
| **TC012-03** | UC012 / FR-14 | Ưu đãi cư dân 40% khi được admin xác minh và không giảm khi `pending` | (1) Cư dân được admin duyệt 1h; (2) 2h trễ 31'; (3) Cư dân chưa duyệt (`pending`) 1h | 1. Admin duyệt thẻ cho khách 1 & 2 qua `/api/admin/resident-cards/:id/verify`. 2. Hoàn tất cả 3 lượt. | **Tính tay (tạm chờ chốt `Q-08`):** (1) `50k - 20k = 30.000 đ`; (2) `70k - 28k + 60k = 102.000 đ`; (3) `pending` = `50.000 đ`. | `resident_discount_amount` khớp tính tay. |
| **TC012-04** | UC012 / FR-12 | Từ chối tính phí khi mốc trả trước mốc giao | Lượt đã xác nhận trả | 1. Gửi `returnedAt = started_at - 5 phút`. | HTTP `400`. | Không tạo phiếu. |
| **TC009-01, TC009-02** | UC009 / FR-15, FR-16, NFR-02 | Khách chỉ xem được lịch sử và phiếu của mình | Khách A hoàn tất 1 lượt `50.000 đ`; khách B mới | 1. A và B gọi `GET /api/customer/history`. | A thấy 1 lượt + phiếu `50.000 đ`; B thấy danh sách rỗng. | Chỉ đọc. |

## Kịch bản 5: Quản trị đội xe, bãi xe, cư dân và tài khoản (UC013–UC017)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC013-01, TC013-02** | UC013 / FR-17, NFR-01 | Tra cứu xe theo phạm vi; từ chối khách hàng | Dữ liệu seed 7 xe ở 3 bãi | 1. Khách gọi `/api/admin/bikes`. 2. Nhân viên Bãi 1 gọi. 3. Admin gọi. | Khách `403`; Nhân viên thấy xe Bãi 1; Admin thấy 7 xe. | Chỉ đọc. |
| **TC014-01** | UC014 / FR-18, Q-20 | Cập nhật trạng thái hợp lệ (`broken`, `retired`) và lưu nhật ký | Xe `bikeId = 1` đang `available` | 1. Đổi sang `broken`. 2. Đổi sang `retired`. 3. Xem `bike-status-logs`. | `200`, cập nhật đúng `broken` rồi `retired`; nhật ký ghi đầy đủ. | `bike_status = 'retired'`, thêm log. |
| **TC014-02a** | UC014 / FR-18, BR-03 | Chặn nhân viên sai bãi và chặn đổi trạng thái xe đang thuê | Xe đang `rented` trong lượt `in_progress` | 1. Nhân viên Bãi 2 sửa xe Bãi 1. 2. Admin đổi xe đang thuê về `available`. | Sai bãi `403`; đổi xe đang thuê `409`. | Xe và lượt thuê giữ nguyên. |
| **TC014-02b** | UC014 / BR-02, FR-18 | Từ chối chuyển thủ công `available → rented` | Xe `bikeId = 1` đang `available` | 1. Admin gửi `PATCH /api/admin/bikes/1/status` sang `rented`. | HTTP `409` từ chối chuyển tay sang `rented`. | Xe giữ nguyên `available`. |
| **TC015-01** | UC015 / FR-24 | Quản trị viên duyệt/từ chối hồ sơ cư dân chờ và chặn duyệt lại | 2 khách nộp thẻ cư dân ở `pending`; Admin đăng nhập | 1. Admin xem danh sách `pending`. 2. Duyệt thẻ 1 (`verified`). 3. Thử duyệt lại thẻ 1. 4. Từ chối thẻ 2 thiếu lý do rồi có lý do. | Duyệt `200` (`discount_eligible = 1`); duyệt lại `409`; từ chối thiếu lý do `400`; từ chối có lý do `200` (`discount_eligible = 0`). | `resident_cards` và `customer_profiles` cập nhật đồng bộ. |
| **TC016-01** | UC016 / FR-19 | Quản trị viên thêm bãi mới và sửa thông tin bãi | Admin đã đăng nhập | 1. `POST /api/admin/stations`. 2. `PATCH` đổi tên & sức chứa. | `201` rồi `200`. | Có bãi mới trong `stations`. |
| **TC016-02a** | UC016 / FR-19, NFR-01 | Chặn nhân viên sửa bãi và chặn giảm sức chứa nhỏ hơn số xe hiện có | Nhân viên Bãi 1; Bãi 1 có 2 xe | 1. Nhân viên gọi `PATCH`. 2. Admin đặt `capacity = 1`. | Nhân viên `403`; sức chứa < 2 trả `409`. | Dữ liệu bãi giữ nguyên. |
| **TC016-02b** | UC016 / BR-16 | Chặn ngừng hoạt động bãi khi bãi vẫn còn xe sẵn sàng/đang giữ | Bãi 1 có 2 xe `available` | 1. Admin chuyển Bãi 1 sang `paused`. | HTTP `409` chặn tạm dừng bãi. | Bãi 1 giữ trạng thái `active`. |
| **TC017-01** | UC017 / FR-20 | Quản trị viên tạo tài khoản nhân viên, gán bãi và đổi bãi | Admin đã đăng nhập | 1. `POST /api/admin/staff` gán Bãi 1. 2. Nhân viên mới đăng nhập. 3. Admin `PATCH /api/admin/staff/:id` đổi sang Bãi 3. | `201` tạo tài khoản `staff`; đăng nhập `200`; đổi bãi `200` sang `station_id = 3`. | Có bản ghi `users` + `staff` gắn đúng bãi. |
| **TC017-02** | UC017 / FR-20, NFR-01 | Khóa/mở tài khoản, chặn tự khóa và chặn thiếu quyền | Nhân viên Bãi 1, Admin | 1. Nhân viên khóa user 4. 2. Admin tự khóa mình. 3. Admin khóa user 4. | Nhân viên `403`; tự khóa `409`; khóa user 4 trả `200`. | `users.status = 'blocked'`. |

## Kịch bản 6: Thống kê và báo cáo (UC018–UC020)

| Mã TC | UC / FR | Mục tiêu | Tiền điều kiện & dữ liệu vào | Các bước thực hiện | Kết quả mong đợi | Trạng thái dữ liệu sau khi chạy |
|---|---|---|---|---|---|---|
| **TC018-01** | UC018 / FR-21, BR-15 | Thống kê theo ngày/tuần/tháng, lọc bãi/xe/khoảng ngày và tính tỷ lệ trả muộn | Seed có 1 lượt trễ `72.000 đ`; thêm 1 lượt đúng hạn `50.000 đ` cho `bikeId = 2` | 1. Khách gọi `/api/admin/reports`. 2. Admin gọi trước & sau khi thêm lượt mới theo `month`, `week&bikeId=2` và `day&from=...&to=...`. | Khách `403`; tổng sau = `2 lượt / 122.000 đ`, `late_count = 1`, `late_rate = 50%`; lọc `from/to` hôm nay = `1 lượt / 50.000 đ`. | Chỉ đọc. |
| **TC018-02** | UC018 / FR-21 | Báo lỗi khi khoảng thời gian thống kê ngược (`from > to`) | Admin đã đăng nhập | 1. Gọi `GET /api/admin/reports?period=day&from=2026-12-31&to=2026-01-01`. | HTTP `400`. | Không trả số liệu sai. |
| **TC019-01** | UC019 / FR-22 | Xuất báo cáo CSV theo dữ liệu đang lọc | Chức năng UI client (`Pending scope` Q-13) | *(Chưa chạy Playwright; hàm `exportReportCsv` có sẵn trên client)* | Chờ xác nhận `Q-13`. | — |
| **TC020-01** | UC020 / FR-23 | Tra cứu nhật ký thay đổi tổng quát | `Pending scope` Q-14 | *(Ngoài phạm vi; chỉ giữ nhật ký xe `FR-18`)* | Ngoài phạm vi nếu `Q-14` chốt loại. | — |

## Kịch bản 7: Kiểm tra phi chức năng — Bảo mật, quyền riêng tư, hiệu năng, tương thích (NFR)

| Mã TC | NFR liên quan | Mục tiêu | Cách thực hiện | Kết quả mong đợi |
|---|---|---|---|---|
| **NFR-01** | NFR-01 | Kiểm tra mật khẩu trong CSDL được băm PBKDF2 | Đọc `users.password_hash` trong SQLite tạm | Mọi mật khẩu bắt đầu bằng `pbkdf2_sha256$`. |
| **NFR-02-GPS** | NFR-02, NFR-01 | Đảm bảo API GPS demo không lộ email khách hàng khi chưa đăng nhập | Gọi `GET /api/gps-demo/users` không cookie | Kỳ vọng `401`/`403` (mục thuộc Mục 4 chưa sửa). |
| **NFR-06** | NFR-06 | Đo thời gian phản hồi ở tải ~20 bãi, ~500 xe, ~10.000 lượt thuê | *(Chưa thực hiện đo tải)* | Ngưỡng ≤ 2 giây ở phân vị 95. |
| **NFR-08** | NFR-08 | Kiểm tra trình duyệt/responsive 360px → desktop | *(Chưa chạy Playwright `smoke:ui` / `smoke:uc`)* | Không lỗi console, không tràn ngang. |
