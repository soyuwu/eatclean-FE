import { AdminSystemView } from '../features/admin-catalog-system'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminSystemPage() {
  const { searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Cấu hình / Hệ thống & Phân quyền">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Hệ thống &amp; Phân quyền</h1>
        <AdminSystemView searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
