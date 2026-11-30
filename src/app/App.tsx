import { App as AntdApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { Route, Routes } from 'react-router'
import { AccountPage } from '../pages/AccountPage'
import { AdminCatalogPage } from '../pages/AdminCatalogPage'
import { AdminDeliveryPage } from '../pages/AdminDeliveryPage'
import { AdminOrdersPage } from '../pages/AdminOrdersPage'
import { AdminPage } from '../pages/AdminPage'
import { AdminPlanningPage } from '../pages/AdminPlanningPage'
import { AdminProcurementPage } from '../pages/AdminProcurementPage'
import { AdminProductionPage } from '../pages/AdminProductionPage'
import { AdminRefundsPage } from '../pages/AdminRefundsPage'
import { AdminSupportPage } from '../pages/AdminSupportPage'
import { AdminSystemPage } from '../pages/AdminSystemPage'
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

export function App() {
  return (
    <ConfigProvider theme={eatcleanTheme} locale={viVN}>
      <AntdApp>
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
      </AntdApp>
    </ConfigProvider>
  )
}
