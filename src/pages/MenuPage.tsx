import { WeeklyMenuTableView } from '../features/meal-catalog'
import { CustomerLayout } from '../shared/layouts'

export function MenuPage() {
  return (
    <CustomerLayout title="Thực đơn tuần">
      <WeeklyMenuTableView />
    </CustomerLayout>
  )
}
