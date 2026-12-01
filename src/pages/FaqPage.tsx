import { Button, Collapse } from 'antd'
import type { CollapseProps } from 'antd'
import { Link } from 'react-router'
import { CustomerLayout } from '../shared/layouts'

const listStyle = {
  margin: '8px 0 0',
  paddingLeft: 20,
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 8,
}

const FAQ_GROUPS: { title: string; items: NonNullable<CollapseProps['items']> }[] = [
  {
    title: '1. Đặt hàng & Lịch giao hàng',
    items: [
      {
        key: 'order-1',
        label: 'Lịch giao hàng cho gói ăn 5 ngày được tính như thế nào?',
        children: (
          <div>
            <div>
              Bếp trung tâm EATCLEAN cần tối thiểu <strong>3 ngày chuẩn bị</strong> (chốt nhu cầu,
              nhập nguyên liệu tươi và chế biến theo định lượng) và{' '}
              <strong>chỉ giao từ Thứ Hai đến Thứ Sáu</strong> (không giao Thứ Bảy, Chủ Nhật):
            </div>
            <ul style={listStyle}>
              <li>
                <strong>Ngày bắt đầu giao sớm nhất:</strong> Tính từ 3 ngày sau ngày đặt hàng
                (x + 3). Nếu mốc này rơi vào Thứ Bảy hoặc Chủ Nhật, lịch giao đầu tiên sẽ tự động
                chuyển sang <strong>Thứ Hai tuần kế tiếp</strong>.
                <br />
                <em>Ví dụ:</em> Đặt vào <strong>Chủ Nhật 29/11</strong> sẽ giao sớm nhất vào{' '}
                <strong>Thứ Tư 02/12</strong>; đặt vào <strong>Thứ Tư</strong> hoặc{' '}
                <strong>Thứ Năm</strong> sẽ cùng bắt đầu giao vào <strong>Thứ Hai tuần sau</strong>.
              </li>
              <li>
                <strong>Cách tính đủ 5 lần giao khi bắt đầu giữa tuần:</strong> Gói ăn luôn đảm bảo
                đủ <strong>5 ngày làm việc liên tiếp (Thứ Hai – Thứ Sáu)</strong>, tự động bỏ qua
                cuối tuần và nối tiếp sang tuần sau với thực đơn tương ứng của từng tuần.
                <br />
                <em>Ví dụ:</em> Bắt đầu giao từ <strong>Thứ Tư 02/12</strong> → nhận bữa vào{' '}
                <strong>T4 (02/12), T5 (03/12), T6 (04/12)</strong>, nghỉ T7–CN, sau đó nhận tiếp{' '}
                <strong>T2 (07/12) và T3 (08/12)</strong>.
              </li>
              <li>
                <strong>Thời hạn điều chỉnh lịch giao:</strong> Bạn có thể tự thay đổi ngày bắt đầu
                giao trước <strong>23:59 cùng ngày đặt hàng</strong>. Sau mốc này, lịch giao được
                khóa cố định để bếp đặt nguyên liệu tươi.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'order-2',
        label: 'Khung giờ giao hàng và phạm vi phục vụ của EATCLEAN?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                <strong>Khung giờ giao:</strong> Từ <strong>06:00 – 08:00 sáng</strong> (Thứ Hai –
                Thứ Sáu). Toàn bộ suất ăn trong ngày được đóng gọn trong túi giữ nhiệt và giao một
                lần vào buổi sáng.
              </li>
              <li>
                <strong>Phạm vi phục vụ:</strong> Các quận nội thành TP.HCM và TP. Thủ Đức. Phí
                giao hàng (× 5 ngày) được hệ thống tự động tính và hiển thị minh bạch theo khu vực
                khi thanh toán.
              </li>
              <li>
                <strong>Khu vực ngoài phạm vi giao:</strong> Đối với các huyện ngoại thành xa trung
                tâm (như Cần Giờ, Củ Chi), hệ thống sẽ thông báo ngay khi chọn địa chỉ để tránh phát
                sinh giao trễ ảnh hưởng chất lượng món ăn.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'order-3',
        label: 'Phương thức thanh toán và quy trình xác nhận đơn hàng?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                EATCLEAN áp dụng hình thức <strong>thanh toán trực tuyến 100% qua mã VietQR</strong>{' '}
                (không hỗ trợ thu hộ COD). Mỗi mã QR có hiệu lực <strong>15 phút</strong>; nếu quá
                hạn, bạn có thể bấm tạo lại mã thanh toán mới ngay trên màn hình.
              </li>
              <li>
                Đơn hàng được hệ thống <strong>xác nhận tự động ngay sau khi chuyển khoản</strong>,
                không cần chờ nhân viên gọi điện xác nhận thủ công.
              </li>
            </ul>
          </div>
        ),
      },
    ],
  },
  {
    title: '2. Thực đơn, Đổi món & Lưu ý dị ứng',
    items: [
      {
        key: 'menu-1',
        label: 'Chính sách đổi món trong gói ăn 5 ngày được áp dụng như thế nào?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Mỗi đơn hàng được hỗ trợ đổi tối đa <strong>3 món miễn phí</strong> ngay tại bước
                Chỉnh sửa món trước khi thanh toán.
              </li>
              <li>
                Quy tắc áp dụng: Chỉ đổi sang <strong>món cùng khung bữa</strong> (Sáng đổi Sáng,
                Trưa đổi Trưa, Tối đổi Tối) trong danh sách thực đơn đã công bố của tuần chứa ngày
                giao đó.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'menu-2',
        label: 'Khách hàng bị dị ứng thực phẩm cần lưu ý và thông báo như thế nào?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Thành phần và chỉ số dinh dưỡng của từng món đều được công khai chi tiết trên trang{' '}
                <Link to="/menu">Thực đơn tuần</Link> để bạn chủ động kiểm tra trước khi chọn gói.
              </li>
              <li>
                Nếu bạn dị ứng với một số nguyên liệu nhất định (chẳng hạn hải sản, đậu phộng, trứng
                hoặc sữa), vui lòng ghi rõ vào mục <strong>Ghi chú đơn hàng</strong> ở bước Chỉnh
                sửa món hoặc đổi sang món phù hợp trước khi thanh toán để bếp lưu ý khi chế biến.
              </li>
            </ul>
          </div>
        ),
      },
    ],
  },
  {
    title: '3. Bảo quản & Chế biến món ăn',
    items: [
      {
        key: 'food-1',
        label: 'Hướng dẫn bảo quản và hâm nóng suất ăn đúng cách?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                <strong>Bảo quản:</strong> Suất ăn được nấu tươi và làm lạnh nhanh, không cấp đông.
                Ngay khi nhận túi buổi sáng, vui lòng bảo quản trong{' '}
                <strong>ngăn mát tủ lạnh (2–4°C)</strong> và sử dụng trong hạn dùng in trên nhãn hộp.
              </li>
              <li>
                <strong>Hâm nóng:</strong> Mở hé nắp hộp chịu nhiệt, hâm bằng lò vi sóng{' '}
                <strong>1,5 – 2 phút</strong> (công suất 800W). Với các món salad hoặc sốt nguội,
                vui lòng tách riêng hũ sốt trước khi làm nóng.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'food-2',
        label: 'Tiêu chuẩn dinh dưỡng và gia vị chế biến tại bếp EATCLEAN?',
        children:
          'Bếp trung tâm EATCLEAN chế biến theo tiêu chuẩn không bột ngọt (MSG), hạn chế tối đa đường tinh luyện và chất béo bão hòa. Mỗi phần ăn đều được cân định lượng chuẩn theo công thức, công khai rõ lượng Kcal cùng tỷ lệ Đạm – Tinh bột – Chất béo.',
      },
    ],
  },
  {
    title: '4. Hủy đơn, Khiếu nại & Hoàn tiền',
    items: [
      {
        key: 'refund-1',
        label: 'Điều kiện hủy toàn bộ đơn hàng và nhận hoàn tiền 100% là gì?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Áp dụng khi đơn hàng ở trạng thái <strong>Đã xác nhận</strong>, cả 5 lần giao chưa
                chuyển sang khâu chốt kế hoạch bếp và còn{' '}
                <strong>trước 23:59 của 3 ngày trước ngày giao đầu tiên</strong>.
              </li>
              <li>
                Bạn có thể bấm hủy trực tiếp trong trang chi tiết đơn hàng. Sau mốc chốt nguyên liệu
                (X−3), đơn không thể hủy toàn phần do bếp đã hoàn tất đặt thực phẩm tươi riêng cho
                lịch ăn của bạn.
              </li>
            </ul>
          </div>
        ),
      },
      {
        key: 'refund-2',
        label: 'Quy trình khiếu nại và hoàn tiền khi đơn hàng phát sinh sự cố?',
        children: (
          <div>
            <ul style={{ ...listStyle, marginTop: 0 }}>
              <li>
                Nếu suất ăn gặp sự cố (như thiếu món, giao nhầm món, hư hỏng hộp hoặc chất lượng
                chưa đạt), trong vòng <strong>5 ngày kể từ ngày giao</strong>, bạn vào mục{' '}
                <Link to="/support">Hỗ trợ</Link>, chọn đúng lần giao bị ảnh hưởng, đính kèm{' '}
                <strong>1 ảnh chụp thực tế</strong> và cung cấp tài khoản ngân hàng nhận hoàn.
              </li>
              <li>
                Đội ngũ CSKH xác minh và xử lý hoàn tiền trong vòng <strong>48 giờ</strong>. Trường
                hợp đơn hàng thiếu hộp hoặc giao thất bại chưa có thông tin chuyển khoản, bạn có thể
                cập nhật tài khoản nhận hoàn trực tiếp ngay trong từng hồ sơ đơn hàng tương ứng.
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
      <div
        style={{
          maxWidth: 880,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 28,
        }}
      >
        <div style={{ textAlign: 'center', paddingTop: 4 }}>
          <h1 className="ec-page-title" style={{ fontSize: 28, marginBottom: 8 }}>
            Câu hỏi thường gặp
          </h1>
          <div className="ec-section-accent-bar is-center" />
          <p className="ec-meta-text" style={{ margin: '12px 0 0', fontSize: 14 }}>
            Giải đáp chi tiết các quy định về lịch giao hàng, thực đơn, bảo quản và chính sách hoàn
            tiền.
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
