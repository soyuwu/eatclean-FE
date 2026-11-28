import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <>
      <h1>Không tìm thấy trang</h1>
      <Link to="/">Trang chủ</Link>
    </>
  )
}
