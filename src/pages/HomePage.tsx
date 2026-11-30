import { Button } from 'antd'
import { Link } from 'react-router'
import { FeaturedPackagesSection } from '../features/meal-catalog'
import { CustomerLayout } from '../shared/layouts'
import {
  ClipboardListIcon,
  ShoppingBagIcon,
  TruckIcon,
  UtensilsIcon,
} from '../shared/ui'

const HOW_TO_ORDER_STEPS = [
  {
    title: 'Chọn gói ăn',
    desc: 'Chọn gói 5 ngày & ngày giao.',
    Icon: ShoppingBagIcon,
  },
  {
    title: 'Tùy chỉnh món',
    desc: 'Đổi tối đa 3 món.',
    Icon: ClipboardListIcon,
  },
  {
    title: 'Bếp nấu tươi',
    desc: 'Không bột ngọt, làm lạnh nhanh.',
    Icon: UtensilsIcon,
  },
  {
    title: 'Giao sáng 6h–8h',
    desc: 'Nhận túi giữ nhiệt, hâm nóng 2 phút.',
    Icon: TruckIcon,
  },
]

const VISUAL_COMMITMENTS = [
  {
    image: '/images/pkg-fit3.jpg',
    title: 'Hộp chịu nhiệt an toàn lò vi sóng',
    desc: 'Đóng hộp sạch chuẩn ATTP, hâm nóng trực tiếp 2 phút.',
  },
  {
    image: '/images/pkg-slim.jpg',
    title: 'Nấu tươi mỗi ngày — Không cấp đông',
    desc: 'Nguyên liệu chọn lọc theo lô FEFO, cân đo chuẩn calo.',
  },
  {
    image: '/images/pkg-chay.jpg',
    title: 'Giao túi giữ nhiệt 06:00 – 08:00',
    desc: 'Phục vụ đều đặn Thứ Hai – Thứ Sáu khắp nội thành TP.HCM.',
  },
]

