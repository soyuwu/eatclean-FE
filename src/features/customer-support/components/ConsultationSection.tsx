import { useState } from 'react'
import { App as AntdApp, Button, Empty, Input, Select, Skeleton } from 'antd'
import { Link } from 'react-router'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn } from '../../../shared/utils/format'
import { useAuthSession } from '../../auth-account'
import { useConsultations, useCreateConsultation } from '../hooks'
import type { ConsultationTicket } from '../types'

export type { ConsultationTicket }

const TOPIC_OPTIONS = [
  { value: 'Tư vấn chọn gói & calo', label: 'Tư vấn chọn gói & calo' },
  { value: 'Thắc mắc thực đơn & dị ứng', label: 'Thắc mắc thực đơn & dị ứng' },
  { value: 'Hỗ trợ lịch giao & khu vực', label: 'Hỗ trợ lịch giao & khu vực' },
  { value: 'Yêu cầu khác', label: 'Yêu cầu khác' },
]

export function ConsultationSection() {
  const { message } = AntdApp.useApp()
  const sessionQuery = useAuthSession()
  const session = sessionQuery.data ?? null
  const consultationsQuery = useConsultations(Boolean(session))
  const createMutation = useCreateConsultation()

  const tickets = consultationsQuery.data ?? []
  const [topic, setTopic] = useState<string>(TOPIC_OPTIONS[0].value)
  const [question, setQuestion] = useState('')

  const handleSubmit = async () => {
    const trimmed = question.trim()
    if (trimmed.length < 8) {
      message.warning('Vui lòng nhập nội dung câu hỏi tối thiểu 8 ký tự.')
      return
    }
    try {
      await createMutation.mutateAsync({ topic, question: trimmed })
      setQuestion('')
      message.success('Đã gửi câu hỏi cho CSKH. Chúng tôi sẽ phản hồi sớm nhất!')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi câu hỏi tư vấn')
    }
  }

  if (sessionQuery.isLoading) {
    return (
      <div className="ec-support-card">
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    )
  }

  if (!session) {
    return (
      <section
        className="ec-support-card"
        style={{ padding: '36px 24px', textAlign: 'center', alignItems: 'center' }}
      >
        <h2 className="ec-section-title">Đăng nhập để gửi câu hỏi &amp; nhận phản hồi từ CSKH</h2>
        <p className="ec-meta-text" style={{ margin: 0, maxWidth: 460 }}>
          Lịch sử trao đổi tư vấn được bảo mật riêng theo từng tài khoản khách hàng. Vui lòng đăng
          nhập để gửi câu hỏi mới hoặc xem phản hồi.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/login" state={{ from: '/support' }}>
            <Button type="primary" size="large">
              Đăng nhập ngay
            </Button>
          </Link>
          <Link to="/register" state={{ from: '/support' }}>
            <Button size="large">Đăng ký tài khoản</Button>
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Clean Consultation Input Card */}
      <section className="ec-support-card">
        <h2 className="ec-section-title">Gửi câu hỏi / Yêu cầu tư vấn</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Select
            size="large"
            value={topic}
            onChange={(val: string) => setTopic(val)}
            options={TOPIC_OPTIONS}
            style={{ maxWidth: 340 }}
          />

          <Input.TextArea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Nhập câu hỏi về gói ăn, chế độ dị ứng, lịch giao hàng hoặc yêu cầu cần CSKH hỗ trợ..."
            maxLength={500}
            showCount
          />

          <div>
            <Button
              type="primary"
              size="large"
              loading={createMutation.isPending}
              disabled={question.trim().length < 8}
              onClick={() => void handleSubmit()}
            >
              Gửi yêu cầu tư vấn
            </Button>
          </div>
        </div>
      </section>

      {/* Submitted Consultation Tickets & Replies (via TanStack Query) */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="ec-section-title">Yêu cầu đã gửi ({tickets.length})</h2>

        <QueryStateBoundary
          isLoading={consultationsQuery.isLoading}
          isError={consultationsQuery.isError}
          error={consultationsQuery.error}
          onRetry={() => void consultationsQuery.refetch()}
          isEmpty={false}
          loadingSkeleton={
            <div className="ec-support-card">
              <Skeleton active paragraph={{ rows: 3 }} />
            </div>
          }
        >
          {tickets.length === 0 ? (
            <div className="ec-support-card" style={{ padding: '28px 20px', textAlign: 'center' }}>
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Bạn chưa có câu hỏi tư vấn nào."
              />
            </div>
          ) : (
            tickets.map((ticket) => (
              <article key={ticket.id} className="ec-support-card" style={{ gap: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong className="tabular-nums" style={{ fontSize: 14 }}>
                      {ticket.ticket_code}
                    </strong>
                    <StatusChip label={ticket.topic} tone="neutral" />
                    <StatusChip
                      label={ticket.status === 'ANSWERED' ? 'Đã phản hồi' : 'Chờ CSKH phản hồi'}
                      tone={ticket.status === 'ANSWERED' ? 'success' : 'orange'}
                    />
                  </div>
                  <span className="ec-meta-text tabular-nums">
                    {formatDateTimeVn(ticket.created_at)}
                  </span>
                </div>

                <div style={{ fontSize: 14, color: 'var(--ec-text-primary)', lineHeight: '22px' }}>
                  {ticket.question}
                </div>

                {ticket.reply && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 10,
                      backgroundColor: '#eef6f0',
                      border: '1px solid #cce3d4',
                      fontSize: 13.5,
                      lineHeight: '21px',
                      color: 'var(--ec-text-variant)',
                    }}
                  >
                    <div style={{ fontWeight: 700, color: 'var(--ec-primary)', marginBottom: 4 }}>
                      Phản hồi từ CSKH EATCLEAN
                      {ticket.replied_at ? ` · ${formatDateTimeVn(ticket.replied_at)}` : ''}
                    </div>
                    {ticket.reply}
                  </div>
                )}
              </article>
            ))
          )}
        </QueryStateBoundary>
      </section>
    </div>
  )
}
