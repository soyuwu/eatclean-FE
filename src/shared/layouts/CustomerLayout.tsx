import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useShoppingCart } from '../../features/cart-checkout/cartStore'
import {
  BellIcon,
  ChevronLeftIcon,
  HeadsetIcon,
  HomeIcon,
  LeafLogoIcon,
  PackageIcon,
  ShoppingBagIcon,
  UserIcon,
  UtensilsIcon,
} from '../ui/Icons'

export interface CustomerLayoutProps {
  title?: string
  showBack?: boolean
  hideMobileTabBar?: boolean
  fullBleed?: boolean
  headerRight?: ReactNode
  children: ReactNode
}

const DESKTOP_NAV_ITEMS = [
  { to: '/', label: 'Trang chủ' },
  { to: '/menu', label: 'Thực đơn' },
  { to: '/order', label: 'Đặt gói' },
  { to: '/tdee', label: 'Tính TDEE' },
  { to: '/orders', label: 'Đơn của tôi' },
  { to: '/faqs', label: 'FAQs' },
]

const MOBILE_TABS = [
  { to: '/', label: 'Trang chủ', Icon: HomeIcon },
  { to: '/menu', label: 'Thực đơn', Icon: UtensilsIcon },
  { to: '/orders', label: 'Đơn của tôi', Icon: PackageIcon },
  { to: '/support', label: 'Hỗ trợ', Icon: HeadsetIcon },
  { to: '/account', label: 'Tài khoản', Icon: UserIcon },
]

function isPathActive(pathname: string, target: string): boolean {
  if (target === '/') {
    return pathname === '/'
  }
  return pathname === target || pathname.startsWith(`${target}/`)
}

