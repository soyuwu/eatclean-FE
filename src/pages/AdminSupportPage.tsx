import { AdminSupportQueueView } from '../features/admin-cskh-refund'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminSupportPage() {
  const { searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="CSKH / Hàng đợi hỗ trợ & Khiếu nại">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Hàng đợi hỗ trợ &amp; Khiếu nại</h1>
        <AdminSupportQueueView searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
