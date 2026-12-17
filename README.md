# EATCLEAN Frontend

Frontend của EATCLEAN dùng React, TypeScript, Vite, React Router, Ant Design và TanStack Query. Bạn có thể mở trang chủ ngay cả khi backend chưa chạy.

## Chạy lần đầu trên Windows

**1. Mở repo trong VS Code.** Nếu đã có mã nguồn trên máy, mở thư mục chứa `package.json`. Nếu mới tham gia dự án, sao chép URL HTTPS từ nút **Code** trên GitHub, thay `<URL_REPO>` trong lệnh dưới đây và chạy bằng PowerShell.

```powershell
git clone <URL_REPO> eatclean-fe
cd eatclean-fe
code .
```

**2. Kiểm tra môi trường.** Mở **Terminal → New Terminal** trong VS Code. Dự án khai báo Node.js `26.13.1` trong `.nvmrc` và npm `11.20.0` trong `package.json`.

```powershell
node -v
npm -v
```

Nếu dùng nvm-windows, chạy `nvm install 26.13.1` để cài phiên bản Node của dự án, rồi `nvm use 26.13.1` để chọn phiên bản đó.

**3. Tạo cấu hình local và cài thư viện.** Chạy trong thư mục chứa `package.json`.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm ci
```

`npm ci` cài các phiên bản thư viện đã ghi trong `package-lock.json`. File `.env.local` chứa cấu hình riêng trên máy bạn và đã được thêm vào `.gitignore`.

**4. Khởi động frontend.**

```powershell
npm run dev
```

Mở URL ở dòng **Local** trong terminal, thường là `http://localhost:5173`. Khi thấy tiêu đề **EATCLEAN** và liên kết **Khu vực vận hành**, frontend đã chạy. Giữ terminal mở trong lúc làm việc. Nhấn `Ctrl+C` để dừng.

## Những lần chạy sau

Mở terminal tại thư mục repo và chạy `npm run dev`. Nếu vừa pull thay đổi có cập nhật `package-lock.json`, chạy lại `npm ci` trước khi khởi động.

## Kiểm tra kết nối backend

1. Khởi động backend. Trong `.env.local`, đặt `VITE_API_BASE_URL` thành URL gốc của API, bao gồm `/api`. Giá trị mẫu là `VITE_API_BASE_URL=http://localhost:3000/api`.
2. Nếu đã sửa `.env.local`, dừng Vite bằng `Ctrl+C` rồi chạy lại `npm run dev`.
3. Từ trang chủ, chọn **Khu vực vận hành** để mở `/admin` và bấm **Kiểm tra kết nối API**. Với cấu hình mẫu, frontend gửi `GET http://localhost:3000/api/health`. Khi thành công, trang hiển thị **Đã kết nối API.**

Nếu trình duyệt báo lỗi CORS, cấu hình backend cho phép origin của frontend. Dùng đúng địa chỉ và cổng ở dòng **Local** của Vite. Trang `/admin` hiện là màn hình kiểm tra tích hợp công khai.

## Kiểm tra bản build

```powershell
npm run build
npm run preview
```

`npm run build` kiểm tra TypeScript và tạo bản build trong `dist/`. Lệnh preview phục vụ bản build đó tại URL in trong terminal. GitHub Actions cũng chạy `npm ci` và `npm run build` cho mỗi push hoặc pull request.

## CI/CD lên AWS

Push vào `main` sẽ tự động build, upload `dist/` lên S3 và làm mới cache CloudFront. Pull request và nhánh khác chỉ chạy kiểm tra build. Có thể deploy thủ công từ **Actions → Frontend CI/CD → Run workflow** với nhánh `main`.

Làm theo [hướng dẫn triển khai](.github/DEPLOYMENT.md) để cấu hình AWS và 4 repository variables gồm `AWS_REGION`, `AWS_ROLE_ARN`, `S3_BUCKET` và `CLOUDFRONT_DISTRIBUTION_ID`. Workflow dùng OIDC, đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=/api`. CloudFront phục vụ React từ S3 và chuyển `/api/*` đến EC2 trong cùng distribution.
