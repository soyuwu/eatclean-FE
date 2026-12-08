import { AdminProductionPackingView } from '../features/admin-production-packing'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminProductionPage() {
  const { deliveryDate, searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Vận hành / Sản xuất & Đóng gói">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Sản xuất &amp; Đóng gói</h1>
        <AdminProductionPackingView
          deliveryDate={deliveryDate}
          searchKeyword={searchKeyword}
        />
      </div>
    </AdminLayout>
  )
}
