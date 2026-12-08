import type {
  CustomerAddress,
  CustomerProfile,
  DeliveryZone,
  DemoAccountPreset,
  Role,
  RoleCode,
  User,
} from './types'

export const MOCK_ROLES: Record<RoleCode, Role> = {
  CUSTOMER: {
    id: '01937000-0000-7000-8000-000000000001',
    code: 'CUSTOMER',
    name: 'Khách hàng',
  },
  ADMIN: {
    id: '01937000-0000-7000-8000-000000000002',
    code: 'ADMIN',
    name: 'Quản trị viên',
  },
  CSKH: {
    id: '01937000-0000-7000-8000-000000000003',
    code: 'CSKH',
    name: 'Nhân viên CSKH',
  },
  WAREHOUSE: {
    id: '01937000-0000-7000-8000-000000000004',
    code: 'WAREHOUSE',
    name: 'Nhân viên Kho',
  },
  KITCHEN: {
    id: '01937000-0000-7000-8000-000000000005',
    code: 'KITCHEN',
    name: 'Nhân viên Bếp',
  },
  PACKER: {
    id: '01937000-0000-7000-8000-000000000006',
    code: 'PACKER',
    name: 'Nhân viên Đóng gói',
  },
}

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    role_code: 'CUSTOMER',
    role_name: 'Khách hàng',
    full_name: 'Nguyễn Minh Anh',
    email: 'khachhang@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/account',
    description: 'Đặt gói 5 ngày, hồ sơ TDEE, sổ địa chỉ & theo dõi đơn',
  },
  {
    role_code: 'ADMIN',
    role_name: 'Quản trị viên',
    full_name: 'Trần Thu Hà',
    email: 'admin@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/admin',
    description: 'Dashboard KPI, duyệt PO, kế hoạch ngày giao & cấu hình',
  },
  {
    role_code: 'CSKH',
    role_name: 'CSKH',
    full_name: 'Lê Hoàng Nam',
    email: 'cskh@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/admin/orders',
    description: 'Xử lý khiếu nại, hủy đơn & duyệt hoàn tiền',
  },
  {
    role_code: 'WAREHOUSE',
    role_name: 'Nhân viên Kho',
    full_name: 'Phạm Quốc Bảo',
    email: 'kho@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/admin/procurement',
    description: 'Gửi PO, nhập lô HSD, xuất kho FEFO & bàn giao tài xế',
  },
  {
    role_code: 'KITCHEN',
    role_name: 'Nhân viên Bếp',
    full_name: 'Võ Thị Thảo',
    email: 'bep@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/admin/production',
    description: 'Lệnh sản xuất ngày X, kiểm tra nhiệt độ lõi QC & nhãn hộp',
  },
  {
    role_code: 'PACKER',
    role_name: 'Nhân viên Đóng gói',
    full_name: 'Đỗ Gia Huy',
    email: 'donggoi@eatclean.vn',
    password: 'Password123!',
    redirect_to: '/admin/production',
    description: 'In phiếu A6, tick checklist đóng gói & báo thiếu hộp',
  },
]

export const MOCK_USERS: User[] = DEMO_ACCOUNT_PRESETS.map((preset, idx) => ({
  id: `01937001-0000-7000-8000-00000000000${idx + 1}`,
  role_id: MOCK_ROLES[preset.role_code].id,
  email: preset.email,
  full_name: preset.full_name,
  phone: `090123456${idx + 1}`,
  status: 'ACTIVE',
}))

export const MOCK_DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: '01937002-0000-7000-8000-000000000001',
    name: 'Quận 1 — Trung tâm TP.HCM',
    district: 'Quận 1',
    ward: 'Phường Bến Nghé',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000002',
    name: 'Quận 3 — Khu vực nội thành',
    district: 'Quận 3',
    ward: 'Phường Võ Thị Sáu',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000003',
    name: 'Quận Bình Thạnh',
    district: 'Quận Bình Thạnh',
    ward: 'Phường 22',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000004',
    name: 'Quận Phú Nhuận',
    district: 'Quận Phú Nhuận',
    ward: 'Phường 7',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000005',
    name: 'Quận Gò Vấp',
    district: 'Quận Gò Vấp',
    ward: 'Phường 4',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000006',
    name: 'Quận 7 — Phú Mỹ Hưng',
    district: 'Quận 7',
    ward: 'Phường Tân Phong',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000007',
    name: 'TP. Thủ Đức — Khu vực Thảo Điền',
    district: 'TP. Thủ Đức',
    ward: 'Phường Thảo Điền',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000008',
    name: 'Huyện Cần Giờ (Ngoài phạm vi giao)',
    district: 'Huyện Cần Giờ',
    ward: null,
    is_active: false,
  },
]

export const INITIAL_CUSTOMER_PROFILE: CustomerProfile = {
  id: '01937003-0000-7000-8000-000000000001',
  user_id: MOCK_USERS[0].id,
  gender: 'FEMALE',
  birth_date: '1998-03-14',
  height_cm: 162,
  weight_kg: 54,
  activity_level: 'LIGHT',
  goal: 'LOSE_WEIGHT',
}

export const INITIAL_CUSTOMER_ADDRESSES: CustomerAddress[] = [
  {
    id: '01937004-0000-7000-8000-000000000001',
    customer_profile_id: INITIAL_CUSTOMER_PROFILE.id,
    delivery_zone_id: MOCK_DELIVERY_ZONES[4].id,
    recipient_name: 'Nguyễn Minh Anh',
    phone: '0901234561',
    address_line: '12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP.HCM',
    is_default: true,
  },
  {
    id: '01937004-0000-7000-8000-000000000002',
    customer_profile_id: INITIAL_CUSTOMER_PROFILE.id,
    delivery_zone_id: MOCK_DELIVERY_ZONES[0].id,
    recipient_name: 'Nguyễn Minh Anh (Văn phòng)',
    phone: '0901234561',
    address_line: 'Tầng 12, 65 Lê Lợi, Phường Bến Nghé, Quận 1, TP.HCM',
    is_default: false,
  },
]
