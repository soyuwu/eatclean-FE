import { App as AntdApp, Button, Form, Input } from 'antd'
import { Link, useLocation, useNavigate } from 'react-router'
import { useRegister } from '../hooks'
import type { RegisterRequest } from '../types'
import './auth-account.css'

interface RegisterFormValues extends RegisterRequest {
  confirm_password: string
}

function getSafeCustomerReturnPath(state: unknown): string {
  const raw = (state as { from?: unknown } | null)?.from
  if (
    typeof raw === 'string' &&
    raw.startsWith('/') &&
    !raw.startsWith('//') &&
    !raw.startsWith('/admin') &&
    raw !== '/login' &&
    raw !== '/register'
  ) {
    return raw
  }
  return '/account'
}

export function RegisterView() {
  const [form] = Form.useForm<RegisterFormValues>()
  const location = useLocation()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const registerMutation = useRegister()

  const handleSubmit = async (values: RegisterFormValues) => {
    try {
      const session = await registerMutation.mutateAsync({
        full_name: values.full_name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      })
      message.success(`Chào mừng ${session.user.full_name} đến với EATCLEAN`)
      navigate(getSafeCustomerReturnPath(location.state), { replace: true })
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Đăng ký chưa thành công.'
      message.error(errorMessage)
    }
  }

  return (
    <div className="ec-auth-grid">
      <aside className="ec-auth-editorial-panel">
        <div className="ec-auth-editorial-media">
          <img
            src="/images/pkg-fit3.jpg"
            alt="Suất ăn EatClean ức gà thảo mộc và khoai lang mật"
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
            BẮT ĐẦU HÀNH TRÌNH ĂN SẠCH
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
            Tạo tài khoản trong 30 giây,{' '}
            <span className="ec-serif-accent" style={{ color: '#A9E5BB' }}>
              cá nhân hóa từng bữa ăn.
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
            Sau khi đăng ký, bạn có thể lưu chỉ số cơ thể, thiết lập danh sách thực phẩm dị ứng và
            đặt lại gói yêu thích chỉ với một chạm.
          </p>
        </div>
      </aside>

      <section className="ec-auth-card">
        <div style={{ marginBottom: 24 }}>
          <h1 className="ec-page-title" style={{ marginBottom: 6 }}>
            Đăng ký tài khoản
          </h1>
          <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
            Đã có tài khoản EATCLEAN?{' '}
            <Link to="/login" state={location.state} style={{ fontWeight: 600 }}>
              Đăng nhập
            </Link>
          </p>
        </div>

        <Form<RegisterFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => void handleSubmit(values)}
          requiredMark={false}
        >
          <Form.Item
            name="full_name"
            label="Họ và tên"
            rules={[
              { required: true, message: 'Vui lòng nhập họ và tên' },
              { min: 2, message: 'Họ và tên tối thiểu 2 ký tự' },
            ]}
          >
            <Input size="large" placeholder="Nguyễn Minh Anh" autoComplete="name" />
          </Form.Item>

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
            name="phone"
            label="Số điện thoại"
            rules={[
              { required: true, message: 'Vui lòng nhập số điện thoại' },
              {
                pattern: /^0\d{9,10}$/,
                message: 'Số điện thoại cần bắt đầu bằng 0 và gồm 10–11 chữ số',
              },
            ]}
          >
            <Input
              size="large"
              className="tabular-nums"
              placeholder="0901234567"
              autoComplete="tel"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="Mật khẩu"
            rules={[
              { required: true, message: 'Vui lòng nhập mật khẩu' },
              { min: 8, message: 'Mật khẩu tối thiểu 8 ký tự' },
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
            />
          </Form.Item>

          <Form.Item
            name="confirm_password"
            label="Xác nhận mật khẩu"
            dependencies={['password']}
            rules={[
              { required: true, message: 'Vui lòng nhập lại mật khẩu' },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve()
                  }
                  return Promise.reject(new Error('Mật khẩu xác nhận chưa khớp'))
                },
              }),
            ]}
          >
            <Input.Password
              size="large"
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={registerMutation.isPending}
          >
            Tạo tài khoản
          </Button>
        </Form>
      </section>
    </div>
  )
}
