# Kết quả thực thi kiểm thử (M4-06)

**Ngày chạy:** 2026-11-29  
**Kho mã kiểm thử:** `member-4/source-code/`  
**Môi trường:** Ubuntu 24.04.4 LTS (`x86_64`), Node.js `v24.14.1`, SQLite `3.51.2`  
**Bằng chứng chạy thật:**
- Bộ nghiệm thu độc lập (46 ca): [evidence/acceptance-run.txt](evidence/acceptance-run.txt) (**`45 pass, 1 fail, 0 skipped`**)
- Bộ kiểm thử có sẵn trong kho mã (24 ca): [evidence/impl-unit-tests.txt](evidence/impl-unit-tests.txt) (**`24 pass, 0 fail`**)
- Kiểm chứng cài đặt môi trường sạch: [evidence/clean-env-run.txt](evidence/clean-env-run.txt)

## 1. Bảng kết quả từng ca kiểm thử nghiệm thu

| Mã TC | UC / FR | Kết quả thực tế | Trạng thái | Bằng chứng (`acceptance-run.txt`) |
|---|---|---|---|---|
| **TC001-01** | UC001 / FR-01, FR-03 | Đăng ký + xác minh email demo (`201` / `200`) | **Đạt** | Pass (`:3`) |
| **TC001-02** | UC001 / FR-03 | Thiếu/sai `400`; trùng email/SĐT/CCCD `409` | **Đạt** | Pass (`:4`) |
| **TC002-01** | UC002 / FR-01, NFR-01 | 3 vai trò đúng quyền, sau logout `401`; đăng nhập SĐT `0900000003` trả `200` | **Đạt** | Pass (`:5`) |
| **TC002-02** | UC002 / FR-01 | Sai mật khẩu `401`; tài khoản khóa bị từ chối | **Đạt** | Pass (`:6`) |
| **TC003-01** | UC003 / FR-02, FR-03 | Xem/cập nhật `fullName` & `address` trả `200`; sửa trường khóa `email` trả `403` | **Đạt** | Pass (`:7`) |
| **TC004-01** | UC004 / FR-24 | Thẻ cư dân mới nộp đều ở trạng thái `pending`, `discount_eligible = 0` | **Đạt** | Pass (`:8`) |
| **TC004-02** | UC004 / FR-24 | Thiếu số thẻ trả `400` | **Đạt** | Pass (`:9`) |
| **TC005-01** | UC005 / FR-04 | Đếm đúng `2`, `1`, `2` xe sẵn sàng tại 3 bãi | **Đạt** | Pass (`:10`) |
| **TC005-02** | UC005 / FR-05 | Sắp xếp đúng theo khoảng cách khi có `lat`/`lng` | **Đạt** | Pass (`:11`) |
| **TC006-01** | UC006 / FR-06 | Chỉ liệt kê xe sẵn sàng, loại trừ xe hỏng và xe đang giữ | **Đạt** | Pass (`:12`) |
| **TC007-01** | UC006, UC007 / FR-06, FR-07 | Khách 1 giữ `201`, khách 2 bị chặn `409` | **Đạt** | Pass (`:13`) |
| **TC007-02** | UC007 / FR-07 | Tạo `pending_pickup`, `activeRentals = 0`, xe bị giữ | **Đạt** | Pass (`:14`) |
| **TC007-03** | UC007 / FR-07, NFR-03 | Tranh chấp song song → `201` & `409`; yêu cầu thứ 2 bị chặn `409` | **Đạt** | Pass (`:15`) |
| **TC007-05** | UC007 / Q-04 | `expires_at - created_at = 10` phút đúng đặc tả `Q-04` | **Đạt** | Pass (`:16`) |
| **TC008-01** | UC008 / FR-08 | Hủy `200`, xe rảnh lại, hủy lần 2 trả `409` | **Đạt** | Pass (`:17`) |
| **TC008-02** | UC008 / FR-08 | Khách khác hủy `403`; hủy sau bàn giao `409` | **Đạt** | Pass (`:18`) |
| **TC010-01** | UC008, UC010 / NFR-03 | Hủy & bàn giao song song chỉ 1 thao tác thành công | **Đạt** | Pass (`:19`) |
| **TC010-02** | UC010 / FR-09, FR-10 | Tạo lượt `in_progress`, cọc `200000` `held`, xe `rented` | **Đạt** | Pass (`:20`) |
| **TC010-03a** | UC010 / FR-09, NFR-01 | Sai bãi `403`, sai CCCD `403`, sai cọc `400` | **Đạt** | Pass (`:21`) |
| **TC010-03b** | UC010 / FR-09 | Từ chối kèm lý do trả `200`, `request_status = 'rejected'`, giải phóng xe | **Đạt** | Pass (`:22`) |
| **TC010-04** | UC010 / FR-10, NFR-03 | 2 bàn giao song song → `201` & `404` | **Đạt** | Pass (`:23`) |
| **TC010-05** | UC010 / FR-09, FR-10 | Đổi xe sang `bikeId = 2` thành công, giải phóng `bikeId = 1` | **Đạt** | Pass (`:24`) |
| **TC011-01** | UC011 / FR-11, FR-15 | Trả cùng bãi tạo 1 phiếu `50.000 đ`, xe `available`, cọc `returned` | **Đạt** | Pass (`:25`) |
| **TC011-02a** | UC011 / FR-11, Q-09 | Trả khác bãi (Bãi 1 → Bãi 3) cập nhật `station_id = 3` | **Đạt** | Pass (`:26`) |
| **TC011-02b** | UC011 / Q-09 | Bãi 3 đầy (`3/3`) từ chối trả xe với HTTP `409` | **Đạt** | Pass (`:27`) |
| **TC011-03** | UC011 / FR-11, BR-08, BR-17 | Trả xe `broken` chuyển xe hỏng, giữ cọc `review` (`returned_at = null`), tính `other_charge = 25000` (tổng `75000`) | **Đạt** | Pass (`:28`) |
| **TC011-04** | UC011 / FR-11, FR-15, NFR-03 | Chưa xác nhận `409`; trả song song `201` & `404`; trả lại `404` | **Đạt** | Pass (`:29`) |
| **TC012-01** | UC012 / FR-12, NFR-09 | Đúng 3 gói `50k/70k/100k`, cấp `ticket_no`, đọc chính sách động từ `pricing_policies` (`55k` sau khi cập nhật DB) | **Đạt** | Pass (`:30`) |
| **TC012-02** | UC012 / FR-13 | Biên trễ: +0'=0, +1'=30k, +30'=30k, +31'=60k | **Đạt** *(Tạm — chờ Q-07)* | Pass (`:31`) |
| **TC012-03** | UC012 / FR-14 | Cư dân được admin xác minh giảm 40% (`30.000`, `102.000`); `pending` không giảm (`50.000`) | **Đạt** *(chờ chốt phạm vi giảm Q-08)* | Pass (`:32`) |
| **TC012-04** | UC012 / FR-12 | Mốc trả trước mốc giao bị chặn `400` | **Đạt** | Pass (`:33`) |
| **TC009-01, TC009-02** | UC009 / FR-15, FR-16, NFR-02 | Khách A xem được phiếu `50.000 đ`; khách B thấy rỗng | **Đạt** | Pass (`:34`) |
| **TC013-01, TC013-02** | UC013 / FR-17, NFR-01 | Khách `403`; nhân viên xem bãi 1; Admin xem 7 xe | **Đạt** | Pass (`:35`) |
| **TC014-01** | UC014 / FR-18, Q-20 | Đổi `available → broken → retired` thành công và lưu `bike_status_logs` | **Đạt** | Pass (`:36`) |
| **TC014-02a** | UC014 / FR-18, BR-03 | Sai bãi `403`; đổi xe đang thuê về `available` trả `409` | **Đạt** | Pass (`:37`) |
| **TC014-02b** | UC014 / BR-02, FR-18 | Chuyển tay `available → rented` bị chặn `409` | **Đạt** | Pass (`:38`) |
| **TC015-01** | UC015 / FR-24 | Admin duyệt `verified` (`200`), chặn duyệt lại (`409`), từ chối thiếu lý do (`400`), từ chối có lý do (`200`) | **Đạt** | Pass (`:39`) |
| **TC016-01** | UC016 / FR-19 | Admin thêm bãi (`201`) và sửa bãi (`200`) | **Đạt** | Pass (`:40`) |
| **TC016-02a** | UC016 / FR-19, NFR-01 | Nhân viên sửa bãi `403`; `capacity < số xe` trả `409` | **Đạt** | Pass (`:41`) |
| **TC016-02b** | UC016 / BR-16 | Chuyển bãi còn xe `available` sang `paused` bị chặn `409` | **Đạt** | Pass (`:42`) |
| **TC017-01** | UC017 / FR-20 | Admin tạo tài khoản nhân viên (`201`), nhân viên đăng nhập (`200`), đổi bãi (`200`), liệt kê (`200`) | **Đạt** | Pass (`:43`) |
| **TC017-02** | UC017 / FR-20, NFR-01 | Nhân viên `403`; tự khóa `409`; khóa user 4 trả `200` | **Đạt** | Pass (`:44`) |
| **TC018-01** | UC018 / FR-21, BR-15 | Khách `403`; tổng `122.000`, `late_count = 1`, `late_rate = 50%`; lọc `from/to` trả đúng `1` lượt `50.000` | **Đạt** | Pass (`:45`) |
| **TC018-02** | UC018 / FR-21 | Khoảng ngày ngược `from > to` bị từ chối `400` | **Đạt** | Pass (`:46`) |
| **NFR-01** | NFR-01 | Mật khẩu trong SQLite dùng `pbkdf2_sha256$`, không lưu văn bản thuần | **Đạt** | Pass (`:47`) |
| **NFR-02-GPS** | NFR-02, NFR-01 | `GET /api/gps-demo/users` chưa đăng nhập trả `200`, lộ email 2 khách | **Không đạt** | Fail (`:48, 60-73`) — Thuộc Mục 4 không sửa (`BUG-10`) |

