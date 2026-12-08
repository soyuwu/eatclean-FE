import { AdminProcurementInventoryView } from '../features/admin-procurement-inventory'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminProcurementPage() {
  const { deliveryDate, searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Vận hành / Mua hàng & Kho">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Mua hàng &amp; Kho nguyên liệu</h1>
        <AdminProcurementInventoryView
          deliveryDate={deliveryDate}
          searchKeyword={searchKeyword}
        />
      </div>
    </AdminLayout>
  )
}
