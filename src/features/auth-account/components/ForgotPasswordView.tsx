import { useState } from 'react'
import { App as AntdApp, Button, Form, Input } from 'antd'
import { Link } from 'react-router'
import { StatusChip } from '../../../shared/ui'
import { useForgotPassword } from '../hooks'
import type { ForgotPasswordRequest } from '../types'
import './auth-account.css'

export function ForgotPasswordView() {
  const [form] = Form.useForm<ForgotPasswordRequest>()
  const [sentEmail, setSentEmail] = useState<string | null>(null)
  const { message } = AntdApp.useApp()
  const forgotMutation = useForgotPassword()

  const handleSubmit = async (values: ForgotPasswordRequest) => {
    try {
      const result = await forgotMutation.mutateAsync(values)
      setSentEmail(result.email)
      message.success('Đã gửi hướng dẫn đặt lại mật khẩu')
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Không thể gửi yêu cầu.'
      message.error(errorMessage)
    }
  }

  return (
    <div style={{ maxWidth: 500, margin: '24px auto' }}>
      <section className="ec-auth-card">
        <div style={{ marginBottom: 20 }}>
          <h1 className="ec-page-title" style={{ marginBottom: 8 }}>
            Quên mật khẩu
          </h1>
          <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
            Nhập địa chỉ email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu cho bạn.
          </p>
        </div>

        {sentEmail ? (
          <div
            style={{
              padding: 20,
              borderRadius: 'var(--ec-radius-lg)',
              backgroundColor: 'var(--ec-primary-soft)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div>
              <StatusChip label="Đã gửi yêu cầu" tone="success" />
            </div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ec-text-primary)' }}>
              Hướng dẫn đặt lại mật khẩu đã được gửi tới{' '}
              <strong className="tabular-nums">{sentEmail}</strong>. Vui lòng kiểm tra hộp thư đến
              hoặc thư mục spam.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <Link to="/login">
                <Button type="primary">Quay về đăng nhập</Button>
              </Link>
              <Button type="default" onClick={() => setSentEmail(null)}>
                Gửi lại bằng email khác
              </Button>
            </div>
          </div>
        ) : (
          <Form<ForgotPasswordRequest>
            form={form}
            layout="vertical"
            onFinish={(values) => void handleSubmit(values)}
            requiredMark={false}
          >
            <Form.Item
              name="email"
              label="Email tài khoản"
              rules={[
                { required: true, message: 'Vui lòng nhập email' },
                { type: 'email', message: 'Email chưa đúng định dạng' },
              ]}
            >
              <Input size="large" placeholder="ban@example.com" autoComplete="email" />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={forgotMutation.isPending}
            >
              Gửi liên kết đặt lại mật khẩu
            </Button>

            <div style={{ marginTop: 16, textAlign: 'center' }}>
              <Link to="/login" style={{ fontSize: 13, fontWeight: 600 }}>
                Quay lại trang đăng nhập
              </Link>
            </div>
          </Form>
        )}
      </section>
    </div>
  )
}
