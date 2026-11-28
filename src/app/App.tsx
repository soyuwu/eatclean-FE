import { Route, Routes } from 'react-router'
import { AdminPage } from '../pages/AdminPage'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'

export function App() {
  return (
    <main style={{ maxWidth: 960, margin: '3rem auto', padding: '0 1rem', fontFamily: 'system-ui' }}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </main>
  )
}
