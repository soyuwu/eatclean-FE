export type RoleCode = 'CUSTOMER' | 'ADMIN' | 'CSKH' | 'WAREHOUSE' | 'KITCHEN' | 'PACKER'

export type UserStatus = 'ACTIVE' | 'LOCKED' | 'DEACTIVATED'

export type Gender = 'MALE' | 'FEMALE'

export type ActivityLevel = 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'ACTIVE' | 'VERY_ACTIVE'

export type NutritionGoal = 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_MUSCLE'

export interface Role {
  id: string
  code: RoleCode
  name: string
}

export interface User {
  id: string
  role_id: string
  email: string
  full_name: string
  phone: string | null
  status: UserStatus
}

export interface CustomerProfile {
  id: string
  user_id: string
  gender: Gender | null
  birth_date: string | null
  height_cm: number | null
  weight_kg: number | null
  activity_level: ActivityLevel | null
  goal: NutritionGoal | null
}

export interface DeliveryZone {
  id: string
  name: string
  district: string
  ward: string | null
  is_active: boolean
}

export interface CustomerAddress {
  id: string
  customer_profile_id: string
  delivery_zone_id: string
  recipient_name: string
  phone: string
  address_line: string
  is_default: boolean
}

export interface AuthSession {
  access_token: string
  user: User
  role: Role
}

export interface AccountOverview {
  user: User
  role: Role
  customer_profile: CustomerProfile | null
  addresses: CustomerAddress[]
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  full_name: string
  email: string
  phone: string
  password: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ForgotPasswordResponse {
  email: string
  message: string
}

export interface UpdateUserProfileRequest {
  full_name: string
  phone: string | null
}

export interface UpdateCustomerProfileRequest {
  gender: Gender | null
  birth_date: string | null
  height_cm: number | null
  weight_kg: number | null
  activity_level: ActivityLevel | null
  goal: NutritionGoal | null
}

export interface AddressUpsertRequest {
  delivery_zone_id: string
  recipient_name: string
  phone: string
  address_line: string
  is_default: boolean
}

export interface DemoAccountPreset {
  role_code: RoleCode
  role_name: string
  full_name: string
  email: string
  password: string
  redirect_to: string
  description: string
}
