import { useEffect, useState } from 'react'
import { Button, Skeleton, Tabs } from 'antd'
import { Link, useSearchParams } from 'react-router'
import { useAuthSession } from '../../auth-account'
import { ComplaintFormSection } from './ComplaintFormSection'
import { ConsultationSection } from './ConsultationSection'
import { SupportRefundListSection } from './SupportRefundListSection'
import './customer-support.css'

type SupportTabKey = 'complaint' | 'consultation'

export function CustomerSupportView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const complaintParam = searchParams.get('complaint')
  const refundDeliveryParam = searchParams.get('refundDelivery')
  const sessionQuery = useAuthSession()
  const session = sessionQuery.data ?? null

  const [activeTab, setActiveTab] = useState<SupportTabKey>('complaint')
  const [showComplaintForm, setShowComplaintForm] = useState<boolean>(Boolean(complaintParam))

  useEffect(() => {
    if (complaintParam) {
      setActiveTab('complaint')
      setShowComplaintForm(true)
    }
  }, [complaintParam])

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Clean Header + Compact Direct Contact */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 className="ec-page-title" style={{ marginBottom: 4 }}>
            Hỗ trợ khách hàng
          </h1>
          <p className="ec-meta-text" style={{ margin: 0, fontSize: 13.5 }}>
            Gửi khiếu nại hoàn tiền hoặc đặt câu hỏi tư vấn trực tiếp với đội ngũ CSKH.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            className="ec-meta-text tabular-nums"
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              backgroundColor: '#eef6f0',
              color: 'var(--ec-primary)',
              fontWeight: 600,
            }}
          >
            Hotline: 1900 6868
          </span>
          <Link to="/faqs">
            <Button type="default" size="middle">
              Xem FAQs
            </Button>
          </Link>
        </div>
      </div>

      {/* Streamlined 2-Tab CSKH View: Khiếu nại & Hoàn tiền | Yêu cầu / Tư vấn */}
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as SupportTabKey)}
        size="large"
        items={[
          {
            key: 'complaint',
            label: 'Khiếu nại & Hoàn tiền',
            children: sessionQuery.isLoading ? (
              <div className="ec-support-card">
                <Skeleton active paragraph={{ rows: 4 }} />
              </div>
            ) : !session ? (
              <section
                className="ec-support-card"
                style={{ padding: '36px 24px', textAlign: 'center', alignItems: 'center' }}
              >
                <h2 className="ec-section-title">Đăng nhập để gửi khiếu nại &amp; theo dõi hoàn tiền</h2>
                <p className="ec-meta-text" style={{ margin: 0, maxWidth: 460 }}>
                  Thông tin đơn hàng và tài khoản nhận hoàn tiền được bảo mật theo từng tài khoản khách
                  hàng. Vui lòng đăng nhập để tiếp tục.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Link
                    to="/login"
                    state={{ from: `${window.location.pathname}${window.location.search}` }}
                  >
                    <Button type="primary" size="large">
                      Đăng nhập ngay
                    </Button>
                  </Link>
                  <Link
                    to="/register"
                    state={{ from: `${window.location.pathname}${window.location.search}` }}
                  >
                    <Button size="large">Đăng ký tài khoản</Button>
                  </Link>
                </div>
              </section>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: 14, color: 'var(--ec-text-secondary)' }}>
                    Món ăn bị thiếu, sai món hoặc chất lượng chưa đạt? Gửi khiếu nại trong 5 ngày
                    để được hoàn tiền.
                  </span>
                  <Button
                    type={showComplaintForm ? 'default' : 'primary'}
                    onClick={() => setShowComplaintForm((prev) => !prev)}
                  >
                    {showComplaintForm ? 'Ẩn biểu mẫu khiếu nại' : '+ Tạo khiếu nại mới'}
                  </Button>
                </div>

                {showComplaintForm && (
                  <ComplaintFormSection
                    initialDeliveryCode={complaintParam}
                    onSubmittedSuccess={() => {
                      setSearchParams({})
                      setShowComplaintForm(false)
                    }}
                  />
                )}

                <SupportRefundListSection targetDeliveryId={refundDeliveryParam} />
              </div>
            ),
          },
          {
            key: 'consultation',
            label: 'Yêu cầu / Tư vấn',
            children: <ConsultationSection />,
          },
        ]}
      />
    </div>
  )
}