export function HomePage() {
  return (
    <CustomerLayout fullBleed>
      {/* Section 1: Full-Bleed Visual Hero Banner (Fitfood 1:1 Style) */}
      <section className="ec-ff-hero">
        <img
          src="/images/hero-meal.jpg"
          alt="Bữa ăn sạch EATCLEAN chuẩn calo"
          className="ec-ff-hero-bg"
        />
        <div className="ec-ff-hero-scrim" />
        <div className="ec-ff-hero-content">
          <h1 className="ec-ff-hero-title">
            Kế hoạch bữa ăn sạch 5 ngày cho lối sống lành mạnh
          </h1>
          <p className="ec-ff-hero-sub">
            Nấu tươi mỗi sáng tại TP.HCM · Không bột ngọt · Chuẩn calo &amp; đạm cho mục tiêu của
            bạn.
          </p>
          <div className="ec-ff-hero-actions">
            <Link to="/order">
              <Button type="primary" size="large" style={{ height: 46, paddingInline: 28 }}>
                Đặt gói ngay
              </Button>
            </Link>
            <Link to="/tdee">
              <Button
                size="large"
                style={{
                  height: 46,
                  paddingInline: 24,
                  backgroundColor: '#ffffff',
                  color: 'var(--ec-primary)',
                  borderColor: '#ffffff',
                }}
              >
                Tính TDEE (60 giây)
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Section 2: Brand Story Split (Photo Left, Short Story Right) */}
      <section className="ec-ff-story">
        <div className="ec-container">
          <div className="ec-ff-story-grid">
            <div className="ec-ff-story-media">
              <img
                src="/images/pkg-full.jpg"
                alt="Thực đơn 3 bữa sạch EATCLEAN nấu mới mỗi ngày"
              />
            </div>

            <div>
              <h2 className="ec-section-display" style={{ textTransform: 'uppercase' }}>
                EATCLEAN TP.HCM
              </h2>
              <div className="ec-section-accent-bar" />
              <p
                style={{
                  margin: '18px 0 12px',
                  fontSize: 15,
                  lineHeight: '24px',
                  color: 'var(--ec-text-variant)',
                }}
              >
                Bếp trung tâm chuyên cung cấp gói bữa ăn sạch 5 ngày (Thứ Hai – Thứ Sáu) dành cho
                người bận rộn, người giảm mỡ và người tập luyện tại TP.HCM.
              </p>
              <p
                style={{
                  margin: '0 0 20px',
                  fontSize: 14.5,
                  lineHeight: '23px',
                  color: 'var(--ec-text-secondary)',
                }}
              >
                Thực đơn luân phiên 3 tuần liên tiếp, cân đo minh bạch calo, đạm và cảnh báo dị ứng
                từng món.
              </p>
              <Link to="/menu" style={{ fontSize: 14, fontWeight: 700 }}>
                Xem thực đơn tuần này →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: How To Order (4-Col Visual Cards) */}
      <section className="ec-ff-steps" aria-label="Cách đặt hàng">
        <div className="ec-container">
          <div style={{ textAlign: 'center' }}>
            <h2 className="ec-section-display" style={{ textTransform: 'uppercase' }}>
              Cách đặt hàng
            </h2>
            <div className="ec-section-accent-bar is-center" />
          </div>

          <div className="ec-ff-steps-grid">
            {HOW_TO_ORDER_STEPS.map(({ title, desc, Icon }) => (
              <div key={title} className="ec-ff-step-card">
                <span className="ec-ff-step-icon">
                  <Icon size={22} />
                </span>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{title}</h3>
                <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Signature Brand Green Band — All 9 Packages (Minimal Visual Cards) */}
      <FeaturedPackagesSection />

      {/* Section 5: 3 Visual Commitment Photo Cards */}
      <section className="ec-ff-commit" aria-label="Cam kết bếp sạch">
        <div className="ec-container">
          <div style={{ textAlign: 'center' }}>
            <h2 className="ec-section-display" style={{ textTransform: 'uppercase' }}>
              Cam kết bếp sạch &amp; giao tươi
            </h2>
            <div className="ec-section-accent-bar is-center" />
          </div>

          <div className="ec-ff-commit-grid">
            {VISUAL_COMMITMENTS.map((item) => (
              <article key={item.title} className="ec-ff-commit-card">
                <div className="ec-ff-commit-media">
                  <img src={item.image} alt={item.title} loading="lazy" />
                </div>
                <div className="ec-ff-commit-body">
                  <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700 }}>{item.title}</h3>
                  <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
                    {item.desc}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6: Compact TDEE & FAQs Shortcuts — Uniform Brand Styling */}
      <section className="ec-ff-cta-strip">
        <div className="ec-container">
          <div className="ec-grid-2">
            <div className="ec-ff-cta-card">
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 700 }}>
                  Chưa biết chọn gói nào phù hợp?
                </h3>
                <p className="ec-meta-text" style={{ margin: 0, fontSize: 13.5 }}>
                  Làm khảo sát TDEE 60 giây để tính calo mục tiêu và lọc sẵn thực phẩm dị ứng.
                </p>
              </div>
              <div>
                <Link to="/tdee">
                  <Button type="primary" size="large">
                    Tính TDEE ngay
                  </Button>
                </Link>
              </div>
            </div>

            <div className="ec-ff-cta-card">
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 700 }}>
                  Câu hỏi thường gặp (FAQs)
                </h3>
                <p className="ec-meta-text" style={{ margin: 0, fontSize: 13.5 }}>
                  Xem rõ quy định lịch giao, cách hâm nóng, đổi món 3/3 và chính sách hoàn tiền.
                </p>
              </div>
              <div>
                <Link to="/faqs">
                  <Button type="primary" size="large">
                    Xem trang FAQs
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </CustomerLayout>
  )
}
