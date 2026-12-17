# Deploy frontend lên S3 và CloudFront

Workflow [ci.yml](workflows/ci.yml) chạy `npm ci`, kiểm tra TypeScript và build Vite cho mỗi push/pull request. Push vào `main` sẽ deploy bản build đó lên S3, invalidate `/*` và chờ CloudFront hoàn tất. Có thể chạy thủ công tại **Actions → Frontend CI/CD → Run workflow**, chọn `main`.

Nếu tạo hạ tầng mới, dùng [template và hướng dẫn trong repo backend](https://github.com/soyuwu/eatclean-be/blob/main/infra/README.md) (bản local ở `eatclean-be/infra/README.md`). Template tạo S3, CloudFront và IAM role. Sau đó deploy backend trên EC2 và chuyển đến mục 3 bên dưới. Nếu đã có tài nguyên hoặc muốn cấu hình thủ công, làm từ mục 1.

## 1. Tạo S3 bucket và CloudFront distribution

1. Tạo bucket riêng cho frontend, bật **Block all public access**, dùng **Bucket owner enforced** và mã hóa mặc định **SSE-S3**. Không cần bật S3 website hosting.
2. Tạo CloudFront distribution với origin là S3 REST endpoint của bucket, **Origin path** để trống. Tạo **Origin Access Control (OAC)**, chọn ký request, và gắn vào origin.
3. Đặt **Default root object** là `index.html`, **Viewer protocol policy** là **Redirect HTTP to HTTPS**, bật nén tự động.
4. Dùng cache policy có **Minimum TTL = 0**, **Default TTL = 0**, **Maximum TTL = 31536000** để tôn trọng `Cache-Control` do workflow đặt. Không forward cookies/query string không cần thiết cho frontend tĩnh. Minimum TTL lớn hơn 0 có thể khiến CloudFront cache cả nội dung có `no-store`. Xem [cấu hình cache của AWS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesCacheBehavior.html).
5. Vì ứng dụng dùng `BrowserRouter`, tạo **CloudFront Function** với runtime `cloudfront-js-2.0`, dán đoạn dưới, **Publish** rồi gắn vào **Viewer request** của behavior mặc định trỏ đến S3. Gỡ custom error responses đổi 403/404 thành `/index.html` trên toàn distribution để giữ nguyên mã lỗi API.

```js
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri === '/api' || uri.startsWith('/api/')) return request;
  if (!uri.split('/').pop().includes('.')) request.uri = '/index.html';
  return request;
}
```

6. Gắn bucket policy dưới đây. Thay `AWS_ACCOUNT_ID`, `BUCKET_NAME`, `DISTRIBUTION_ID` bằng giá trị thật. CloudFront console cũng cung cấp policy tương ứng sau khi tạo OAC.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowCloudFrontRead",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::BUCKET_NAME/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::AWS_ACCOUNT_ID:distribution/DISTRIBUTION_ID"
        }
      }
    }
  ]
}
```

### Thêm API vào cùng distribution

1. Tạo custom origin với **Public IPv4 DNS** do EC2 cấp, chọn **HTTP only**, cổng **3000**, để trống **Origin path**. EC2 chạy Compose với `API_BIND_ADDRESS=0.0.0.0`. Security Group chỉ cho phép TCP 3000 từ prefix list `com.amazonaws.global.cloudfront.origin-facing`. Đoạn CloudFront đến EC2 chưa mã hóa, cần HTTPS tại origin khi dùng dữ liệu thật.
2. Tạo behavior `/api/*` ưu tiên trước các pattern rộng hơn, trỏ tới EC2, **HTTPS only** cho viewer, cho phép cả 7 HTTP methods, **CachingDisabled**, **AllViewer** để chuyển cả Authorization và query string. Giữ hàm rewrite riêng trên behavior của S3.
3. Trên EC2, đặt `FRONTEND_ORIGIN=https://dexample.cloudfront.net` và `PUBLIC_API_URL=https://dexample.cloudfront.net/api` theo địa chỉ CloudFront thực tế. Chạy `bash deploy.sh` hoặc thêm `--seed` để khởi tạo dữ liệu mẫu. Kiểm tra `https://dexample.cloudfront.net/api/health` trả JSON trước khi deploy frontend.

## 2. Cho phép GitHub Actions kết nối AWS bằng OIDC

Trong **IAM → Identity providers**, tạo provider kiểu **OpenID Connect** nếu tài khoản chưa có:

- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

Tạo IAM role, ví dụ `eatclean-frontend-deploy`, với trust policy sau. Thay `AWS_ACCOUNT_ID` và `GITHUB_OIDC_SUB` bằng giá trị thật.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::AWS_ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "GITHUB_OIDC_SUB"
        }
      }
    }
  ]
}
```

`GITHUB_OIDC_SUB` phải khớp định dạng OIDC mà repository sử dụng, và chỉ cho nhánh `main`:

- Định dạng truyền thống: `repo:soyuwu/eatclean-FE:ref:refs/heads/main`.
- Định dạng immutable có ID: `repo:soyuwu@188343689/eatclean-FE@1475274416:ref:refs/heads/main`. Lấy prefix chính xác trong cài đặt OIDC của repository. Repository mới từ 15/07/2026 hoặc đã bật immutable subject có thể dùng định dạng này.

Không thay điều kiện bằng wildcard cho tất cả nhánh. Workflow hiện không dùng GitHub Environment; nếu thêm environment sau này, cần cập nhật trust policy theo subject của environment. Tham khảo [hướng dẫn OIDC của GitHub](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).

Gắn permissions policy sau cho role. Thay các placeholder như ở bước 1:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListFrontendBucket",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET_NAME"
    },
    {
      "Sid": "UploadFrontend",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:AbortMultipartUpload"],
      "Resource": "arn:aws:s3:::BUCKET_NAME/*"
    },
    {
      "Sid": "RefreshFrontendCache",
      "Effect": "Allow",
      "Action": ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation", "cloudfront:GetDistribution"],
      "Resource": "arn:aws:cloudfront::AWS_ACCOUNT_ID:distribution/DISTRIBUTION_ID"
    }
  ]
}
```

Role có quyền upload frontend, làm mới cache và đọc thông tin distribution để kiểm tra website. Nếu bucket dùng SSE-KMS, cần cấp thêm quyền trên KMS key cho role deploy và CloudFront theo cấu hình của tài khoản.

## 3. Thêm Repository variables trên GitHub

Vào repository **Settings → Secrets and variables → Actions → Variables → New repository variable**:

| Tên | Giá trị ví dụ |
| --- | --- |
| `AWS_REGION` | `ap-southeast-1` — region của bucket |
| `AWS_ROLE_ARN` | `arn:aws:iam::123456789012:role/eatclean-frontend-deploy` |
| `S3_BUCKET` | `eatclean-frontend-production` — chỉ tên bucket |
| `CLOUDFRONT_DISTRIBUTION_ID` | ID distribution, không phải domain hoặc ARN |

Không cần lưu AWS access key hoặc secret key: OIDC cấp credentials tạm thời cho job deploy. `VITE_*` được nhúng vào bundle trình duyệt, nên không chứa bí mật. Workflow luôn đặt `VITE_USE_MOCK=false` và `VITE_API_BASE_URL=/api` khi build. Không cần khai báo hai biến này trên GitHub.

## 4. Chạy và kiểm tra

1. Commit và push thay đổi workflow lên `main` sau khi hoàn tất cấu hình.
2. Trong tab **Actions**, mở run **Frontend CI/CD**. Job `build` phải thành công trước khi `deploy` chạy.
3. Workflow kiểm tra trang chủ và `/admin` khớp với `dist/index.html`, sau đó xác nhận `/api/health` trả JSON với `status=ok` và `database=up`. Nếu kiểm tra lỗi, file đã được upload lên S3. Thử đăng nhập để kiểm tra các request có Authorization.

Workflow upload `assets/` có hash trước, tiếp theo là public files, cuối cùng mới cập nhật `index.html`. Assets có cache một năm; HTML và public files yêu cầu kiểm tra lại cache. Những lần deploy trên `main` không chạy chồng nhau và không tự hủy lần đang chạy. GitHub có thể thay thế lần đang chờ bằng push mới hơn.

Không dùng `--delete`: assets của bản trước còn phục vụ được các tab đang mở. File public đã bỏ khỏi mã nguồn cũng còn trên S3; dọn các object cũ riêng sau khi xác nhận không còn cần. Không đặt lifecycle xóa toàn bộ `assets/` theo tuổi, vì bundle đang dùng có thể đã tồn tại từ lần build trước.

Để rollback mã nguồn, revert commit lỗi rồi push lên `main`. Không rerun một workflow cũ trừ khi chủ ý deploy lại phiên bản đó. Nếu bước chờ invalidation timeout, nội dung có thể đã được upload; kiểm tra trạng thái invalidation trong CloudFront trước khi chạy lại.

Lỗi thường gặp:

- **Missing repository variable**: thêm đúng tên ở cấp repository, không chỉ ở Environment.
- **Not authorized to perform sts:AssumeRoleWithWebIdentity**: kiểm tra audience, ARN provider và subject thực tế, nhất là định dạng immutable có ID.
- **AccessDenied khi upload/invalidate**: kiểm tra permissions policy, bucket policy và distribution ID.
- **Refresh `/admin` bị 403/404**: kiểm tra OAC, bucket policy và CloudFront Function trên behavior S3.
- **API trả HTML hoặc lỗi 502/504**. Kiểm tra behavior `/api/*`, bỏ rewrite 403/404 toàn distribution, kiểm tra port 3000 và Security Group trên EC2.
