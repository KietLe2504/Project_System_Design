# Chương 6. Thử nghiệm và đánh giá

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** Draft — phản ánh trung thực kết quả chạy thử trên bản mã đồng bộ `member-4/source-code/`.

## 6.1. Các kịch bản thử nghiệm

Toàn bộ ca kiểm thử được xây dựng từ đặc tả luồng chính, luồng thay thế và luồng ngoại lệ của 20 Use Case (Thành viên 2), các ràng buộc phi chức năng (Thành viên 1) và điều kiện đồng thời/CSDL (Thành viên 3). Chi tiết từng ca được mô tả trong [test-cases.md](test-cases.md) và tự động hóa tại [test-harness/acceptance.test.js](test-harness/acceptance.test.js), chia thành 7 kịch bản:

- **Kịch bản 1 — Tài khoản, hồ sơ và khai báo cư dân (`TC001-01` → `TC004-02`):** đăng ký, xác minh email, chống trùng định danh, đăng nhập email và SĐT, vô hiệu hóa phiên khi đăng xuất, khóa tài khoản, xem/cập nhật hồ sơ được phép (`UC003`) và khai báo thẻ cư dân ở trạng thái chờ (`UC004`).
- **Kịch bản 2 — Tra cứu bãi, xe khả dụng và yêu cầu thuê (`TC005-01` → `TC008-02`):** đếm xe sẵn sàng, tìm bãi gần theo GPS, lọc xe hỏng/đang giữ, gửi yêu cầu giữ xe, tranh chấp đồng thời 2 khách trên 1 xe, giới hạn 1 yêu cầu/khách, thời hạn giữ 10 phút (`Q-04`), hủy yêu cầu và chặn hủy trái quyền.
- **Kịch bản 3 — Bàn giao xe (`TC010-01` → `TC010-05`):** xung đột hủy vs bàn giao đồng thời, bàn giao hợp lệ (cọc `200.000 đ` + CCCD khớp), từ chối khi sai bãi/sai CCCD/sai cọc, từ chối bàn giao kèm lý do (`FR-09`), 2 nhân viên bàn giao đồng thời và đổi xe trước bàn giao.
- **Kịch bản 4 — Trả xe, tính phí, lập phiếu và lịch sử (`TC011-01` → `TC012-04`, `TC009-01`–`02`):** trả cùng bãi, trả khác bãi, kiểm tra sức chứa bãi trả (`Q-09`), trả xe hỏng (`broken`, cọc `review`, phí phát sinh `other_charge`), chặn trả chưa xác nhận/trả trùng, kiểm tra gói giá `50k/70k/100k` và cập nhật động qua `pricing_policies`, mã phiếu `ticket_no`, biên phụ thu (`0'`, `+1'`, `+30'`, `+31'`), ưu đãi cư dân `40%` sau khi admin xác minh và cô lập lịch sử.
- **Kịch bản 5 — Quản trị đội xe, bãi xe, cư dân và tài khoản (`TC013-01` → `TC017-02`):** phân quyền tra cứu xe, đổi trạng thái `broken`/`retired` và ghi log, chặn chuyển tay `available → rented` (`BR-02`), admin duyệt/từ chối hồ sơ cư dân (`UC015`), thêm/sửa bãi, chặn tạm dừng bãi còn xe (`BR-16`), tạo/đổi bãi nhân viên (`UC017`) và khóa/mở tài khoản.
- **Kịch bản 6 — Thống kê và báo cáo (`TC018-01` → `TC020-01`):** tổng hợp theo ngày/tuần/tháng/xe, lọc `from`/`to`, tính `late_count`/`late_rate`, chặn khoảng ngày ngược và đối chiếu phạm vi `UC019`/`UC020`.
- **Kịch bản 7 — Kiểm tra phi chức năng (`NFR-01`, `NFR-02-GPS`, `NFR-06`, `NFR-08`):** kiểm tra băm PBKDF2 trong SQLite, kiểm tra lộ dữ liệu API GPS demo và ghi nhận các NFR chưa đo.

