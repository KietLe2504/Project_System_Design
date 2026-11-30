# Bộ kiểm thử nghiệm thu độc lập (Member 4 Test Harness)

Thư mục này chứa bộ kiểm thử nghiệm thu do Thành viên 4 xây dựng dựa trên đặc tả Use Case (Thành viên 2), yêu cầu FR/NFR (Thành viên 1), thiết kế CSDL (Thành viên 3) và đề bài `Ecopark Bicycle Parking`.

## Nguyên tắc

- Mã kết nối máy chủ thử nghiệm đọc từ biến môi trường `IMPL_DIR` (mặc định trỏ tới `../source-code`).
- Mỗi lần chạy tạo CSDL SQLite tạm trong `os.tmpdir()`.
- Giá trị kỳ vọng của các ca kiểm thử tính phí được tính tay từ biểu phí đặc tả (`50.000/70.000/100.000 đ`, `30.000 đ/30 phút`, cọc `200.000 đ`, giảm cư dân `40%`), không lấy từ đầu ra của chương trình.
- Các ca ngoài phạm vi chỉnh sửa (ví dụ `NFR-02-GPS` ở Mục 4) vẫn giữ nguyên kiểm tra trung thực và được ghi nhận trong `../test-results/results.md` và `../test-results/defects.md`.

## Cách chạy

Yêu cầu Node.js >= 24 (đã tích hợp `node:sqlite` và `node:test`).

```bash
cd Project_System_Design
node --test --test-reporter=spec member-4/test-harness/acceptance.test.js
```

Hoặc chỉ định đường dẫn mã nguồn:

```bash
IMPL_DIR=/duong/dan/toi/source-code node --test --test-reporter=spec member-4/test-harness/acceptance.test.js
```
