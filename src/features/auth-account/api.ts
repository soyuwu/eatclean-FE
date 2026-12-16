import {
  DEMO_CUSTOMER_USER_ID,
  attachGuestTdeeStateToNewUser,
  readAdminCatalogIfPresent,
  readUserProfile,
  syncAuthUserToAdminCatalog,
  writeUserProfile,
} from '../../shared/admin/mockSync'
import { setActiveCartUserId } from '../cart-checkout/cartStore'
import {
  apiRequest,
  clearAuthAccessToken,
  isMockEnabled,
  mockDelay,
  setAuthAccessToken,
} from '../../shared/api/client'
import {
  DEMO_ACCOUNT_PRESETS,
  INITIAL_CUSTOMER_ADDRESSES,
  INITIAL_CUSTOMER_PROFILE,
  MOCK_DELIVERY_ZONES,
  MOCK_ROLES,
  MOCK_USERS,
} from './mock'
import type {
  AccountOverview,
  AddressUpsertRequest,
  AuthSession,
  CustomerAddress,
  CustomerProfile,
  DeliveryZone,
  DemoAccountPreset,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  LoginRequest,
  RegisterRequest,
  Role,
  UpdateCustomerProfileRequest,
  UpdateUserProfileRequest,
  User,
} from './types'

const STORAGE_SESSION_KEY = 'eatclean_mock_session_v1'
const STORAGE_USERS_KEY = 'eatclean_mock_users_v1'
const STORAGE_ADDRESSES_KEY = 'eatclean_mock_addresses_v1'

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors in mock mode
  }
}

function readAllAddresses(): CustomerAddress[] {
  const existing = readStorage<CustomerAddress[] | null>(STORAGE_ADDRESSES_KEY, null)
  if (existing !== null) return existing
  writeStorage(STORAGE_ADDRESSES_KEY, INITIAL_CUSTOMER_ADDRESSES)
  return INITIAL_CUSTOMER_ADDRESSES
}

function getMockUsers(): User[] {
  const storedAuthUsers = readStorage<User[]>(STORAGE_USERS_KEY, MOCK_USERS)
  const adminCatalog = readAdminCatalogIfPresent()
  if (!adminCatalog) return storedAuthUsers

  const byId = new Map<string, User>()
  for (const u of storedAuthUsers) {
    byId.set(u.id, u)
  }
  for (const au of adminCatalog.users) {
    byId.set(au.id, {
      id: au.id,
      role_id: MOCK_ROLES[au.role_code]?.id ?? MOCK_ROLES.CUSTOMER.id,
      email: au.email,
      full_name: au.full_name,
      phone: au.phone,
      status: au.status,
    })
  }
  return Array.from(byId.values())
}

function getEffectiveDeliveryZones(): DeliveryZone[] {
  const adminCatalog = readAdminCatalogIfPresent()
  if (adminCatalog && adminCatalog.delivery_zones.length > 0) {
    return adminCatalog.delivery_zones
  }
  return MOCK_DELIVERY_ZONES
}

function findRoleById(roleId: string): Role {
  const found = Object.values(MOCK_ROLES).find((r) => r.id === roleId)
  return found ?? MOCK_ROLES.CUSTOMER
}

function getMockSession(): AuthSession | null {
  const session = readStorage<AuthSession | null>(STORAGE_SESSION_KEY, null)
  if (!session) return null
  const freshUser = getMockUsers().find((u) => u.id === session.user.id)
  if (freshUser && freshUser.status !== 'ACTIVE') {
    try {
      window.localStorage.removeItem(STORAGE_SESSION_KEY)
    } catch {
      // ignore
    }
    return null
  }
  if (freshUser) {
    const freshRole = findRoleById(freshUser.role_id)
    return { ...session, user: freshUser, role: freshRole }
  }
  return session
}

export function getDemoAccountPresets(): DemoAccountPreset[] {
  return isMockEnabled() ? DEMO_ACCOUNT_PRESETS : []
}

export async function getCurrentSession(signal?: AbortSignal): Promise<AuthSession | null> {
  if (isMockEnabled()) {
    await mockDelay(120, signal)
    return getMockSession()
  }
  const session = await apiRequest<AuthSession | null>('/auth/me', { signal })
  if (!session) {
    clearAuthAccessToken()
    setActiveCartUserId(null)
  } else {
    setActiveCartUserId(session.user.id)
  }
  return session
}

