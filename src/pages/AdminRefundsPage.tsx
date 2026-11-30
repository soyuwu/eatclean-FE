import { AdminRefundApprovalView } from '../features/admin-cskh-refund'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminRefundsPage() {
  const { searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="CSKH / Duyệt hoàn tiền">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Duyệt hoàn tiền</h1>
        <AdminRefundApprovalView searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
