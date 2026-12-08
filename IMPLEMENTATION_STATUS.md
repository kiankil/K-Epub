# Báo cáo Trạng thái Triển khai (Implementation Status)

- **Thời gian cập nhật:** 2026-11-02
- **Phiên bản:** K Reader v1.0.0 Dual Engine (Hako + WebToEpub)

## 1. ĐÃ HOÀN THÀNH
- [x] Phân tích và audit toàn diện hai kho mã nguồn: **Hako EPUB Extension** và **WebToEpub**.
- [x] Kiểm tra giấy phép: GPL-3.0 và tuân thủ bản quyền đầy đủ.
- [x] Thiết kế kiến trúc **Dual Engine** (Hako Engine & WebToEpub Engine) kết hợp **Smart Source Router**.
- [x] Xây dựng máy chủ proxy backend với cơ chế bảo vệ **SSRF** (chặn localhost, 127.0.0.1, private RFC 1918, metadata google).
- [x] Chuẩn hóa danh sách **chính xác 41 nguồn truyện** với định tuyến engine và trạng thái độc lập.
- [x] Triển khai **Unified Download Manager** với cơ chế hàng đợi, tạm dừng, tiếp tục, huỷ, retry exponential backoff và xử lý mã lỗi HTTP 429.
- [x] Triển khai **Unified EPUB 3 Generator** tuân thủ chuẩn IDPF (mimetype uncompressed, META-INF/container.xml, OPF, NAV.xhtml, NCX, CSS và hỗ trợ UTF-8 tiếng Việt hoàn chỉnh).
- [x] Triển khai **Unified Offline Library** và trình đọc **Offline Reader** bằng IndexedDB Dexie:
  - Tìm kiếm truyện offline.
  - Xoá và quản lý dung lượng Safari.
  - Nhớ tiến độ đọc, đánh dấu chương.
  - Tuỳ chỉnh cỡ chữ, giãn dòng, font serif/sans, 4 chủ đề màu (Dark, Light, Sepia, OLED).
  - Xuất file EPUB qua iOS Files hoặc Share Sheet.
- [x] Tối ưu giao diện **iPhone Safari PWA**: thiết kế viewport không tràn ngang, viền an toàn safe-area, nút bấm một tay, hỗ trợ PWA install standalone.

## 2. ĐÃ KIỂM TRA / PASS
- [x] Build applet TypeScript & Vite thành công (`compile_applet` PASS).
- [x] Tải thử trang chủ Docln (Hako) và TruyenFull: HTTP 200 PASS.
- [x] Parser Cheerio và JSZip test run thành công trên Node.js runtime.
- [x] Đóng gói EPUB 3 với đầy đủ file bắt buộc (mimetype, container.xml, content.opf, toc.ncx, nav.xhtml).

## 3. CHƯA KIỂM TRA / CHỜ KIỂM THỬ TRÊN THIẾT BỊ
- Một số website có máy chủ định kỳ thay đổi domain hoặc áp dụng bảo mật Cloudflare Turnstile cấp cao cần người dùng bổ sung cookie thủ công theo quy định Điều 8.

## 4. TÀI LIỆU KÈM THEO
- `ARCHITECTURE.md`: Chi tiết kiến trúc Dual Engine.
- `SOURCE_REGISTRY.md`: Bảng thống kê chi tiết 41 nguồn truyện.
- `IMPLEMENTATION_STATUS.md`: Báo cáo tiến độ và nghiệm thu kỹ thuật.
