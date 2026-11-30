import { Button } from 'antd'
import { Link } from 'react-router'
import { CustomerLayout } from '../shared/layouts'

export function NotFoundPage() {
  return (
    <CustomerLayout title="Không tìm thấy trang" showBack>
      <div
        className="ec-card"
        style={{
          padding: '48px 24px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          className="tabular-nums"
          style={{ fontSize: 40, fontWeight: 700, color: 'var(--ec-primary)' }}
        >
          404
        </div>
        <h1 className="ec-section-title">Không tìm thấy trang bạn yêu cầu</h1>
        <p className="ec-meta-text" style={{ margin: 0, maxWidth: 380 }}>
          Đường dẫn này chưa được xây dựng hoặc không tồn tại trên hệ thống EATCLEAN.
        </p>
        <Link to="/" style={{ marginTop: 8 }}>
          <Button type="primary">Về trang chủ</Button>
        </Link>
      </div>
    </CustomerLayout>
  )
}
