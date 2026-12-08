import { MealCatalogView } from '../features/meal-catalog'
import { CustomerLayout } from '../shared/layouts'

export function OrderPackagesPage() {
  return (
    <CustomerLayout title="Đặt gói ăn 5 ngày">
      <MealCatalogView />
    </CustomerLayout>
  )
}