---

## 6.2. Đánh giá

### 6.2.1. Tổng hợp kết quả thực thi kiểm thử

- **Bộ kiểm thử nghiệm thu độc lập (Member 4, chạy qua `node --test` trên `member-4/source-code/`):**
  - Tổng số ca chạy tự động: **46 ca**
  - **Đạt:** **45 ca** (`97,8%`), toàn bộ các ca kiểm thử chức năng, quy tắc nghiệp vụ và giao dịch/CSDL thuộc Mục 1–3 đều đạt sau đồng bộ (trong đó `TC012-02` và `TC012-03` kiểm chứng theo cấu hình biểu phí hiện hành, có thể đổi linh hoạt trong `pricing_policies` khi chốt `Q-07`/`Q-08`).
  - **Không đạt:** **1 ca** (`2,2%`) là **`NFR-02-GPS`** (rò rỉ danh sách email khách qua `/api/gps-demo/users` khi chưa đăng nhập — thuộc Mục 4 không sửa).
- **Các ca kiểm thử không chạy tự động trong đợt này:**
  - `TC019-01` (`UC019` — Xuất báo cáo): **Chưa chạy** (chỉ có xuất CSV client, đang `Pending scope Q-13`).
  - `TC020-01` (`UC020` — Nhật ký tổng quát): **Ngoài phạm vi** (`Pending scope Q-14`).
  - `NFR-06` (hiệu năng tải lớn): **Chưa đo**.
  - `NFR-08` (trình duyệt & responsive qua Playwright): **Chưa chạy**.
- **Bộ kiểm thử có sẵn (`member-4/source-code/test/app.test.js`):** **24/24 ca đạt** (`impl-unit-tests.txt`).
- **Kiểm chứng cài đặt từ môi trường sạch:** Thử nghiệm `member-4/source-code/` trong môi trường sạch (`npm install`, `npm run reset-db`, `npm run check`, khởi động server trên `PORT=4181`) đều thành công, các endpoint trả `HTTP 200` (`clean-env-run.txt`).

### 6.2.2. Độ phủ yêu cầu chức năng (FR) và Use Case (UC)

- **Theo danh mục 24 FR (`FR-01` → `FR-24`):**
  - **22/24 FR** nằm trong phạm vi cài đặt (`FR-22`, `FR-23` đang `Pending scope`).
  - Toàn bộ **22/22 FR** trong phạm vi đều đã có ca kiểm thử chạy thật và đều **Đạt** các luồng kiểm chứng trên `member-4/source-code/`.
- **Theo danh mục 20 UC (`UC001` → `UC020`):**
  - Toàn bộ **18/18 UC** chính thức (`UC001` → `UC018`) đều đã được cài đặt và có ca kiểm thử **Đạt** trên `member-4/source-code/` (`UC019` giữ nút CSV ở UI; `UC020` ngoài phạm vi).

### 6.2.3. Đánh giá yêu cầu phi chức năng (NFR) dựa trên bằng chứng

