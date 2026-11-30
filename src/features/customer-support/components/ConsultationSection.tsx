import { useState } from 'react'
import { App as AntdApp, Button, Empty, Input, Select } from 'antd'
import { StatusChip } from '../../../shared/ui'
import { formatDateTimeVn } from '../../../shared/utils/format'

export interface ConsultationTicket {
  id: string
  ticket_code: string
  topic: string
  question: string
  status: 'OPEN' | 'ANSWERED'
  reply: string | null
  created_at: string
  replied_at: string | null
}

const STORAGE_KEY = 'eatclean_consultations_v1'

const TOPIC_OPTIONS = [
  { value: 'Tư vấn chọn gói & calo', label: 'Tư vấn chọn gói & calo' },
  { value: 'Thắc mắc thực đơn & dị ứng', label: 'Thắc mắc thực đơn & dị ứng' },
  { value: 'Hỗ trợ lịch giao & khu vực', label: 'Hỗ trợ lịch giao & khu vực' },
  { value: 'Yêu cầu khác', label: 'Yêu cầu khác' },
]

const SEED_TICKETS: ConsultationTicket[] = [
  {
    id: 'cons-001',
    ticket_code: 'TV-2611-0012',
    topic: 'Tư vấn chọn gói & calo',
    question: 'Mình cao 1m62 nặng 56kg, tập gym 3 buổi/tuần thì nên chọn gói FIT 3 hay FULL?',
    status: 'ANSWERED',
    reply:
      'Chào bạn, với mục tiêu giảm mỡ nhẹ và tập 3 buổi/tuần, gói FIT 3 (Trưa & Tối, 1.100–1.200 kcal) kết hợp bữa sáng nhẹ sẽ rất phù hợp. Nếu bạn muốn bếp lo trọn 3 bữa cả ngày có thể chọn gói FULL nhé!',
    created_at: '2026-11-28T09:15:00+07:00',
    replied_at: '2026-11-28T09:42:00+07:00',
  },
]

function loadTickets(): ConsultationTicket[] {
  if (typeof window === 'undefined') return SEED_TICKETS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return SEED_TICKETS
    const parsed = JSON.parse(raw) as ConsultationTicket[]
    return Array.isArray(parsed) ? parsed : SEED_TICKETS
  } catch {
    return SEED_TICKETS
  }
}

function saveTickets(list: ConsultationTicket[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // Ignore mock storage error
  }
}

export function ConsultationSection() {
  const { message } = AntdApp.useApp()
  const [tickets, setTickets] = useState<ConsultationTicket[]>(() => loadTickets())
  const [topic, setTopic] = useState<string>(TOPIC_OPTIONS[0].value)
  const [question, setQuestion] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = () => {
    const trimmed = question.trim()
    if (trimmed.length < 8) {
      message.warning('Vui lòng nhập nội dung câu hỏi tối thiểu 8 ký tự.')
      return
    }
    setSubmitting(true)
    window.setTimeout(() => {
      const nextTicket: ConsultationTicket = {
        id: `cons-${Date.now()}`,
        ticket_code: `TV-${String(Date.now()).slice(-6)}`,
        topic,
        question: trimmed,
        status: 'OPEN',
        reply: null,
        created_at: new Date().toISOString(),
        replied_at: null,
      }
      const updated = [nextTicket, ...tickets]
      setTickets(updated)
      saveTickets(updated)
      setQuestion('')
      setSubmitting(false)
      message.success('Đã gửi câu hỏi cho CSKH. Chúng tôi sẽ phản hồi sớm nhất!')
    }, 220)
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
              loading={submitting}
              disabled={question.trim().length < 8}
              onClick={handleSubmit}
            >
              Gửi yêu cầu tư vấn
            </Button>
          </div>
        </div>
      </section>

      {/* Submitted Consultation Tickets & Replies */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="ec-section-title">Yêu cầu đã gửi ({tickets.length})</h2>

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
      </section>
    </div>
  )
}
