# Danh Sách Cần Sửa Bên Backend (`eatclean-be`) Để Khớp Với Frontend Hiện Tại

- **Ngày tổng hợp:** 16/12/2026
- **FE đối chiếu:** `eatclean-FE` (nhánh `feat/eatclean-fe` — bản đã cập nhật giao diện & căn chỉnh theo `API_FRONTEND_GUIDE.md`)
- **BE đối chiếu:** `eatclean-be` (nhánh `refactor/version2.0`, commit `d278678`)

---

## 1. Các mục BẮT BUỘC sửa bên BE (Mức độ Cao — đang chặn luồng E2E)

### 1.1. Cho phép khách tự hủy đơn hàng ở trạng thái `PLACED` (Chờ thanh toán)
- **Endpoint:** `POST /api/orders/:code/cancel`
- **Hiện trạng BE:** Chỉ cho phép hủy khi `order.status === 'CONFIRMED'` (trước 23:59 của X−3). Khi FE gửi yêu cầu hủy đơn `PLACED` (chưa thanh toán), BE trả `409 Conflict`.
- **Hiện trạng FE:** Trang Chi tiết đơn hàng (`/orders/:code`) đang mở nút **Hủy đơn hàng** cho đơn `PLACED`. Với đơn `PLACED`, modal hủy trên FE **không** yêu cầu nhập tài khoản ngân hàng (vì khách chưa chuyển khoản).
- **Yêu cầu sửa bên BE:**
  - Khi `order.status === 'PLACED'` (và đúng chủ đơn):
    - Cho phép hủy thành công (`200/201`).
    - Cập nhật `order.status = 'CANCELLED'`, `payment.status = 'CANCELLED'`, và các `order_deliveries` sang `'CANCELLED'`.
    - **Không** bắt buộc `refund_bank_bin`, `refund_account_no`, `refund_account_name` trong body.
    - **Không** tạo hồ sơ `support_case` hay lệnh hoàn tiền `refund` vì đơn chưa phát sinh thanh toán.

---

### 1.2. Mở quyền đọc mẻ nấu cho vai trò Kho (`WAREHOUSE`) để hết kẹt Xuất kho FEFO
- **Endpoint:** `GET /api/admin/production-packing?delivery_date=YYYY-MM-DD`
- **Vị trí BE:** `src/fulfillment/fulfillment.controller.ts` (`@Roles('ADMIN', 'PACKER', 'KITCHEN')`)
- **Hiện trạng:** Trên FE (`/admin/procurement`), thao tác **Xuất FEFO** mở cho vai trò `WAREHOUSE` (khóa đối với `ADMIN`). Tuy nhiên modal Xuất FEFO cần gọi `GET /api/admin/production-packing` để lấy danh sách mẻ nấu cho kho chọn xuất nguyên liệu. Hiện BE trả **`403 Forbidden`** cho `WAREHOUSE` → danh sách mẻ nấu rỗng → không vai trò nào xuất kho FEFO được.
- **Yêu cầu sửa bên BE:**
  - Thêm `'WAREHOUSE'` vào danh sách quyền đọc của `GET /api/admin/production-packing`:
    ```ts
    @Roles('ADMIN', 'PACKER', 'KITCHEN', 'WAREHOUSE')
    ```
  - *(Các thao tác ghi QC / chia suất / đóng gói vẫn giữ nguyên phân quyền Bếp & Đóng gói.)*

---

### 1.3. Thống nhất phân quyền Duyệt & Chi hoàn tiền cho `ADMIN` (tách người tạo và người duyệt)
- **Endpoint:** `POST /api/admin/refunds/:id/:action` (và/hoặc `PATCH /api/admin/refunds/:id/bank-account`)
- **Vị trí BE:** `src/admin/care.controller.ts` (hiện đang gắn `@Roles('CSKH')`)
- **Hiện trạng:** FE đã tách quyền theo nghiệp vụ:
  - **`CSKH`**: Tiếp nhận/xác minh hỗ trợ và **Cập nhật tài khoản nhận hoàn** cho lệnh `PENDING` / `FAILED`.
  - **`ADMIN`**: Thực hiện **Duyệt hoàn tiền (`approve`)**, **Từ chối (`reject`)**, **Thử gửi chi hoàn lại (`retry`)**, và **Xác nhận đã chuyển khoản (`confirm-transferred`)**.
  - Hiện khi `ADMIN` bấm duyệt trên `/admin/refunds`, BE trả **`403 Forbidden`** → không vai trò nào duyệt hoàn tiền được.
- **Yêu cầu sửa bên BE:**
  - Cho phép `'ADMIN'` gọi các thao tác duyệt/từ chối/chi hoàn (`approve`, `reject`, `retry`, `confirm-transferred`) trên `/api/admin/refunds/:id/...`.
  - Giữ quyền cập nhật tài khoản ngân hàng nhận hoàn cho `'CSKH'` (và có thể cho thêm `'ADMIN'`).

---

