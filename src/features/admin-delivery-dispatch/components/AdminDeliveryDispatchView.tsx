import { useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Drawer,
  Empty,
  Input,
  Modal,
  Skeleton,
  Switch,
  Table,
  Tabs,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { isMockEnabled } from '../../../shared/api/client'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn, formatDateVn, formatShortCode } from '../../../shared/utils/format'
import { useDeliveryZones } from '../../auth-account/hooks'
import { useCatalogSystemData, useToggleZoneActive } from '../../admin-catalog-system/hooks'
import type { AdminDeliveryZoneItem } from '../../admin-catalog-system/types'
import { getWebhookEventBlockReason } from '../api'
import {
  useDeliveryDispatch,
  useRetryBookShipment,
  useSimulateCarrierWebhook,
} from '../hooks'
import type { DispatchDeliveryRecord, SimulatedWebhookEvent } from '../types'
import './admin-delivery.css'

export interface AdminDeliveryDispatchViewProps {
  deliveryDate: string
  searchKeyword?: string
}

const SIMULATED_WEBHOOK_BUTTONS: {
  event: SimulatedWebhookEvent
  label: string
  danger?: boolean
}[] = [
  { event: 'PICKED_UP', label: 'Tài xế đã lấy hàng' },
  { event: 'DELIVERED', label: 'Giao thành công' },
  { event: 'FAILED', label: 'Giao thất bại', danger: true },
  { event: 'CANCELLED', label: 'Hãng hủy chuyến', danger: true },
]

const EVENT_STATUS_LABEL: Record<string, string> = {
  BOOKED: 'Đã đặt chuyến',
  ASSIGNING: 'Đang tìm tài xế',
  ACCEPTED: 'Tài xế đã nhận',
  PICKED_UP: 'Tài xế đã lấy hàng',
  IN_TRANSIT: 'Đang vận chuyển',
  DELIVERED: 'Giao thành công',
  FAILED: 'Giao thất bại',
  CANCELLED: 'Hãng hủy chuyến',
}

