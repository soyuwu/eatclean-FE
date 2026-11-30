import { TdeeSurveyView } from '../features/tdee-survey'
import { CustomerLayout } from '../shared/layouts'

export function TdeeSurveyPage() {
  return (
    <CustomerLayout title="Khảo sát TDEE" showBack>
      <TdeeSurveyView />
    </CustomerLayout>
  )
}
