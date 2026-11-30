# Thành viên 4 — Thực hiện, triển khai, kiểm thử và đánh giá

**Dự án:** Ecopark Bicycle Parking  
**Phiên bản:** v0.2 — cập nhật 2026-11-29  
**Trạng thái:** Draft — mã nguồn cài đặt tại `source-code/` và bộ kiểm thử đã hoàn thiện theo đặc tả Thành viên 1–3; chờ nhóm trưởng rà soát cuối

## Danh mục tài liệu

| Mã nhiệm vụ | Tệp | Nội dung | Trạng thái |
|---|---|---|---|
| M4-01 | [implementation-scope.md](implementation-scope.md) | Phạm vi cài đặt thực tế (UC001–UC020) và cấu hình nghiệp vụ trong `source-code/` | Draft |
| M4-01 / M4-08 | [discrepancy-report.md](discrepancy-report.md) | Đối chiếu mức độ đáp ứng với tài liệu TV1–TV3 và các điểm còn tồn tại ở Mục 4–5 | Draft |
| M4-03, M4-04 | [chapter-5-implementation.md](chapter-5-implementation.md) | Chương 5 — Thực hiện và triển khai (5.1 cấu trúc mã & thiết kế, 5.2 môi trường & chạy thử) | Draft |
| M4-04 | [deployment-guide.md](deployment-guide.md) | Hướng dẫn cài đặt, nạp dữ liệu mẫu, chạy cục bộ và kết quả kiểm chứng môi trường sạch | Draft |
| M4-05 | [test-cases.md](test-cases.md) | Chương 6.1 — Kịch bản và các ca kiểm thử chi tiết (TC001-01 … NFR-02-GPS) | Draft |
| M4-06 | [test-results/results.md](test-results/results.md) | Bảng kết quả thực thi kiểm thử (đối chiếu bằng chứng chạy thật: `45/46` đạt) | Draft |
| M4-06 | [test-results/defects.md](test-results/defects.md) | Danh sách lỗi và hạn chế còn tồn tại | Draft |
| M4-07 | [chapter-6-testing.md](chapter-6-testing.md) | Chương 6 — Thử nghiệm và đánh giá (6.1 tóm tắt kịch bản, 6.2 đánh giá FR/UC/NFR/hạn chế) | Draft |
| M4-08 | [final-traceability.md](final-traceability.md) | Ma trận truy vết cuối `FR → UC → Thiết kế → Test case → Kết quả` và rà soát nhất quán Ch. 1–6 | Draft |
| M4-09 | [chapter-7-conclusion.md](chapter-7-conclusion.md) | Bản thảo Chương 7 — Kết luận (chờ nhóm trưởng duyệt) | Draft |
| — | [chapters-5-7.tex](chapters-5-7.tex) | Bản LaTeX cho Chương 5, 6, 7 (ghép báo cáo môn học) | Draft |
| — | [source-code/](source-code/) | Mã nguồn hệ thống và tài liệu bài toán `docs/đề.txt` theo đặc tả Thành viên 1–3 | Đã hoàn thiện |
| — | [test-harness/acceptance.test.js](test-harness/acceptance.test.js) | Bộ kiểm thử nghiệm thu độc lập viết bằng `node:test` (46 ca) | Đã chạy |

## Nguồn đối chiếu và phiên bản khóa mốc

| Nguồn | Commit / Phiên bản | Vai trò |
|---|---|---|
| Tài liệu Thành viên 1 (`Project_System_Design` nhánh `main`) | `afef0695a250efc0d43832da914754288295b298` (`62dbda64` cho `business-rules.md`) | FR-01…FR-24, NFR-01…NFR-10, BR-01…BR-17, ghi chú Q-01…Q-20 |
| Tài liệu Thành viên 2 (`Project_System_Design` nhánh `origin/docs/member-2-use-cases`) | `4d9c14bb19b76ef307252a23188248446794571f` | Đặc tả UC001–UC020, glossary, ma trận `fr-uc-test-traceability.md` |
| Tài liệu Thành viên 3 (`Project_System_Design` nhánh `main`) | `1ed978b23aab8ee928df692871038fa23c5d4a94` (merge tại `afef069`) | Chương 4, kiến trúc logic/triển khai, ERD, `uc-design-traceability.md` |
| Mã nguồn cài đặt (`member-4/source-code/`) | Phiên bản v0.2 (2026-11-29) | Mã nguồn ứng dụng web Node.js + SQLite và `docs/đề.txt` |
| Hướng dẫn báo cáo (`group-project-guideline.docx`) | Bản gốc trong thư mục dự án | Cấu trúc Chương 5, 6, 7 |

## Nguyên tắc thực hiện

- **Tôn trọng ranh giới tài liệu Thành viên 1–3:** không tự ý sửa đổi tài liệu của Thành viên 1–3; mọi cài đặt và kiểm thử được quản lý trong `member-4/`.
- **Báo cáo trung thực kết quả kiểm thử:** ghi nhận đầy đủ các ca đạt, chưa đạt (`NFR-02-GPS`) và các phần chưa thực hiện (`smoke:ui`, `smoke:uc`, đo tải `NFR-06`).

## Lịch sử thay đổi

| Phiên bản | Ngày | Người cập nhật | Nội dung |
|---|---|---|---|
| v0.1 | 2026-11-28 | Thành viên 4 | Khởi tạo bộ tài liệu M4-01 → M4-09 và bộ kiểm thử nghiệm thu |
| v0.2 | 2026-11-29 | Thành viên 4 | Hoàn thiện mã nguồn `member-4/source-code/` theo đặc tả TV1–TV3, cập nhật `source-code/docs/đề.txt`, chạy lại kiểm thử (`24/24` unit test, `45/46` ca nghiệm thu) và cập nhật toàn bộ tài liệu |