export async function login(payload: LoginRequest): Promise<AuthSession> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const users = getMockUsers()
    const normalizedEmail = payload.email.trim().toLowerCase()
    const user = users.find((u) => u.email.toLowerCase() === normalizedEmail)
    if (!user || payload.password.length < 6) {
      throw new Error('Email hoặc mật khẩu không chính xác. Vui lòng thử lại hoặc chọn tài khoản demo.')
    }
    if (user.status !== 'ACTIVE') {
      throw new Error('Tài khoản hiện đang bị khóa hoặc ngừng hoạt động.')
    }
    const role = findRoleById(user.role_id)
    const session: AuthSession = {
      access_token: `mock-token-${user.id}`,
      user,
      role,
    }
    writeStorage(STORAGE_SESSION_KEY, session)
    return session
  }

  const session = await apiRequest<AuthSession>('/auth/login', {
    method: 'POST',
    body: payload,
  })
  setAuthAccessToken(session.access_token)
  setActiveCartUserId(session.user.id)
  return session
}

export async function register(payload: RegisterRequest): Promise<AuthSession> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const users = getMockUsers()
    const normalizedEmail = payload.email.trim().toLowerCase()
    if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('Email này đã được đăng ký tài khoản EATCLEAN.')
    }

    const newUser: User = {
      id: `01937001-0000-7000-8000-${Date.now().toString().slice(-12)}`,
      role_id: MOCK_ROLES.CUSTOMER.id,
      email: normalizedEmail,
      full_name: payload.full_name.trim(),
      phone: payload.phone.trim() || null,
      status: 'ACTIVE',
    }
    writeStorage(STORAGE_USERS_KEY, [...users, newUser])
    syncAuthUserToAdminCatalog(newUser)

    // Preserve any TDEE survey & allergies the guest just completed before registering,
    // without touching other users' saved addresses or profiles.
    attachGuestTdeeStateToNewUser(newUser.id)

    const session: AuthSession = {
      access_token: `mock-token-${newUser.id}`,
      user: newUser,
      role: MOCK_ROLES.CUSTOMER,
    }
    writeStorage(STORAGE_SESSION_KEY, session)
    return session
  }

  const session = await apiRequest<AuthSession>('/auth/register', {
    method: 'POST',
    body: payload,
  })
  setAuthAccessToken(session.access_token)
  setActiveCartUserId(session.user.id)
  return session
}

export async function requestPasswordReset(
  payload: ForgotPasswordRequest,
): Promise<ForgotPasswordResponse> {
  if (isMockEnabled()) {
    await mockDelay(250)
    return {
      email: payload.email.trim().toLowerCase(),
      message:
        'Nếu email tồn tại trên hệ thống, liên kết đặt lại mật khẩu đã được gửi vào hộp thư của bạn.',
    }
  }

  return apiRequest<ForgotPasswordResponse>('/auth/forgot-password', {
    method: 'POST',
    body: payload,
  })
}

export async function logout(): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(150)
    window.localStorage.removeItem(STORAGE_SESSION_KEY)
    return
  }

  try {
    await apiRequest<void>('/auth/logout', { method: 'POST' })
  } finally {
    clearAuthAccessToken()
    setActiveCartUserId(null)
  }
}

export async function getDeliveryZones(signal?: AbortSignal): Promise<DeliveryZone[]> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    return getEffectiveDeliveryZones()
  }
  return apiRequest<DeliveryZone[]>('/delivery-zones', { signal })
}

export async function getAccountOverview(signal?: AbortSignal): Promise<AccountOverview | null> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    const session = getMockSession()
    if (!session) return null

    const isCustomer = session.role.code === 'CUSTOMER'
    const profile: CustomerProfile | null = isCustomer ? readUserProfile(session.user.id) : null
    const storedAddresses = readAllAddresses()
    const addresses =
      isCustomer && profile
        ? storedAddresses.filter((a) => a.customer_profile_id === profile.id)
        : []

    return {
      user: session.user,
      role: session.role,
      customer_profile: profile,
      addresses,
    }
  }

  return apiRequest<AccountOverview>('/account/overview', { signal })
}

export async function updateUserProfile(payload: UpdateUserProfileRequest): Promise<User> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const session = getMockSession()
    if (!session) {
      throw new Error('Phiên đăng nhập đã hết hạn.')
    }
    const updatedUser: User = {
      ...session.user,
      full_name: payload.full_name.trim(),
      phone: payload.phone ? payload.phone.trim() : null,
    }
    const updatedSession: AuthSession = { ...session, user: updatedUser }
    writeStorage(STORAGE_SESSION_KEY, updatedSession)

    const users = getMockUsers().map((u) => (u.id === updatedUser.id ? updatedUser : u))
    writeStorage(STORAGE_USERS_KEY, users)
    syncAuthUserToAdminCatalog(updatedUser)
    return updatedUser
  }

  return apiRequest<User>('/account/profile', {
    method: 'PATCH',
    body: payload,
  })
}

export async function updateCustomerProfile(
  payload: UpdateCustomerProfileRequest,
): Promise<CustomerProfile> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const session = getMockSession()
    if (!session) {
      throw new Error('Phiên đăng nhập đã hết hạn.')
    }
    const current = readUserProfile(session.user.id)
    const updated: CustomerProfile = {
      ...current,
      user_id: session.user.id,
      ...payload,
    }
    writeUserProfile(session.user.id, updated)
    return updated
  }

  return apiRequest<CustomerProfile>('/account/customer-profile', {
    method: 'PUT',
    body: payload,
  })
}

