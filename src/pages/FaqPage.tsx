import { Button, Collapse } from 'antd'
import type { CollapseProps } from 'antd'
import { Link } from 'react-router'
import { CustomerLayout } from '../shared/layouts'

const listStyle = {
  margin: '8px 0 0',
  paddingLeft: 20,
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 6,
}

const FAQ_GROUPS: { title: string; items: NonNullable<CollapseProps['items']> }[] = [
  {
    title: '1. Đặt hàng & Lịch giao hàng',
    items: [
      {
        key: 'order-1',
        label: 'Đặt hôm nay thì khi nào tôi bắt đầu nhận bữa ăn đầu tiên?',
        children: (
          <div>
            <div>
              Bếp cần tối thiểu <strong>3 ngày chuẩn bị</strong> (chốt nhu cầu → nhập nguyên liệu
              tươi → nấu &amp; đóng gói) và <strong>chỉ giao từ Thứ Hai đến Thứ Sáu</strong> (không
              giao Thứ Bảy, Chủ Nhật). Vì vậy:
            </div>
            <ul style={listStyle}>
              <li>
                <strong>Nếu ngày x + 3 rơi vào Thứ Hai – Thứ Sáu:</strong> bạn nhận bữa ngay đúng
                ngày đó. <em>Ví dụ:</em> đặt vào <strong>Chủ Nhật 29/11</strong> → giao sớm nhất từ{' '}
                <strong>Thứ Tư 02/12</strong>; đặt vào <strong>Thứ Hai</strong> → giao từ{' '}
                <strong>Thứ Năm</strong>.
              </li>
              <li>
                <strong>Nếu ngày x + 3 rơi vào Thứ Bảy hoặc Chủ Nhật:</strong> lịch giao đầu tiên
                tự động dời sang <strong>Thứ Hai tuần kế tiếp</strong>. <em>Ví dụ:</em> đặt vào{' '}
                <strong>Thứ Tư</strong> (x + 3 là Thứ Bảy) hoặc <strong>Thứ Năm</strong> (x + 3 là
                Chủ Nhật) → đều bắt đầu giao vào <strong>Thứ Hai tuần sau</strong>.
              </li>
              <li>
                <strong>Hạn điều chỉnh ngày giao:</strong> bạn được tự đổi lại ngày bắt đầu trước{' '}
                <strong>23:59 cùng ngày đặt</strong>. Sau 23:59, lịch giao sẽ khóa cứng để bếp lên
                đơn nguyên liệu.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'order-2',
        label: 'Nếu ngày bắt đầu giao nằm giữa tuần (VD: Thứ Tư) thì 5 lần giao tính thế nào?',
        children: (
          <div>
            Một gói ăn luôn đủ <strong>5 ngày làm việc (T2–T6)</strong>, tự động bỏ qua Thứ Bảy và
            Chủ Nhật:
            <ul style={listStyle}>
              <li>
                <em>Ví dụ:</em> Bắt đầu giao vào <strong>Thứ Tư 02/12</strong> → bạn nhận liên tiếp
                vào <strong>T4 (02/12), T5 (03/12), T6 (04/12)</strong>, nghỉ T7–CN, sau đó tiếp tục
                nhận <strong>T2 (07/12) và T3 (08/12)</strong> (đủ 5 lần giao).
              </li>
              <li>
                Món ăn từng ngày sẽ tự khớp theo đúng thực đơn đã công bố của tuần chứa ngày giao
                đó.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'order-3',
        label: 'Khung giờ giao hàng và khu vực phục vụ tại TP.HCM?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                <strong>Khung giờ giao:</strong> <strong>06:00 – 08:00 sáng</strong> (Thứ Hai – Thứ
                Sáu), giao toàn bộ các bữa trong ngày trong 1 túi giữ nhiệt.
              </li>
              <li>
                <strong>Khu vực hỗ trợ:</strong> Các quận nội thành TP.HCM và TP. Thủ Đức. Khi nhập
                địa chỉ ở bước thanh toán, hệ thống tự kiểm tra khu vực và hiển thị chính xác phí
                giao × 5 ngày.
              </li>
              <li>
                <strong>Khu vực ngoài vùng giao</strong> (VD: Cần Giờ, Củ Chi): hệ thống sẽ báo ngay
                trước khi đặt để tránh phát sinh giao trễ.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'order-4',
        label: 'Thanh toán bằng hình thức nào và có cần chờ gọi điện xác nhận không?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Thanh toán trực tuyến qua <strong>mã VietQR</strong> (hiệu lực <strong>15 phút</strong>
                ). Nếu mã quá 15 phút chưa quét, bạn bấm <strong>Tạo lại liên kết mới</strong> ngay
                trên màn hình.
              </li>
              <li>
                Hệ thống xác nhận đơn <strong>tự động sau vài giây</strong>, không cần chờ nhân viên
                gọi điện xác nhận thủ công.
              </li>
            </ul>
          </div>
        ),
      },
    ],
  },
  {
    title: '2. Thực đơn, Đổi món & Dị ứng thực phẩm',
    items: [
      {
        key: 'menu-1',
        label: 'Tôi có thể đổi món không thích trong gói 5 ngày không?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Bạn được đổi tối đa <strong>3 món trong mỗi đơn hàng</strong> ở bước Chỉnh sửa món
                trước khi thanh toán.
              </li>
              <li>
                Quy tắc đổi: chỉ đổi sang <strong>món cùng bữa</strong> (Sáng đổi Sáng, Trưa đổi
                Trưa, Tối đổi Tối) trong thực đơn tuần chứa ngày giao.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'menu-2',
        label: 'Tôi bị dị ứng hải sản, đậu phộng hoặc sữa thì hệ thống hỗ trợ thế nào?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Bạn khai báo các thành phần dị ứng trong <Link to="/tdee">Khảo sát TDEE</Link> hoặc
                bật bộ lọc đánh dấu dị ứng ngay trên trang <Link to="/menu">Thực đơn</Link>.
              </li>
              <li>
                Khi chỉnh sửa món, nếu bạn chọn món chứa chất dị ứng đã khai báo, hệ thống sẽ hiện
                cảnh báo đỏ và yêu cầu xác nhận rõ ràng trước khi lưu.
              </li>
            </ul>
          </div>
        ),
      },
    ],
  },
  {
    title: '3. Bảo quản & Hâm nóng món ăn',
    items: [
      {
        key: 'food-1',
        label: 'Món ăn bảo quản được bao lâu và hâm nóng như thế nào?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                <strong>Bảo quản:</strong> Món ăn nấu tươi ngày X−1 và làm lạnh nhanh (không cấp
                đông). Nhận túi buổi sáng, bạn cất ngay vào <strong>ngăn mát tủ lạnh (2–4°C)</strong>{' '}
                và dùng theo hạn sử dụng in trên nhãn hộp.
              </li>
              <li>
                <strong>Hâm nóng:</strong> Mở hé nắp hộp chịu nhiệt, hâm bằng lò vi sóng{' '}
                <strong>1,5 – 2 phút</strong> (công suất 800W). Với món salad/sốt nguội, lấy hộp sốt
                riêng ra trước khi hâm.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'food-2',
        label: 'Món ăn có sử dụng bột ngọt hoặc nhiều đường không?',
        children:
          'Không. Bếp trung tâm EATCLEAN nấu theo chuẩn không bột ngọt (MSG), hạn chế đường tinh luyện và dầu mỡ bão hòa, định lượng rõ từng gram Đạm – Tinh bột – Chất béo.',
      },
    ],
  },
  {
    title: '4. Hủy đơn & Hoàn tiền',
    items: [
      {
        key: 'refund-1',
        label: 'Điều kiện để hủy cả đơn hàng và nhận hoàn tiền 100% là gì?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Chỉ áp dụng khi đơn đang ở trạng thái <strong>Đã xác nhận</strong>, cả 5 lần giao
                chưa vào khâu chế biến và còn <strong>trước 23:59 của 3 ngày trước lần giao đầu</strong>.
              </li>
              <li>
                Nếu đã qua mốc khóa nguyên liệu (X−3), đơn không thể hủy toàn phần vì bếp đã nhập
                thực phẩm tươi riêng cho bạn.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'refund-2',
        label: 'Nếu nhận bữa bị thiếu món, giao nhầm hoặc chất lượng chưa đạt thì xử lý ra sao?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Trong vòng <strong>5 ngày kể từ ngày giao</strong>, bạn vào mục{' '}
                <Link to="/support">Hỗ trợ</Link>, chọn lần giao bị lỗi, chọn đúng món/số suất bị
                ảnh hưởng và đính kèm <strong>1 ảnh chụp thực tế</strong> cùng số tài khoản nhận
                hoàn.
              </li>
              <li>
                CSKH cam kết kiểm tra và xử lý hoàn tiền trong vòng <strong>48 giờ</strong>; bạn theo
                dõi trực tiếp tiến trình chuyển khoản tại mục Hỗ trợ.
              </li>
            </ul>
          </div>
        ),
      },
    ],
  },
]

