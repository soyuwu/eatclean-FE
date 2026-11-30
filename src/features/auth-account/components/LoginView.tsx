import { App as AntdApp, Button, Form, Input } from 'antd'
import { Link, useNavigate } from 'react-router'
import { getDefaultAdminRoute } from '../../../shared/admin/AdminContext'
import { isMockEnabled } from '../../../shared/api/client'
import { StatusChip } from '../../../shared/ui'
import { useDemoAccountPresets, useLogin } from '../hooks'
import type { DemoAccountPreset, LoginRequest } from '../types'
import './auth-account.css'

export function LoginView() {
  const [form] = Form.useForm<LoginRequest>()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const loginMutation = useLogin()
  const demoPresets = useDemoAccountPresets()

  const handleSubmit = async (values: LoginRequest) => {
    try {
      const session = await loginMutation.mutateAsync(values)
      message.success(`Xin chào ${session.user.full_name} (${session.role.name})`)
      navigate(
        session.role.code === 'CUSTOMER' ? '/account' : getDefaultAdminRoute(session.role.code),
      )
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Đăng nhập không thành công.'
      message.error(errorMessage)
    }
  }

  const handleQuickDemoLogin = async (preset: DemoAccountPreset) => {
    form.setFieldsValue({ email: preset.email, password: preset.password })
    try {
      const session = await loginMutation.mutateAsync({
        email: preset.email,
        password: preset.password,
      })
      message.success(`Đã đăng nhập nhanh vai trò ${session.role.name}`)
      navigate(preset.redirect_to)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Đăng nhập không thành công.'
      message.error(errorMessage)
    }
  }

  return (
    <div className="ec-auth-grid">
      <aside className="ec-auth-editorial-panel">
        <div className="ec-auth-editorial-media">
          <img
            src="/images/hero-meal.jpg"
            alt="Suất ăn EatClean chuẩn dinh dưỡng nấu mới mỗi ngày"
          />
        </div>
        <div className="ec-auth-editorial-content">
          <span
            style={{
              fontFamily: 'var(--ec-font-numeric)',
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#A9E5BB',
            }}
          >
            EATCLEAN TP.HCM · GÓI 5 NGÀY
          </span>
          <h2
            style={{
              margin: 0,
              fontSize: 28,
              lineHeight: 1.2,
              fontWeight: 700,
              color: 'var(--ec-cream-ink)',
            }}
          >
            Quản lý thực đơn và lịch giao{' '}
            <span className="ec-serif-accent" style={{ color: '#A9E5BB' }}>
              trọn vẹn trong một nơi.
            </span>
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: '22px',
              color: 'var(--ec-cream-muted)',
            }}
          >
            Lưu hồ sơ dinh dưỡng TDEE, sổ địa chỉ giao hàng tại TP.HCM và theo dõi trạng thái từng
            túi ăn giao sáng 06:00 – 08:00.
          </p>
        </div>
      </aside>

      <section className="ec-auth-card">
        <div style={{ marginBottom: 24 }}>
          <h1 className="ec-page-title" style={{ marginBottom: 6 }}>
            Đăng nhập
          </h1>
          <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
            Chưa có tài khoản?{' '}
            <Link to="/register" style={{ fontWeight: 600 }}>
              Đăng ký ngay
            </Link>
          </p>
        </div>

        <Form<LoginRequest>
          form={form}
          layout="vertical"
          onFinish={(values) => void handleSubmit(values)}
          requiredMark={false}
        >
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email chưa đúng định dạng' },
            ]}
          >
            <Input size="large" placeholder="ban@example.com" autoComplete="email" />
          </Form.Item>

          <Form.Item
            name="password"
            label={
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>Mật khẩu</span>
                <Link to="/forgot-password" style={{ fontSize: 12, fontWeight: 600 }}>
                  Quên mật khẩu?
                </Link>
              </div>
            }
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu' },
              { min: 6, message: 'Mật khẩu tối thiểu 6 ký tự' },
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Nhập mật khẩu"
              autoComplete="current-password"
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={loginMutation.isPending}
          >
            Đăng nhập
          </Button>
        </Form>

        {isMockEnabled() && demoPresets.length > 0 && (
          <div
            style={{
              marginTop: 28,
              paddingTop: 20,
              borderTop: '1px solid var(--ec-storefront-border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
                Chọn nhanh tài khoản demo (6 vai trò RBAC)
              </span>
              <StatusChip label="Môi trường thử nghiệm" tone="brand" />
            </div>

            <div className="ec-demo-roles-grid">
              {demoPresets.map((preset) => (
                <button
                  key={preset.role_code}
                  type="button"
                  className="ec-demo-role-btn"
                  disabled={loginMutation.isPending}
                  onClick={() => void handleQuickDemoLogin(preset)}
                >
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{preset.role_name}</span>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: 'var(--ec-primary)',
                      }}
                    >
                      {preset.role_code}
                    </span>
                  </div>
                  <span className="ec-meta-text" style={{ fontSize: 11 }}>
                    {preset.email}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
