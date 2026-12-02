# Handoff 05-ai-design

Cập nhật: 01/12/2026 · Nhóm 5 · Nhánh hiện tại: `feat/m05-task3-ui`

## Hiện trạng

- M05 hỗ trợ thiết kế phối cảnh LED và banner, quản lý bản nháp/bản hoàn thiện, lịch sử phiên bản, ghim nhận xét và so sánh ảnh. Nguồn nghiệp vụ: [docs/modules/05-ai-design.md](../modules/05-ai-design.md); quyền: [docs/PERMISSIONS.md](../PERMISSIONS.md).
- Giữ nguyên các luồng AI/API/DB hiện hành và nguyên tắc không gửi dữ liệu khách hàng cho AI. `AiDesignWorkspace.tsx` vẫn là giao diện nghiệp vụ chính.
- Các thay đổi nền trước đây gồm tác vụ thiết kế có cấu trúc, Model Registry, lineage, dựng LED nhanh và kiểm soát ảnh đầu ra; xem code hiện hành trong `apps/web/src/modules/05-ai-design/`, API và contracts M05.

## Task 3 — Bước 1: Preview độc lập

- Thêm [AiDesignPreview.tsx](../../apps/web/src/modules/05-ai-design/AiDesignPreview.tsx) và route [design/preview/page.tsx](<../../apps/web/src/app/(workspace)/design/preview/page.tsx>), URL `/design/preview`.
- Dùng dữ liệu minh họa có nhãn `[DỮ LIỆU TEST]`; không gọi API, ghi dữ liệu, tạo thiết kế, xuất file hay duyệt bản thật. Các hành động chưa khả dụng bị disable và nêu lý do.
- Có bố cục responsive, ảnh giữ tỷ lệ gốc, Zoom/Vừa khung, so sánh, ghim nhận xét mẫu, panel ba khu vực và lịch sử phiên bản thu gọn mặc định. Cấu hình chỉ nằm trong Cài đặt theo quyền; lỗi kết nối mẫu được đánh dấu rõ.
- Task: [M05-TASK3-STEP1.json](../tasks/m05/M05-TASK3-STEP1.json).
- `npm --workspace @toantrung/web run typecheck` và `npm run check:docs` — PASS ở bước 1.

## Task 3 — Bước 2: Tích hợp Studio chính

- Tái bố trí `AiDesignWorkspace.tsx` thành thanh hành động, vùng ảnh, panel yêu cầu/Trợ lý/thuộc tính Phiên bản và dải Phiên bản thu gọn.
- Giữ handler và API hiện có cho Tạo thiết kế, Xuất file, Duyệt bản này, tải bản hoàn thiện, so sánh Ảnh gốc/Kết quả và ghim nhận xét.
- Ảnh mặc định theo tỷ lệ tự nhiên và `object-contain`; thanh so sánh hỗ trợ chuột, cảm ứng và bàn phím.
- Chuyển thông số dự án, Registry, thống kê Token và chọn công cụ vào Cài đặt; phần cấu hình API Key chỉ hiện cho quyền `SYSTEM_USER_ADMIN`. Trạng thái kết nối/lỗi thật vẫn được thông báo nổi bật.
- Chuẩn hóa nhãn Phiên bản; mã kỹ thuật chỉ hiện sau thao tác xem mã. Task: [M05-TASK3-STEP2.json](../tasks/m05/M05-TASK3-STEP2.json).

## Kiểm tra và giới hạn

- `npm run typecheck` — PASS.
- `npm run check:docs` — PASS.
- `git diff --check` — PASS.
- `npm run check:scope -- --task docs/tasks/m05/M05-TASK3-STEP2.json` — FAIL duy nhất do `package-lock.json` dirty từ trước task; giữ nguyên, không chỉnh file này. Checker không báo file M05 nào khác ngoài phạm vi.
- Chưa xác nhận trực quan sau đăng nhập trong phiên này; không khẳng định giao diện đã chạy trên trình duyệt.
- Việc tiếp theo: đăng nhập bằng tài khoản có `AI_DESIGN`/`SYSTEM_USER_ADMIN` để kiểm tra các quyền và bố cục trên desktop, tablet, màn hình nhỏ.

## Sửa bố cục responsive Studio

- Thêm `min-h-0` cho panel Trợ lý để vùng hội thoại cuộn trong giới hạn; bộ lọc lịch sử giữ nguyên chữ và được phép xuống hàng.
- Rút gọn nhãn ảnh chỉnh sửa thành tên Phiên bản, giữ chú giải đầy đủ khi rê chuột; khóa nút chọn ngữ cảnh không xuống dòng.
- `npm run typecheck`, `npm run check:docs` và `git diff --check` — PASS. `check:scope` — PASS khi task ở trạng thái `ready`; sau đó task được đánh dấu blocked vì chưa thể xác nhận trực quan.
- Mở `/design` trên trình duyệt hiện có nhưng bị chuyển đến `/login?next=%2Fdesign`; kiểm tra trực quan desktop/mobile chưa chạy. Task: [M05-DESIGN-WORKSPACE-LAYOUT-FIX.json](../tasks/m05/M05-DESIGN-WORKSPACE-LAYOUT-FIX.json), đang blocked chờ xác nhận trực quan sau đăng nhập.