export function CustomerLayout({
  title,
  showBack = false,
  hideMobileTabBar = false,
  fullBleed = false,
  headerRight,
  children,
}: CustomerLayoutProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { count: cartCount } = useShoppingCart()

  return (
    <div className="ec-customer-shell">
      {/* Desktop Frosted Glass Editorial Header (>= 1024px) */}
      <header className="ec-desktop-header">
        <div className="ec-desktop-header-inner">
          <Link to="/" className="ec-brand-link" aria-label="Trang chủ EATCLEAN">
            <span className="ec-brand-badge">
              <LeafLogoIcon size={18} />
            </span>
            <span>EATCLEAN</span>
          </Link>

          <nav className="ec-desktop-nav" aria-label="Điều hướng chính">
            {DESKTOP_NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`ec-desktop-nav-link${isPathActive(pathname, item.to) ? ' is-active' : ''}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ec-desktop-actions">
            <Link to="/cart" className="ec-icon-pill-btn">
              <ShoppingBagIcon size={16} />
              <span>Giỏ hàng</span>
              {cartCount > 0 && (
                <span
                  className="tabular-nums"
                  style={{
                    minWidth: 20,
                    height: 20,
                    padding: '0 6px',
                    borderRadius: 999,
                    backgroundColor: 'var(--ec-primary)',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {cartCount}
                </span>
              )}
            </Link>
            <Link to="/account" className="ec-icon-pill-btn">
              <UserIcon size={16} />
              <span>Tài khoản</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile AppBar (< 1024px) */}
      <header className="ec-mobile-appbar">
        <div className="ec-mobile-appbar-left">
          {showBack ? (
            <button
              type="button"
              className="ec-mobile-icon-btn"
              onClick={() => navigate(-1)}
              aria-label="Quay lại"
            >
              <ChevronLeftIcon size={22} />
            </button>
          ) : (
            <Link to="/" className="ec-brand-link" style={{ fontSize: 15 }}>
              <span className="ec-brand-badge" style={{ width: 30, height: 30 }}>
                <LeafLogoIcon size={15} />
              </span>
              {!title && <span>EATCLEAN</span>}
            </Link>
          )}
          {title && <h1 className="ec-mobile-appbar-title">{title}</h1>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {headerRight}
          <Link to="/support" className="ec-mobile-icon-btn" aria-label="Thông báo">
            <BellIcon size={20} />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className={`ec-customer-main${fullBleed ? ' is-fullbleed' : ''}`}>{children}</main>

      {/* Mobile 5-Tab Bottom Bar (< 1024px) */}
      {!hideMobileTabBar && (
        <nav className="ec-mobile-tabbar" aria-label="Điều hướng di động">
          {MOBILE_TABS.map(({ to, label, Icon }) => {
            const active = isPathActive(pathname, to)
            return (
              <Link
                key={to}
                to={to}
                className={`ec-mobile-tab-item${active ? ' is-active' : ''}`}
              >
                <Icon size={20} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>
      )}

      {/* Desktop Vibrant Brand Green Footer (>= 1024px) */}
      <footer className="ec-desktop-footer">
        <div className="ec-desktop-footer-inner">
          <div className="ec-footer-grid">
            <div>
              <div className="ec-brand-link" style={{ color: '#ffffff', marginBottom: 12 }}>
                <span
                  className="ec-brand-badge"
                  style={{ width: 32, height: 32, backgroundColor: '#ffffff', color: '#006b2c' }}
                >
                  <LeafLogoIcon size={17} />
                </span>
                <span>EATCLEAN</span>
              </div>
              <p
                style={{
                  margin: '0 0 12px',
                  fontSize: 13.5,
                  lineHeight: '21px',
                  color: 'rgba(255, 255, 255, 0.88)',
                  maxWidth: 340,
                }}
              >
                Bếp trung tâm chế biến suất ăn sạch chuẩn calo tại TP.HCM. Không bột ngọt, ít đường,
                giao tươi mỗi sáng từ Thứ Hai đến Thứ Sáu.
              </p>
              <div
                style={{
                  fontSize: 12.5,
                  lineHeight: '20px',
                  color: 'rgba(255, 255, 255, 0.82)',
                }}
              >
                <div>
                  Hotline CSKH:{' '}
                  <strong className="tabular-nums" style={{ color: '#ffffff' }}>
                    1900 6868
                  </strong>{' '}
                  (07:00 – 21:00)
                </div>
                <div>Bếp trung tâm: 184 Võ Văn Tần, P.5, Quận 3, TP.HCM</div>
                <div>MST: 0318274910 · Chứng nhận VSATTP số 2026/ATTP-HCM</div>
              </div>
            </div>

            <div>
              <h3 className="ec-footer-heading">Khám phá</h3>
              <ul className="ec-footer-list">
                <li>
                  <Link to="/menu">Thực đơn tuần (T2–T6)</Link>
                </li>
                <li>
                  <Link to="/order">Đặt gói ăn 5 ngày</Link>
                </li>
                <li>
                  <Link to="/tdee">Tính TDEE &amp; gợi ý gói</Link>
                </li>
                <li>
                  <Link to="/orders">Theo dõi đơn hàng</Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="ec-footer-heading">Chính sách &amp; Hỗ trợ</h3>
              <ul className="ec-footer-list">
                <li>
                  <Link to="/faqs">Câu hỏi thường gặp (FAQs)</Link>
                </li>
                <li>
                  <Link to="/support">Hỗ trợ &amp; Gửi khiếu nại</Link>
                </li>
                <li>
                  <Link to="/support">Chính sách hủy &amp; hoàn tiền</Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="ec-footer-heading">Giao hàng TP.HCM</h3>
              <ul className="ec-footer-list">
                <li>Khung giờ: 06:00 – 08:00 sáng</li>
                <li>Chu kỳ 5 ngày làm việc (T2 – T6)</li>
                <li>Bảo quản ngăn mát · Hâm nóng 2 phút</li>
                <li>Email: cskh@eatclean.vn</li>
              </ul>
            </div>
          </div>

          <div className="ec-footer-bottom">
            <span>© 2026 EATCLEAN TP.HCM. Thực phẩm tươi nấu mới mỗi ngày.</span>
            <Link to="/admin" className="ec-footer-admin-link">
              Cổng quản trị &amp; Vận hành
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