| NFR | Đánh giá thực tế | Bằng chứng |
|---|---|---|
| **NFR-01** (Bảo mật, phân quyền) | **Đạt một phần:** Mật khẩu băm `pbkdf2_sha256` (`NFR-01` đạt), chặn đúng vai trò ở API nghiệp vụ, tài khoản và hồ sơ. **Chưa đạt hoàn toàn** vì `/api/gps-demo/*` không xác thực và nhân viên gọi được `/api/admin/*` (lọc bãi). | `NFR-01`, `TC010-03a`, `TC013-01`, `TC017-02`, `NFR-02-GPS` |
| **NFR-02** (Quyền riêng tư) | **Không đạt hoàn toàn:** Lịch sử thuê cô lập giữa các khách và trường bị khóa được bảo vệ (`TC003-01`, `TC009-02`), nhưng `GET /api/gps-demo/users` vẫn công khai tên và email khách (`BUG-10`). | `TC009-02`, `NFR-02-GPS` |
| **NFR-03** (Toàn vẹn dữ liệu) | **Đạt:** Đã bổ sung 4 partial unique index trong SQLite (`idx_rental_requests_active_bike`, `idx_rental_requests_active_customer`, `idx_rentals_active_bike`, `idx_rentals_active_customer`) và vượt qua toàn bộ ca cạnh tranh đồng thời. | `TC007-03`, `TC010-01`, `TC010-04`, `TC011-04` |
| **NFR-04** (Tính nhất quán) | **Đạt:** Toàn bộ thao tác ghi cạnh tranh (tạo yêu cầu, hủy, từ chối, đổi xe, bàn giao, trả xe, đổi trạng thái xe, cập nhật bãi) đều nằm trọn trong giao dịch `BEGIN IMMEDIATE` ... `COMMIT`/`ROLLBACK`. | `TC010-02`, `TC011-01`, `TC011-03` |
| **NFR-05** (Xử lý lỗi) | **Đạt ở tầng API:** Dữ liệu sai, thiếu trường, xung đột và khóa đều trả HTTP `400`/`403`/`409` kèm thông báo rõ ràng. Chưa kiểm thử lại giao diện trên trình duyệt thật. | `TC001-02`, `TC010-03a`, `TC012-04` |
| **NFR-06** (Hiệu năng) | **Chưa đo được:** Chưa chạy kịch bản đo tải ~20 bãi, ~500 xe, ~10.000 lượt thuê để đo phân vị 95. | — |
| **NFR-07** (Dễ sử dụng) | **Chưa đánh giá thực địa:** API trả đầy đủ trạng thái; chưa thử nghiệm với 3–5 người dùng ngoài nhóm trên UI. | — |
| **NFR-08** (Tương thích) | **Chưa chạy kiểm thử trình duyệt:** Chưa cài Playwright Chromium để chạy `smoke:ui` và `smoke:uc`. | — |
| **NFR-09** (Khả năng bảo trì) | **Đạt một phần:** Biểu phí đã đọc động từ bảng `pricing_policies` (`TC012-01` đạt) và chạy sạch thành công; tuy nhiên tầng backend vẫn giữ chung trong `server/app.js` theo phương án sửa tối thiểu. | `TC012-01`, `clean-env-run.txt` |
| **NFR-10** (Sao lưu/khôi phục) | **Ngoài phạm vi** (Pending scope). | — |

### 6.2.4. Hạn chế còn tồn tại và rủi ro

1. **Hạn chế bảo mật và logic Mục 4 chưa sửa:** `BUG-10` (`/api/gps-demo/*` không xác thực), `BUG-11` (`returnBike` nhận `returnedAt` từ client), `BUG-12` (`getStations` trả `distance_km: 11659.24` khi thiếu `lat`/`lng`).
2. **Hạn chế kiến trúc giữ nguyên theo phạm vi sửa tối thiểu:** `server/app.js` chưa tách thành 5 lớp Service/Repository riêng biệt và `rental_deposits` vẫn gắn `rental_id`.
3. **Hạn chế về kiểm thử:** Chưa chạy kiểm thử giao diện Playwright (`smoke:ui`, `smoke:uc`) và chưa đo tải `NFR-06`.

### 6.2.5. Hướng phát triển (Chưa thực hiện)

Các hạng mục dưới đây **chưa thực hiện** trong phiên bản hiện tại:
1. Khắc phục các lỗi Mục 4 (`BUG-10`, `BUG-11`, `BUG-12`), đặc biệt là bảo vệ `/api/gps-demo/*` bằng xác thực quyền `staff`/`admin`.
2. Tách `server/app.js` thành các mô-đun Service/Repository đúng với sơ đồ lớp Chương 4 khi mở rộng quy mô.
3. Chạy đầy đủ kiểm thử trình duyệt Playwright (`smoke:ui`, `smoke:uc`), đo hiệu năng `NFR-06`, và triển khai thực tế lên Docker/GCP kèm thanh toán trực tuyến hoặc ứng dụng di động.