### 1.4. Sửa logic tính hạn sử dụng (`expiry_date`) khi Bếp nhập QC mẻ nấu
- **Endpoint:** `POST /api/admin/production-batches/:id/qc`
- **Vị trí BE:** `src/fulfillment/fulfillment.service.ts`
- **Hiện trạng:** Đơn khách đặt giao sớm nhất là `D+3` (ví dụ đặt ngày `16/12` → ngày giao `21/12`). Khi Bếp nhập QC vào ngày `16/12`, BE đang tính `expiry_date = hôm nay (16/12) + 3 ngày = 19/12 < delivery_date (21/12)`.
  - Hệ quả dây chuyền: mẻ bị coi là hết hạn trước ngày giao → Bếp bị chặn **In nhãn / Xong chia suất** → Đóng gói bị khóa **Xác nhận Đã đóng gói** → Giao hàng (`/admin/delivery`) kẹt ở trạng thái **Chờ đóng gói**, không thể bàn giao tài xế.
- **Yêu cầu sửa bên BE (chọn 1 trong 2 hướng):**
  - **Hướng khuyến nghị (phù hợp demo/test trước ngày giao):** Tính `expiry_date` theo mốc ngày nấu kế hoạch (`delivery_date - 1 + shelf_life_days`, tức `delivery_date + 2` với món hạn 3 ngày), để luôn hợp lệ cho ngày giao `delivery_date`.
  - **Hoặc** nếu muốn siết đúng thực tế: chặn nhập QC trước ngày nấu `X−1` và trả thông báo tiếng Việt rõ ràng để Bếp không bị kẹt trạng thái.

---

## 2. Các mục NÊN sửa thêm bên BE (Mức độ Trung bình — nâng độ khớp dữ liệu & UX)

### 2.1. Nhận và lưu trường `note` (lý do từ chối khiếu nại / ghi chú xử lý) khi CSKH giải quyết hồ sơ
- **Endpoint:** `POST /api/admin/support-cases/:id/resolve`
- **Hiện trạng:** DTO của BE chưa khai báo `note` (bật `forbidNonWhitelisted` nên gửi `note` bị `400 Bad Request`). FE tạm thời phải cắt bỏ trường `note` trước khi gọi API, dù trên giao diện CSKH nhập lý do từ chối khiếu nại (tối thiểu 5 ký tự).
- **Yêu cầu sửa bên BE:**
  - Bổ sung trường tùy chọn `note?: string` vào DTO của `POST /api/admin/support-cases/:id/resolve` và lưu vào hồ sơ (`resolution_note` / `note`) để trả về cho cả màn CSKH lẫn màn Hỗ trợ của khách hàng.
  - Khi BE đã hỗ trợ, FE sẽ bỏ đoạn cắt `note` trong `src/features/admin-cskh-refund/api.ts`.

---

### 2.2. Nạp đơn giá tham chiếu (`unit_price`) khi tự động sinh PO nháp lúc Chốt nhu cầu
- **Endpoint:** `POST /api/admin/planning/cutoff`
- **Hiện trạng:** Các đơn mua hàng nháp (`DRAFT PO`) tự động sinh ra khi chốt nhu cầu đang có `unit_price = null`, làm tổng tiền dự kiến hiển thị `0 ₫` trên `/admin/planning` và `/admin/procurement`.
- **Yêu cầu sửa bên BE:**
  - Khi sinh `po_items` tự động từ BOM, lấy đơn giá tham chiếu của nguyên liệu/nhà cung cấp (nếu có) điền vào `unit_price` để tính đúng `estimated_total_vnd`.

---

## 3. Các điểm BE ĐÃ ĐÚNG theo tài liệu (KHÔNG cần sửa BE — FE đã tự điều chỉnh theo)

| Hạng mục | Endpoint | Trạng thái |
|---|---|---|
| Tiền đơn chờ thanh toán (`PLACED`) trả `total_paid_amount: 0` và `payment.amount: <tổng>` | `GET /api/orders/:code`, `GET /api/orders/me` | BE đúng theo `API_FRONTEND_GUIDE.md`. FE đã sửa để đọc `payment.amount` cho đơn `PLACED`. |
| Bắt buộc `password` (8–256 ký tự) khi tạo tài khoản nhân sự | `POST /api/admin/users` | BE đúng. FE đã thêm ô nhập mật khẩu vào modal `+ Thêm tài khoản`. |
| Trả `null` cho các chỉ số KPI `%` khi chưa có dữ liệu | `GET /api/admin/dashboard` | BE đúng. FE đã sửa hiển thị `—` và chip `Chưa có dữ liệu`. |
| Chặn chốt nhu cầu ngày có `0` đơn đã thanh toán (`400 No paid deliveries to plan`) | `POST /api/admin/planning/cutoff` | BE đúng. FE đã khóa nút `Chạy chốt nhu cầu` khi `total_deliveries === 0` và Việt hóa lỗi. |
| Thanh toán SePay VietQR (`payment_instruction`, `payment_simulation_enabled`) | `GET /api/orders/:code/checkout` | BE đúng. FE đã hiển thị thông tin chuyển khoản, bật polling 5 giây và chỉ hiện nút test khi `payment_simulation_enabled === true`. |
