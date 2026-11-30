import { AdminCatalogView } from '../features/admin-catalog-system'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminCatalogPage() {
  const { searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Cấu hình / Gói, Thực đơn & Công thức">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Gói ăn, Thực đơn &amp; Công thức</h1>
        <AdminCatalogView searchKeyword={searchKeyword} />
      </div>
    </AdminLayout>
  )
}
