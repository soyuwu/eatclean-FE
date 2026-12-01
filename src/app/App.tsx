import { Suspense, lazy } from 'react'
import { App as AntdApp, ConfigProvider, Spin } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { Route, Routes } from 'react-router'
import { AccountPage } from '../pages/AccountPage'
import { CartCustomizePage } from '../pages/CartCustomizePage'
import { CartPage } from '../pages/CartPage'
import { CheckoutPage } from '../pages/CheckoutPage'
import { FaqPage } from '../pages/FaqPage'
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage'
import { HomePage } from '../pages/HomePage'
import { LoginPage } from '../pages/LoginPage'
import { MenuPage } from '../pages/MenuPage'
import { MyOrdersPage } from '../pages/MyOrdersPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { OrderDetailPage } from '../pages/OrderDetailPage'
import { OrderPackagesPage } from '../pages/OrderPackagesPage'
import { RegisterPage } from '../pages/RegisterPage'
import { SupportPage } from '../pages/SupportPage'
import { TdeeSurveyPage } from '../pages/TdeeSurveyPage'
import { AdminRouteGuard } from '../shared/admin/AdminContext'
import { eatcleanTheme } from './theme'

const AdminPage = lazy(() =>
  import('../pages/AdminPage').then((m) => ({ default: m.AdminPage })),
)
const AdminPlanningPage = lazy(() =>
  import('../pages/AdminPlanningPage').then((m) => ({ default: m.AdminPlanningPage })),
)
const AdminProcurementPage = lazy(() =>
  import('../pages/AdminProcurementPage').then((m) => ({ default: m.AdminProcurementPage })),
)
const AdminProductionPage = lazy(() =>
  import('../pages/AdminProductionPage').then((m) => ({ default: m.AdminProductionPage })),
)
const AdminDeliveryPage = lazy(() =>
  import('../pages/AdminDeliveryPage').then((m) => ({ default: m.AdminDeliveryPage })),
)
const AdminOrdersPage = lazy(() =>
  import('../pages/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
)
const AdminSupportPage = lazy(() =>
  import('../pages/AdminSupportPage').then((m) => ({ default: m.AdminSupportPage })),
)
const AdminRefundsPage = lazy(() =>
  import('../pages/AdminRefundsPage').then((m) => ({ default: m.AdminRefundsPage })),
)
const AdminCatalogPage = lazy(() =>
  import('../pages/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage })),
)
const AdminSystemPage = lazy(() =>
  import('../pages/AdminSystemPage').then((m) => ({ default: m.AdminSystemPage })),
)

function AdminRouteFallback() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--ec-surface)',
      }}
    >
      <Spin size="large" />
    </div>
  )
}

export function App() {
  return (
    <ConfigProvider theme={eatcleanTheme} locale={viVN}>
      <AntdApp>
        <Suspense fallback={<AdminRouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/tdee" element={<TdeeSurveyPage />} />
            <Route path="/menu" element={<MenuPage />} />
            <Route path="/order" element={<OrderPackagesPage />} />
            <Route path="/faqs" element={<FaqPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/cart/customize" element={<CartCustomizePage />} />
            <Route path="/checkout/:orderCode" element={<CheckoutPage />} />
            <Route path="/orders" element={<MyOrdersPage />} />
            <Route path="/orders/:orderCode" element={<OrderDetailPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/admin" element={<AdminRouteGuard />}>
              <Route index element={<AdminPage />} />
              <Route path="planning" element={<AdminPlanningPage />} />
              <Route path="procurement" element={<AdminProcurementPage />} />
              <Route path="production" element={<AdminProductionPage />} />
              <Route path="delivery" element={<AdminDeliveryPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="support" element={<AdminSupportPage />} />
              <Route path="refunds" element={<AdminRefundsPage />} />
              <Route path="catalog" element={<AdminCatalogPage />} />
              <Route path="system" element={<AdminSystemPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AntdApp>
    </ConfigProvider>
  )
}