export async function createAddress(payload: AddressUpsertRequest): Promise<CustomerAddress> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const session = getMockSession()
    const zone = getEffectiveDeliveryZones().find((z) => z.id === payload.delivery_zone_id)
    if (!zone || !zone.is_active) {
      throw new Error('Khu vực này hiện nằm ngoài phạm vi giao hàng tại TP.HCM.')
    }
    const isDemo = session?.user.id === DEMO_CUSTOMER_USER_ID
    const profileId = session
      ? isDemo
        ? INITIAL_CUSTOMER_PROFILE.id
        : `profile-${session.user.id}`
      : INITIAL_CUSTOMER_PROFILE.id
    const current = readAllAddresses()
    const userAddrs = current.filter((a) => a.customer_profile_id === profileId)
    const otherAddrs = current.filter((a) => a.customer_profile_id !== profileId)
    const shouldBeDefault = payload.is_default || userAddrs.length === 0
    const nextUserList = shouldBeDefault
      ? userAddrs.map((addr) => ({ ...addr, is_default: false }))
      : [...userAddrs]

    const created: CustomerAddress = {
      id: `01937004-0000-7000-8000-${Date.now().toString().slice(-12)}`,
      customer_profile_id: profileId,
      delivery_zone_id: payload.delivery_zone_id,
      recipient_name: payload.recipient_name.trim(),
      phone: payload.phone.trim(),
      address_line: payload.address_line.trim(),
      is_default: shouldBeDefault,
    }
    writeStorage(STORAGE_ADDRESSES_KEY, [created, ...nextUserList, ...otherAddrs])
    return created
  }

  return apiRequest<CustomerAddress>('/account/addresses', {
    method: 'POST',
    body: payload,
  })
}

export async function updateAddress(
  id: string,
  payload: AddressUpsertRequest,
): Promise<CustomerAddress> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const zone = getEffectiveDeliveryZones().find((z) => z.id === payload.delivery_zone_id)
    if (!zone || !zone.is_active) {
      throw new Error('Khu vực này hiện nằm ngoài phạm vi giao hàng tại TP.HCM.')
    }
    const current = readAllAddresses()
    const target = current.find((addr) => addr.id === id)
    if (!target) {
      throw new Error('Không tìm thấy địa chỉ cần cập nhật.')
    }
    let updatedItem: CustomerAddress | undefined
    const nextList = current.map((addr) => {
      if (addr.id === id) {
        updatedItem = {
          ...addr,
          delivery_zone_id: payload.delivery_zone_id,
          recipient_name: payload.recipient_name.trim(),
          phone: payload.phone.trim(),
          address_line: payload.address_line.trim(),
          is_default: payload.is_default,
        }
        return updatedItem
      }
      if (addr.customer_profile_id !== target.customer_profile_id) return addr
      return payload.is_default ? { ...addr, is_default: false } : addr
    })
    if (!updatedItem) {
      throw new Error('Không tìm thấy địa chỉ cần cập nhật.')
    }
    writeStorage(STORAGE_ADDRESSES_KEY, nextList)
    return updatedItem
  }

  return apiRequest<CustomerAddress>(`/account/addresses/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export async function setDefaultAddress(id: string): Promise<CustomerAddress[]> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const current = readAllAddresses()
    const target = current.find((addr) => addr.id === id)
    if (!target) return []
    const nextList = current.map((addr) =>
      addr.customer_profile_id === target.customer_profile_id
        ? { ...addr, is_default: addr.id === id }
        : addr,
    )
    writeStorage(STORAGE_ADDRESSES_KEY, nextList)
    return nextList.filter((addr) => addr.customer_profile_id === target.customer_profile_id)
  }

  return apiRequest<CustomerAddress[]>(`/account/addresses/${id}/default`, {
    method: 'PATCH',
  })
}

export async function deleteAddress(id: string): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const current = readAllAddresses()
    const target = current.find((addr) => addr.id === id)
    const remaining = current.filter((addr) => addr.id !== id)
    if (target) {
      const sameOwner = remaining.filter(
        (addr) => addr.customer_profile_id === target.customer_profile_id,
      )
      if (sameOwner.length > 0 && !sameOwner.some((addr) => addr.is_default)) {
        const promoteId = sameOwner[0].id
        const idx = remaining.findIndex((a) => a.id === promoteId)
        if (idx >= 0) {
          remaining[idx] = { ...remaining[idx], is_default: true }
        }
      }
    }
    writeStorage(STORAGE_ADDRESSES_KEY, remaining)
    return
  }

  await apiRequest<void>(`/account/addresses/${id}`, { method: 'DELETE' })
}
