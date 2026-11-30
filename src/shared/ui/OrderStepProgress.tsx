import { Link } from 'react-router'

export interface OrderStepProgressProps {
  currentStep: 1 | 2 | 3 | 4
}

const STEPS: { step: 1 | 2 | 3 | 4; label: string; to?: string }[] = [
  { step: 1, label: 'Chọn gói', to: '/order' },
  { step: 2, label: 'Chỉnh sửa món', to: '/cart/customize' },
  { step: 3, label: 'Thanh toán' },
  { step: 4, label: 'Xác nhận' },
]

export function OrderStepProgress({ currentStep }: OrderStepProgressProps) {
  return (
    <nav className="ec-order-steps" aria-label="Tiến trình đặt gói">
      {STEPS.map((item) => {
        const isDone = item.step < currentStep
        const isActive = item.step === currentStep
        const className = `ec-order-step-item${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}`

        const content = (
          <>
            <span className="ec-order-step-badge tabular-nums">{isDone ? '✓' : item.step}</span>
            <span className="ec-order-step-label">{item.label}</span>
          </>
        )

        if (isDone && item.to) {
          return (
            <Link key={item.step} to={item.to} className={className}>
              {content}
            </Link>
          )
        }

        return (
          <div
            key={item.step}
            className={className}
            aria-current={isActive ? 'step' : undefined}
          >
            {content}
          </div>
        )
      })}
    </nav>
  )
}
