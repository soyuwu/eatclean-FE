import type { ReactNode } from 'react'
import { Button, Empty, Skeleton } from 'antd'

export interface QueryStateBoundaryProps {
  isLoading: boolean
  isError: boolean
  error?: Error | null
  isEmpty?: boolean
  onRetry?: () => void
  loadingSkeleton?: ReactNode
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode
  children: ReactNode
}

export function QueryStateBoundary({
  isLoading,
  isError,
  error,
  isEmpty = false,
  onRetry,
  loadingSkeleton,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription,
  emptyAction,
  children,
}: QueryStateBoundaryProps) {
  if (isLoading) {
    if (loadingSkeleton) {
      return <>{loadingSkeleton}</>
    }
    return (
      <div className="ec-card" style={{ padding: 20 }}>
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    )
  }

  if (isError) {
    return (
      <div
        className="ec-card"
        role="alert"
        style={{
          padding: '28px 20px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: 'var(--ec-danger)',
          }}
        >
          Không thể tải dữ liệu
        </div>
        <div className="ec-meta-text" style={{ maxWidth: 420 }}>
          {error?.message || 'Đã xảy ra lỗi kết nối. Vui lòng thử lại sau ít phút.'}
        </div>
        {onRetry && (
          <Button type="default" onClick={onRetry}>
            Thử lại
          </Button>
        )}
      </div>
    )
  }

  if (isEmpty) {
    return (
      <div
        className="ec-card"
        style={{
          padding: '32px 20px',
          textAlign: 'center',
        }}
      >
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontWeight: 600, color: 'var(--ec-text-primary)' }}>
                {emptyTitle}
              </span>
              {emptyDescription && <span className="ec-meta-text">{emptyDescription}</span>}
            </div>
          }
        >
          {emptyAction}
        </Empty>
      </div>
    )
  }

  return <>{children}</>
}
