import { AdminPlanningBomView } from '../features/admin-planning-bom'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminPlanningPage() {
  const { deliveryDate, searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Vận hành / Kế hoạch ngày giao">
      <AdminPlanningBomView deliveryDate={deliveryDate} searchKeyword={searchKeyword} />
    </AdminLayout>
  )
}
