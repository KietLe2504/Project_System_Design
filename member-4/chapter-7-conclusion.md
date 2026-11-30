# Bản thảo Chương 7. Kết luận

**Phiên bản:** v0.2 — 2026-11-29  
**Trạng thái:** **Bản thảo — chờ nhóm trưởng duyệt** (mọi nhận định dưới đây được rút ra trực tiếp từ Chương 5 và Chương 6 trên bản đồng bộ `member-4/source-code/`).

## 7.1. Kết quả đạt được

Trong phạm vi bài tập lớn Phân tích và Thiết kế Hệ thống cho bài toán **Ecopark Bicycle Parking**, nhóm đã hoàn thành đầy đủ chuỗi công việc từ khảo sát và đặc tả yêu cầu (24 FR, 10 NFR), đặc tả 20 Use Case cùng các sơ đồ hoạt động/trình tự, thiết kế kiến trúc ba tầng và lược đồ cơ sở dữ liệu quan hệ, đến cài đặt hệ thống trong `member-4/source-code/` và kiểm thử nghiệm thu.

Qua kết quả cài đặt và chạy kiểm thử thực tế trên môi trường cục bộ:
- Quy trình cài đặt trên môi trường sạch (`npm install`, `npm run reset-db`, `npm run check`, khởi động HTTP server tại `http://127.0.0.1:4173`) hoạt động ổn định và đã được kiểm chứng bằng kịch bản chạy sạch.
- Toàn bộ **18/18 Use Case** trong phạm vi chính thức (`UC001` → `UC018`) và **22/22 FR** trong phạm vi đều đã có chức năng hoạt động, bao gồm các phần đã được bổ sung và đồng bộ trong `member-4/source-code/`: xem/cập nhật hồ sơ khách hàng (`UC003`), đăng nhập bằng email hoặc số điện thoại (`Q-02`), giữ xe `10 phút` (`Q-04`), từ chối bàn giao kèm lý do (`FR-09`), kiểm tra sức chứa khi trả khác bãi (`Q-09`), giữ cọc `review` khi xe hỏng và ghi nhận phí phát sinh (`BR-08`, `Q-15`), biểu phí cấu hình động từ `pricing_policies` (`NFR-09`), mã phiếu `ticket_no`, trạng thái xe `Ngừng sử dụng` (`Q-20`), quản trị viên duyệt hồ sơ cư dân (`UC015`), tạo/phân công nhân viên (`UC017`), chặn tạm dừng bãi còn xe (`BR-16`), lọc khoảng ngày và tỷ lệ trả muộn trong thống kê (`FR-21`), cùng các giao dịch `BEGIN IMMEDIATE` và partial unique index.
- Bộ kiểm thử có sẵn đạt **`24/24` ca**; bộ kiểm thử nghiệm thu độc lập đạt **`45/46` ca** (`97,8%`), trong đó tất cả các kịch bản tranh chấp đồng thời và 22/22 FR trong phạm vi đều đạt.

## 7.2. Ý nghĩa đối với bài toán Ecopark Bicycle Parking

Hệ thống chứng minh tính khả thi của mô hình quản lý tập trung bằng ứng dụng web responsive dùng chung cho khách hàng, nhân viên bãi xe và quản trị viên:
- Đồng bộ tức thời trạng thái và vị trí xe qua giao dịch CSDL và chỉ mục duy nhất có điều kiện, loại bỏ tình trạng đặt trùng xe, giao nhầm xe hỏng hay trả xe vào bãi đã quá sức chứa.
- Chuẩn hóa quy trình xác minh cư dân hai bước (khách khai báo → quản trị viên xét duyệt), quy trình tính phí cấu hình động không viết cứng, xuất phiếu có mã định danh duy nhất và thống kê tập trung phục vụ điều hành.

## 7.3. Hạn chế còn tồn tại

Dựa trên đánh giá trung thực ở Chương 6.2 và [test-results/defects.md](test-results/defects.md), hệ thống vẫn còn các hạn chế sau:
1. **Lỗi bảo mật và logic thuộc Mục 4 chưa xử lý (`1/46` ca nghiệm thu không đạt):** API `/api/gps-demo/*` chưa kiểm tra xác thực quyền truy cập dẫn tới lộ tên/email khách hàng qua `GET /api/gps-demo/users` (`NFR-02-GPS` / `BUG-10`), `returnBike` còn tin cậy `returnedAt` gửi từ client (`BUG-11`), và `getStations` vẫn tính khoảng cách từ `(0, 0)` khi không truyền `lat`/`lng` (`BUG-12`).
2. **Đơn giản hóa kiến trúc so với thiết kế lý tưởng Chương 4:** Tầng xử lý nghiệp vụ và truy vấn SQL vẫn đặt tập trung trong `server/app.js` thay vì tách 5 lớp Service/Repository độc lập, và `rental_deposits` gắn theo `rental_id` thay vì `request_id`.
3. **Phạm vi kiểm thử chưa phủ hết giao diện và tải lớn:** Chưa chạy bộ kiểm thử trình duyệt Playwright (`smoke:ui`, `smoke:uc` — `NFR-08`), chưa đo hiệu năng định lượng dưới tải lớn (`NFR-06`) và chưa triển khai lên máy chủ thực tế.

## 7.4. Hướng phát triển (Chưa thực hiện)

Trong giai đoạn tiếp theo *(các nội dung sau hiện đều chưa thực hiện)*, nhóm kiến nghị:
- Khắc phục triệt để 3 lỗi Mục 4 còn lại (`BUG-10`, `BUG-11`, `BUG-12`), trước hết là khóa quyền truy cập `/api/gps-demo/*` và chuẩn hóa đồng hồ trả xe tại server.
- Tái cấu trúc `server/app.js` thành các mô-đun Service/Repository đúng với sơ đồ lớp Chương 4 khi hệ thống mở rộng.
- Chạy đầy đủ kiểm thử trình duyệt Playwright, đo hiệu năng `NFR-06` với dữ liệu lớn, triển khai container Docker lên môi trường đám mây và cân nhắc bổ sung ứng dụng di động riêng hoặc thanh toán trực tuyến trong tương lai.
