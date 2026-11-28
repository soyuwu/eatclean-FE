import { useQuery } from '@tanstack/react-query'
import { Button, Space } from 'antd'
import { Link } from 'react-router'
import { checkHealth } from '../shared/api/health'

export function AdminPage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => checkHealth(signal),
    enabled: false,
    retry: false,
  })
  return (
    <>
      <h1>Vận hành EATCLEAN</h1>
      <Space direction="vertical">
        <Button loading={health.isFetching} onClick={() => void health.refetch()}>
          Kiểm tra kết nối API
        </Button>
        <span role="status">
          {health.isError ? health.error.message : health.data && 'Đã kết nối API.'}
        </span>
        <Link to="/">Trang chủ</Link>
      </Space>
    </>
  )
}