### Các ca ngoài bộ chạy tự động (`node:test`)

| Mã TC | UC / FR / NFR | Trạng thái | Lý do & ghi chú |
|---|---|---|---|
| **TC019-01** | UC019 / FR-22 | **Chưa chạy** *(Pending scope Q-13)* | Nút xuất CSV client giữ nguyên, chưa chạy Playwright. |
| **TC020-01** | UC020 / FR-23 | **Ngoài phạm vi** *(Pending scope Q-14)* | Chỉ giữ nhật ký xe `FR-18`. |
| **NFR-06** | NFR-06 | **Chưa đo** | Chưa chạy bài đo tải 20 bãi / 500 xe / 10.000 lượt. |
| **NFR-08** | NFR-08 | **Chưa chạy** | Chưa cài trình duyệt Chromium để chạy `smoke:ui` và `smoke:uc`. |
| **NFR-10** | NFR-10 | **Ngoài phạm vi** | Yêu cầu sao lưu/khôi phục ở trạng thái Pending scope. |

## 2. Kết quả bộ kiểm thử có sẵn của mã nguồn (`member-4/source-code/test/app.test.js`)

Chạy `npm run check && node --test --test-reporter=spec` trên `member-4/source-code/` (lưu tại [evidence/impl-unit-tests.txt](evidence/impl-unit-tests.txt)):
- **24/24 test đạt** (0 lỗi, 0 bỏ qua), xác nhận toàn bộ các ca kiểm thử đơn vị/tích hợp của hệ thống hoạt động ổn định.
