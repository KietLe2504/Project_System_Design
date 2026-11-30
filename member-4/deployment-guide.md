# Hướng dẫn triển khai và chạy thử hệ thống (Deployment Guide)

**Phiên bản:** v0.2 — 2026-11-29  
**Áp dụng cho:** Bản mã nguồn đã đồng bộ tại `member-4/source-code/`

## 1. Yêu cầu môi trường

- **Hệ điều hành đã kiểm chứng:** Linux (Ubuntu 24.04.4 LTS); hỗ trợ chạy cục bộ ở bất kỳ môi trường nào có Node.js `>= 24`.
- **Runtime:** Node.js `>= 24.0.0` (đã thử nghiệm trên `v24.14.1`, đi kèm `node:sqlite` / SQLite `3.51.2`).
- **Tùy chọn:** Docker (chỉ dùng nếu đóng gói container theo `Dockerfile`, chưa triển khai lên GCP).

## 2. Các bước cài đặt và chạy cục bộ

```bash
# Bước 1: Đi vào thư mục mã nguồn đã đồng bộ
cd Project_System_Design/member-4/source-code

# Bước 2: Cài đặt các gói phụ thuộc frontend/test (leaflet, three, gsap, lucide-static, playwright)
npm install

# Bước 3: Khởi tạo / đặt lại cơ sở dữ liệu SQLite và nạp dữ liệu mẫu
npm run reset-db

# Bước 4: Kiểm tra cú pháp tĩnh
npm run check

# Bước 5: Khởi động máy chủ cục bộ
npm run dev
```

Hệ thống lắng nghe tại **`http://127.0.0.1:4173`** (tùy chỉnh cổng bằng biến môi trường `PORT`, địa chỉ qua `HOST`, tệp SQLite qua `ECOPARK_DB_PATH`).

## 3. Tài khoản mẫu kiểm thử

Xem bảng tài khoản theo 3 vai trò (hỗ trợ đăng nhập bằng email hoặc SĐT) trong [Chương 5.2.3](chapter-5-implementation.md#523-danh-sách-tài-khoản-mẫu-theo-vai-trò-dữ-liệu-giả).

## 4. Chạy bộ kiểm thử

```bash
# 1. Bộ unit/integration test có sẵn (24 ca)
cd Project_System_Design/member-4/source-code
node --test --test-reporter=spec

# 2. Bộ kiểm thử nghiệm thu độc lập của Thành viên 4 (46 ca)
cd ../..
node --test --test-reporter=spec member-4/test-harness/acceptance.test.js
```

## 5. Kết quả kiểm chứng trên môi trường sạch

Ngày 29/11/2026, quy trình chạy mới hoàn toàn được thực hiện bằng cách đưa `member-4/source-code/` vào một thư mục tạm sạch, chạy `npm install`, `npm run reset-db`, `npm run check` và khởi động `PORT=4181 node server/index.js`:

- `npm install`: thành công trong 2 giây.
- `npm run reset-db`: tạo CSDL SQLite mới với đủ bảng, partial unique index và dữ liệu mẫu thành công.
- `npm run check`: toàn bộ 8 tệp JS chính qua kiểm tra cú pháp.
- Gọi thử HTTP (`curl`): `GET /api/session` → `HTTP 200` (`{"user":null}`), `GET /api/stations` → `HTTP 200`, `GET /` → `HTTP 200` (645 bytes).
- Bằng chứng nhật ký đầy đủ lưu tại [test-results/evidence/clean-env-run.txt](test-results/evidence/clean-env-run.txt).
- Ghi chú: Bộ kiểm thử giao diện Playwright (`npm run smoke:ui`, `npm run smoke:uc`) và triển khai Docker/GCP **chưa thực hiện** trong phiên kiểm chứng này.
