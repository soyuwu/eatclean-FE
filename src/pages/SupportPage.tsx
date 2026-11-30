import { CustomerSupportView } from '../features/customer-support'
import { CustomerLayout } from '../shared/layouts'

export function SupportPage() {
  return (
    <CustomerLayout title="Hỗ trợ & Hoàn tiền">
      <CustomerSupportView />
    </CustomerLayout>
  )
}