export function AdminDeliveryDispatchView({
  deliveryDate,
  searchKeyword = '',
}: AdminDeliveryDispatchViewProps) {
  const { message } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const isAdmin = hasRole('ADMIN')
  const isWarehouse = hasRole('WAREHOUSE')

  const query = useDeliveryDispatch(deliveryDate)
  const retryBookMutation = useRetryBookShipment(deliveryDate)
  const simulateWebhookMutation = useSimulateCarrierWebhook(deliveryDate)

  const catalogQuery = useCatalogSystemData(isAdmin)
  const publicZonesQuery = useDeliveryZones()
  const toggleZoneMutation = useToggleZoneActive()

  const records = query.data?.records ?? []
  const zones = isAdmin
    ? (catalogQuery.data?.delivery_zones ?? [])
    : (publicZonesQuery.data ?? [])
  const mockMode = isMockEnabled()

  const [webhookDrawerRec, setWebhookDrawerRec] = useState<DispatchDeliveryRecord | null>(null)
  const [reprintA6Rec, setReprintA6Rec] = useState<DispatchDeliveryRecord | null>(null)
  const [scanModalOpen, setScanModalOpen] = useState(false)
  const [scanInput, setScanInput] = useState('')

  const q = searchKeyword.trim().toLowerCase()
  const filteredRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          !q ||
          r.delivery_code.toLowerCase().includes(q) ||
          r.order_code.toLowerCase().includes(q) ||
          r.ship_to_name.toLowerCase().includes(q) ||
          r.ship_to_phone.includes(q) ||
          (r.tracking_code?.toLowerCase().includes(q) ?? false) ||
          r.zone_name.toLowerCase().includes(q),
      ),
    [records, q],
  )

  const filteredZones = useMemo(
    () =>
      zones.filter(
        (z) =>
          !q ||
          z.name.toLowerCase().includes(q) ||
          z.district.toLowerCase().includes(q),
      ),
    [zones, q],
  )

  const counts = useMemo(
    () => ({
      packed: records.filter((r) => r.delivery_status === 'PACKED').length,
      out: records.filter((r) => r.delivery_status === 'OUT_FOR_DELIVERY').length,
      delivered: records.filter((r) => r.delivery_status === 'DELIVERED').length,
      failed: records.filter((r) => r.delivery_status === 'FAILED').length,
      apiErrors: records.filter((r) => r.api_retry_count >= 3 && !r.tracking_code),
    }),
    [records],
  )

  const readyToHandover = useMemo(
    () => records.filter((r) => r.delivery_status === 'PACKED' && Boolean(r.tracking_code)),
    [records],
  )

  const liveDrawerRec = useMemo(
    () =>
      webhookDrawerRec
        ? records.find((r) => r.order_delivery_id === webhookDrawerRec.order_delivery_id) ??
          webhookDrawerRec
        : null,
    [records, webhookDrawerRec],
  )

  const handleRetryBook = async (rec: DispatchDeliveryRecord) => {
    try {
      await retryBookMutation.mutateAsync(rec.order_delivery_id)
      message.success(
        `Đã đặt lại vận đơn thành công cho ${formatShortCode(rec.delivery_code)} và mở khóa in phiếu A6.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể đặt lại vận đơn')
    }
  }

  const handleSimulate = async (order_delivery_id: string, event: SimulatedWebhookEvent) => {
    try {
      const msg = await simulateWebhookMutation.mutateAsync({ order_delivery_id, event })
      message.success(msg)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái giao hàng')
    }
  }

  const handleToggleZone = async (zone: AdminDeliveryZoneItem) => {
    try {
      await toggleZoneMutation.mutateAsync(zone.id)
      message.success(`Đã cập nhật khu vực ${zone.district}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật khu vực giao hàng')
    }
  }

  const handleScanHandover = async () => {
    const code = scanInput.trim().toUpperCase()
    if (!code) {
      message.warning('Vui lòng nhập hoặc quét mã lần giao / mã vận đơn.')
      return
    }
    const matched = records.find(
      (r) =>
        r.delivery_code.toUpperCase() === code ||
        (r.tracking_code && r.tracking_code.toUpperCase() === code),
    )
    if (!matched) {
      message.error(`Không tìm thấy túi hàng khớp mã "${code}".`)
      return
    }
    if (matched.delivery_status !== 'PACKED' || !matched.tracking_code) {
      message.error(
        `Chặn bàn giao: Túi ${formatShortCode(matched.delivery_code)} chưa ở trạng thái sẵn sàng bàn giao.`,
      )
      return
    }
    await handleSimulate(matched.order_delivery_id, 'PICKED_UP')
    setScanInput('')
    setScanModalOpen(false)
  }

  const columns: ColumnsType<DispatchDeliveryRecord> = [
    {
      title: 'Lần giao & Kệ lạnh',
      key: 'delivery',
      render: (_, r) => (
        <div>
          <strong className="tabular-nums" title={r.delivery_code}>
            {formatShortCode(r.delivery_code)}
          </strong>
          <div className="ec-meta-text">
            {r.zone_name} · {r.cold_storage_slot_code ?? 'Chưa xếp kệ'}
          </div>
        </div>
      ),
    },
    {
      title: 'Khách hàng',
      key: 'customer',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.ship_to_name}</div>
          <div className="ec-meta-text tabular-nums">{r.ship_to_phone}</div>
        </div>
      ),
    },
    {
      title: 'Vận đơn 3PL',
      key: 'shipment',
      align: 'center',
      render: (_, r) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          {r.tracking_code ? (
            <>
              <div className="tabular-nums" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                {r.carrier_name} · {r.tracking_code}
              </div>
              {r.rebooked_from_tracking_code && (
                <div style={{ fontSize: 11, color: 'var(--ec-secondary)' }}>
                  Đặt lại từ {r.rebooked_from_tracking_code} (cần in lại A6)
                </div>
              )}
            </>
          ) : (
            <StatusChip
              label={
                r.api_retry_count > 0
                  ? `Lỗi API đặt chuyến (${r.api_retry_count}/3)`
                  : 'Chưa đặt chuyến 3PL'
              }
              tone="danger"
            />
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      align: 'center',
      width: 195,
      render: (_, r) => {
        const showCarrierSubChip =
          r.delivery_status === 'PACKED' &&
          (r.shipment_status === 'ACCEPTED' || r.shipment_status === 'BOOKED')

        return (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <StatusChip status={r.delivery_status} />
            {showCarrierSubChip && r.shipment_status && (
              <span className="ec-meta-text">
                {r.shipment_status === 'ACCEPTED'
                  ? `3PL: Tài xế ${r.carrier_name} đã nhận`
                  : `3PL: Đã đặt chuyến ${r.carrier_name}`}
              </span>
            )}
            {r.delivery_status === 'OUT_FOR_DELIVERY' && (
              <span className="ec-meta-text">Tài xế {r.carrier_name} đang giao</span>
            )}
            {r.delivery_status === 'FAILED' && (
              <span className="ec-meta-text" style={{ color: 'var(--ec-danger)' }}>
                Không liên hệ được khách
              </span>
            )}
          </div>
        )
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 265,
      render: (_, r) => {
        const isRetryingRow =
          retryBookMutation.isPending && retryBookMutation.variables === r.order_delivery_id
        const isHandingOverRow =
          simulateWebhookMutation.isPending &&
          simulateWebhookMutation.variables?.order_delivery_id === r.order_delivery_id &&
          simulateWebhookMutation.variables?.event === 'PICKED_UP'

        return (
          <div
            style={{
              display: 'inline-flex',
              gap: 6,
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {r.rebooked_from_tracking_code && (
              <Tooltip
                title={!isWarehouse ? 'Chỉ nhân viên Kho mới được in lại phiếu A6' : undefined}
              >
                <span>
                  <Button
                    size="small"
                    type="default"
                    disabled={!isWarehouse}
                    onClick={() => setReprintA6Rec(r)}
                  >
                    In lại A6
                  </Button>
                </span>
              </Tooltip>
            )}
            {!r.tracking_code && (
              <Tooltip
                title={!isAdmin ? 'Chỉ Quản trị viên mới được xử lý đặt lại chuyến lỗi API' : undefined}
              >
                <span>
                  <Button
                    size="small"
                    type="default"
                    disabled={!isAdmin}
                    loading={isRetryingRow}
                    onClick={() => void handleRetryBook(r)}
                  >
                    Đặt lại chuyến
                  </Button>
                </span>
              </Tooltip>
            )}
            {r.delivery_status === 'PACKED' && r.tracking_code && (
              <Tooltip
                title={!isWarehouse ? 'Chỉ nhân viên Kho mới được xuất túi bàn giao tài xế' : undefined}
              >
                <span>
                  <Button
                    size="small"
                    type="default"
                    disabled={!isWarehouse}
                    loading={isHandingOverRow}
                    onClick={() => void handleSimulate(r.order_delivery_id, 'PICKED_UP')}
                  >
                    Bàn giao tài xế
                  </Button>
                </span>
              </Tooltip>
            )}
            {r.delivery_status === 'OUT_FOR_DELIVERY' && (isWarehouse || isAdmin) && (
              <>
                <Button
                  size="small"
                  type="primary"
                  loading={
                    simulateWebhookMutation.isPending &&
                    simulateWebhookMutation.variables?.order_delivery_id === r.order_delivery_id &&
                    simulateWebhookMutation.variables?.event === 'DELIVERED'
                  }
                  onClick={() => void handleSimulate(r.order_delivery_id, 'DELIVERED')}
                >
                  Giao thành công
                </Button>
                <Button
                  size="small"
                  danger
                  loading={
                    simulateWebhookMutation.isPending &&
                    simulateWebhookMutation.variables?.order_delivery_id === r.order_delivery_id &&
                    simulateWebhookMutation.variables?.event === 'FAILED'
                  }
                  onClick={() => void handleSimulate(r.order_delivery_id, 'FAILED')}
                >
                  Giao thất bại
                </Button>
              </>
            )}
            {(r.delivery_status === 'IN_PRODUCTION' || r.delivery_status === 'PLANNED') &&
              r.tracking_code && (
                <Tooltip title="Túi hàng chưa hoàn tất đóng gói — cần hoàn tất ở màn Đóng gói A6 trước khi bàn giao tài xế">
                  <span>
                    <Button size="small" disabled>
                      Chờ đóng gói
                    </Button>
                  </span>
                </Tooltip>
              )}
            <Button size="small" type="text" onClick={() => setWebhookDrawerRec(r)}>
              Nhật ký ({r.events.length})
            </Button>
          </div>
        )
      },
    },
  ]

  const zoneColumns: ColumnsType<AdminDeliveryZoneItem> = [
    {
      title: 'Khu vực giao hàng',
      dataIndex: 'name',
      key: 'name',
      render: (v: string) => <strong>{v}</strong>,
    },
    {
      title: 'Quận / Huyện',
      dataIndex: 'district',
      key: 'district',
      align: 'center',
      width: 200,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'is_active',
      key: 'status',
      align: 'center',
      width: 150,
      render: (active: boolean) => (
        <StatusChip
          label={active ? 'Đang phục vụ' : 'Tạm ngưng'}
          tone={active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      title: 'Bật / Tắt phục vụ',
      dataIndex: 'is_active',
      key: 'is_active',
      align: 'center',
      width: 150,
      render: (active: boolean, r) => (
        <Tooltip
          title={!isAdmin ? 'Chỉ Quản trị viên mới được thay đổi khu vực giao hàng' : undefined}
        >
          <span>
            <Switch
              checked={active}
              disabled={!isAdmin}
              loading={toggleZoneMutation.isPending && toggleZoneMutation.variables === r.id}
              onChange={() => void handleToggleZone(r)}
            />
          </span>
        </Tooltip>
      ),
    },
  ]

  return (
    <QueryStateBoundary
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => void query.refetch()}
      isEmpty={!query.data}
      emptyTitle="Chưa có dữ liệu điều phối giao hàng"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <Tabs
        items={[
          {
            key: 'dispatch',
            label: `Điều phối giao hàng (${records.length})`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {/* Morning Progress KPIs — strictly 1 row x 4 columns on Desktop */}
                <div className="ec-dispatch-stat-grid">
                  <div className="ec-card ec-dispatch-stat-card">
                    <div className="ec-meta-text">Chờ bàn giao</div>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 26, fontWeight: 700, color: 'var(--ec-primary)' }}
                    >
                      {counts.packed}
                    </div>
                  </div>
                  <div className="ec-card ec-dispatch-stat-card">
                    <div className="ec-meta-text">Đang giao</div>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 26, fontWeight: 700, color: '#0B5E8E' }}
                    >
                      {counts.out}
                    </div>
                  </div>
                  <div className="ec-card ec-dispatch-stat-card">
                    <div className="ec-meta-text">Đã giao</div>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 26, fontWeight: 700, color: '#13723A' }}
                    >
                      {counts.delivered}
                    </div>
                  </div>
                  <div className="ec-card ec-dispatch-stat-card">
                    <div className="ec-meta-text">Thất bại</div>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 26, fontWeight: 700, color: 'var(--ec-danger)' }}
                    >
                      {counts.failed}
                    </div>
                  </div>
                </div>

                {/* API Retry > 3 Alert for Admin */}
                {counts.apiErrors.length > 0 && (
                  <div
                    style={{
                      padding: '14px 18px',
                      borderRadius: 12,
                      backgroundColor: 'var(--ec-danger-soft)',
                      border: '1px solid #f5b5ad',
                      color: 'var(--ec-danger)',
                      fontSize: 13,
                    }}
                  >
                    <strong>Cảnh báo Quản trị viên:</strong> Có {counts.apiErrors.length} lần giao
                    đặt chuyến API thất bại quá 3 lần thử lại:{' '}
                    {counts.apiErrors
                      .map((e) => `${formatShortCode(e.delivery_code)} (${e.api_last_error})`)
                      .join('; ')}
                    .
                  </div>
                )}

                {/* Dispatch Table */}
                <section className="ec-card" style={{ padding: 20 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 14,
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <h2 className="ec-section-title">
                      Danh sách xuất túi kho lạnh &amp; Bàn giao tài xế ({formatDateVn(deliveryDate)})
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <StatusChip label="Khung giờ giao: 06:00 – 08:00" tone="brand" />
                      <Tooltip
                        title={
                          !isWarehouse
                            ? 'Chỉ nhân viên Kho mới được quét mã bàn giao tài xế'
                            : readyToHandover.length === 0
                              ? 'Không có túi đang chờ bàn giao cho ngày này'
                              : undefined
                        }
                      >
                        <span>
                          <Button
                            type="primary"
                            disabled={!isWarehouse || readyToHandover.length === 0}
                            onClick={() => setScanModalOpen(true)}
                          >
                            Quét mã bàn giao tài xế
                          </Button>
                        </span>
                      </Tooltip>
                    </div>
                  </div>

                  <Table<DispatchDeliveryRecord>
                    rowKey="order_delivery_id"
                    columns={columns}
                    dataSource={filteredRecords}
                    pagination={false}
                    size="middle"
                    locale={{
                      emptyText: (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={
                            records.length === 0
                              ? `Chưa có vận đơn nào cho ngày giao ${formatDateVn(deliveryDate)}`
                              : 'Không tìm thấy vận đơn khớp từ khóa tìm kiếm'
                          }
                        >
                          {Boolean(q) && (
                            <Button size="small" onClick={clearSearch}>
                              Xóa bộ lọc
                            </Button>
                          )}
                        </Empty>
                      ),
                    }}
                  />
                </section>
              </div>
            ),
          },
          {
            key: 'zones',
            label: `Khu vực giao TP.HCM (${zones.length})`,
            children: (
              <section className="ec-card" style={{ padding: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 14,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <h2 className="ec-section-title">Quản lý khu vực giao hàng TP.HCM</h2>
                  <StatusChip
                    label={`Đang mở: ${zones.filter((z) => z.is_active).length}/${zones.length} quận`}
                    tone="brand"
                  />
                </div>
                <Table<AdminDeliveryZoneItem>
                  rowKey="id"
                  columns={zoneColumns}
                  dataSource={filteredZones}
                  loading={catalogQuery.isLoading}
                  pagination={false}
                  size="middle"
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Không tìm thấy khu vực phù hợp"
                      >
                        {Boolean(q) && (
                          <Button size="small" onClick={clearSearch}>
                            Xóa bộ lọc
                          </Button>
                        )}
                      </Empty>
                    ),
                  }}
                />
              </section>
            ),
          },
        ]}
      />

      {/* Scan Barcode / QR Handover Modal */}
      <Modal
        title="Quét mã bàn giao tài xế"
        open={scanModalOpen}
        onCancel={() => {
          setScanModalOpen(false)
          setScanInput('')
        }}
        onOk={() => void handleScanHandover()}
        okText="Xác nhận bàn giao"
        cancelText="Đóng"
        confirmLoading={simulateWebhookMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Quét mã QR phiếu A6 hoặc nhập mã lần giao / mã vận đơn
            </div>
            <Input
              autoFocus
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              onPressEnter={() => void handleScanHandover()}
              placeholder="VD: EC-261120-0019-3 hoặc AHM-2611-8802"
              className="tabular-nums"
            />
          </div>

          {readyToHandover.length > 0 ? (
            <div>
              <div className="ec-meta-text" style={{ marginBottom: 6 }}>
                Chọn nhanh túi đang chờ bàn giao ({readyToHandover.length}):
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {readyToHandover.map((rec) => (
                  <Button
                    key={rec.order_delivery_id}
                    size="small"
                    type={scanInput === rec.delivery_code ? 'primary' : 'default'}
                    onClick={() => setScanInput(rec.delivery_code)}
                  >
                    {formatShortCode(rec.delivery_code)} ({rec.tracking_code})
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ec-meta-text">Hiện không còn túi nào đang chờ bàn giao.</div>
          )}
        </div>
      </Modal>

      {/* Webhook Log & Simulator Drawer */}
      <Drawer
        open={Boolean(liveDrawerRec)}
        onClose={() => setWebhookDrawerRec(null)}
        title={`Lịch sử sự kiện vận đơn · ${formatShortCode(liveDrawerRec?.delivery_code)}`}
        width={520}
      >
        {liveDrawerRec && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(isWarehouse || isAdmin) && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  backgroundColor: 'var(--ec-surface-low)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  {mockMode
                    ? 'Giả lập cập nhật từ đối tác giao hàng (Chế độ dữ liệu mẫu)'
                    : 'Cập nhật trạng thái vận đơn (Mô phỏng đối tác giao hàng)'}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {SIMULATED_WEBHOOK_BUTTONS.map(({ event, label, danger }) => {
                    const blockReason = getWebhookEventBlockReason(liveDrawerRec, event)
                    const isSimulatingThis =
                      simulateWebhookMutation.isPending &&
                      simulateWebhookMutation.variables?.order_delivery_id ===
                        liveDrawerRec.order_delivery_id &&
                      simulateWebhookMutation.variables?.event === event
                    return (
                      <Tooltip key={event} title={blockReason ?? undefined}>
                        <span>
                          <Button
                            size="small"
                            danger={danger}
                            disabled={Boolean(blockReason)}
                            loading={isSimulatingThis}
                            onClick={() => void handleSimulate(liveDrawerRec.order_delivery_id, event)}
                          >
                            {label}
                          </Button>
                        </span>
                      </Tooltip>
                    )
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {liveDrawerRec.events.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--ec-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <StatusChip
                      label={EVENT_STATUS_LABEL[ev.status] ?? ev.status}
                      tone={ev.status === 'FAILED' || ev.status === 'CANCELLED' ? 'danger' : 'info'}
                    />
                    <span className="ec-meta-text tabular-nums">
                      {formatDateTimeVn(ev.occurred_at)}
                    </span>
                  </div>
                  <div className="ec-meta-text tabular-nums">
                    Mã sự kiện: <code>{ev.external_event_id}</code>
                  </div>
                  <pre
                    style={{
                      margin: '4px 0 0',
                      padding: 8,
                      borderRadius: 8,
                      backgroundColor: 'var(--ec-surface-low)',
                      fontSize: 11,
                      overflowX: 'auto',
                    }}
                  >
                    {ev.raw_payload}
                  </pre>
                </div>
              ))}
              {liveDrawerRec.events.length === 0 && (
                <div className="ec-meta-text">Chưa ghi nhận sự kiện vận đơn nào.</div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Reprint A6 Modal for Rebooked Shipment */}
      <Modal
        title={`In lại phiếu A6 · Mã vận đơn mới ${reprintA6Rec?.tracking_code ?? ''}`}
        open={Boolean(reprintA6Rec)}
        onCancel={() => setReprintA6Rec(null)}
        onOk={() => {
          window.print()
          setReprintA6Rec(null)
        }}
        okText="In lại phiếu A6"
        cancelText="Đóng"
      >
        {reprintA6Rec && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8 }}>
            <div>
              Vận đơn cũ <s>{reprintA6Rec.rebooked_from_tracking_code}</s> đã bị hãng hủy.
            </div>
            <div>
              Vận đơn mới: <strong className="tabular-nums">{reprintA6Rec.tracking_code}</strong> (
              {reprintA6Rec.carrier_name})
            </div>
            <div className="ec-meta-text">
              Người nhận: {reprintA6Rec.ship_to_name} ({reprintA6Rec.ship_to_phone}) —{' '}
              {reprintA6Rec.ship_to_address}
            </div>
          </div>
        )}
      </Modal>
    </QueryStateBoundary>
  )
}
