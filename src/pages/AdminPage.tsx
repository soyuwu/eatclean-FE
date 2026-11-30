import { useQuery } from '@tanstack/react-query'
import { Button } from 'antd'
import { AdminDashboardView } from '../features/admin-dashboard'
import { useAdminContext } from '../shared/admin/AdminContext'
import { isMockEnabled } from '../shared/api/client'
import { checkHealth } from '../shared/api/health'
import { AdminLayout } from '../shared/layouts'
import { StatusChip } from '../shared/ui'

export function AdminPage() {
  const { deliveryDate, searchKeyword } = useAdminContext()

  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => checkHealth(signal),
    enabled: false,
    retry: false,
  })

  const mockActive = isMockEnabled()

  return (
    <AdminLayout breadcrumb="Vận hành / Dashboard">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <h1 className="ec-page-title">Dashboard vận hành</h1>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <StatusChip
              label={mockActive ? 'Dữ liệu mẫu' : 'API Live'}
              tone={mockActive ? 'info' : 'success'}
            />
            <Button
              size="small"
              type="default"
              loading={health.isFetching}
              onClick={() => void health.refetch()}
            >
              Kiểm tra API
            </Button>
            <span role="status" style={{ display: 'inline-flex', alignItems: 'center' }}>
              {health.isError && <StatusChip label={health.error.message} tone="danger" />}
              {health.data && <StatusChip label="Kết nối ổn định" tone="success" />}
            </span>
          </div>
        </div>

        <AdminDashboardView deliveryDate={deliveryDate} searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