export function FaqPage() {
  return (
    <CustomerLayout title="Câu hỏi thường gặp" showBack>
      <div style={{ maxWidth: 880, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div style={{ textAlign: 'center', paddingTop: 4 }}>
          <h1 className="ec-page-title" style={{ fontSize: 28, marginBottom: 8 }}>
            Câu hỏi thường gặp (FAQs)
          </h1>
          <div className="ec-section-accent-bar is-center" />
          <p className="ec-meta-text" style={{ margin: '12px 0 0', fontSize: 14 }}>
            Quy định chi tiết kèm ví dụ thực tế về lịch giao hàng, đổi món, bảo quản và hoàn tiền.
          </p>
        </div>

        {FAQ_GROUPS.map((group) => (
          <section key={group.title} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--ec-primary)' }}>
              {group.title}
            </h2>
            <Collapse
              accordion
              defaultActiveKey={group.title.startsWith('1.') ? ['order-1'] : undefined}
              items={group.items}
              className="ec-faq-collapse"
              expandIconPosition="end"
            />
          </section>
        ))}

        <section
          className="ec-card"
          style={{
            padding: '20px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            backgroundColor: '#eef6f0',
            borderColor: '#cce3d4',
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
              Cần giải đáp thêm cho trường hợp riêng của bạn?
            </div>
            <div className="ec-meta-text" style={{ marginTop: 2 }}>
              Hotline <strong className="tabular-nums">1900 6868</strong> (07:00 – 21:00) hoặc gửi
              yêu cầu tại Trung tâm hỗ trợ.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/support">
              <Button type="default">Trung tâm hỗ trợ</Button>
            </Link>
            <Link to="/order">
              <Button type="primary">Đặt gói ngay</Button>
            </Link>
          </div>
        </section>
      </div>
    </CustomerLayout>
  )
}
