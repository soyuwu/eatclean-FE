import { AdminOrdersView } from '../features/admin-cskh-refund'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminOrdersPage() {
  const { searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="CSKH / Đơn hàng">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Quản lý đơn hàng</h1>
        <AdminOrdersView searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
