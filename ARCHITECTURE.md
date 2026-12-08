# K Reader Web Collector — Dual Engine Architecture

Hệ thống tích hợp hai engine **Hako EPUB Extension** và **WebToEpub** trong một kiến trúc thống nhất, tối ưu cho trình duyệt di động iPhone iOS Safari PWA và máy tính để bàn.

## Kiến trúc hệ thống

```
                                +---------------------------+
                                |      Người dùng dán URL   |
                                +-------------+-------------+
                                              |
                                              v
                              +---------------+---------------+
                              |      Smart Source Router      |
                              |  (Nhận diện 41 nguồn truyện)  |
                              +---------------+---------------+
                                              |
                     +------------------------+------------------------+
                     |                                                 |
                     v                                                 v
         +-----------+-----------+                         +-----------+-----------+
         |      Hako Engine      |                         |    WebToEpub Engine   |
         |  (Docln, Dammy, v.v.) |                         | (TruyenFull, Wattpad) |
         +-----------+-----------+                         +-----------+-----------+
                     |                                                 |
                     +------------------------+------------------------+
                                              |
                                              v
                               +--------------+--------------+
                               |        Unified Adapter      |
                               | (Chuẩn hóa Metadata/Chapter)|
                               +--------------+--------------+
                                              |
                                              v
                               +--------------+--------------+
                               |   Unified Download Manager  |
                               |  (Hàng đợi, 429, Backoff)   |
                               +--------------+--------------+
                                              |
                                              v
                               +--------------+--------------+
                               |    Unified EPUB Generator   |
                               |  (EPUB 3 chuẩn, UTF-8, Ảnh) |
                               +--------------+--------------+
                                              |
                                              v
                               +--------------+--------------+
                               |    Unified Offline Library  |
                               |  (IndexedDB Dexie + Reader) |
                               +-----------------------------+
```

## Các thành phần cốt lõi

1. **Smart Source Router (`src/engines/sourcesRegistry.ts`)**:
   - Tự động nhận diện hostname/domain của liên kết người dùng dán vào.
   - Định tuyến chính xác tới 1 trong 41 nguồn đã đăng ký.
   - Chọn đúng engine tối ưu nhất đã qua kiểm chứng.

2. **Unified Adapter & Proxy Server (`server.ts`)**:
   - Bảo vệ SSRF: ngăn chặn truy cập IP nội bộ (127.0.0.1, 10.x, 192.168.x, 169.254.169.254, metadata).
   - Trích xuất HTML bằng Cheerio với các bộ lọc thẻ quảng cáo, signature, navigation và script.
   - Bảo toàn ảnh minh họa gốc trong nội dung chương.

3. **Unified Download Manager (`src/engines/downloadManager.ts`)**:
   - Quản lý tiến trình tải, lưu trữ trạng thái vào IndexedDB.
   - Khôi phục tiến trình khi người dùng tắt/mở lại tab hoặc ứng dụng PWA trên iOS Safari.
   - Xử lý mã lỗi HTTP 429 với `Retry-After` và cơ chế exponential backoff.
   - Hỗ trợ tạm dừng, tiếp tục, huỷ và kiểm tra tính toàn vẹn của chương.

4. **Unified EPUB Generator (`src/engines/epubGenerator.ts`)**:
   - Đóng gói file EPUB 3 hợp chuẩn bằng JSZip:
     - `mimetype` lưu trữ không nén (`STORE`) đầu tiên theo tiêu chuẩn IDPF.
     - `META-INF/container.xml`.
     - `OEBPS/content.opf` với đầy đủ metadata, dc:creator, dc:title, dc:language="vi", manifest và spine.
     - `OEBPS/nav.xhtml` (EPUB 3 Navigation) và `OEBPS/toc.ncx` (tương thích máy đọc sách cổ điển).
     - Định dạng XHTML chuẩn UTF-8 tiếng Việt, kèm CSS chuyên dụng cho chế độ đọc sách.

5. **Unified Offline Library & Reader (`src/components/OfflineReader.tsx`, `src/components/LibraryView.tsx`)**:
   - Lưu trữ Blob EPUB vào IndexedDB (Dexie).
   - Đọc trực tiếp không cần mạng Internet.
   - Tuỳ chỉnh cỡ chữ, font, khoảng cách dòng, và 4 chế độ màu (Dark, Light, Sepia, OLED).
   - Xuất file sang iOS Files hoặc Safari Share Sheet.
