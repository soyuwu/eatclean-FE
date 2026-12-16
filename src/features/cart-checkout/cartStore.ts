import { useEffect, useState } from 'react'
import { getAuthAccessToken, isMockEnabled } from '../../shared/api/client'
import type { PackageDetail } from '../meal-catalog'
import { findNextUnlockedStartDate } from './api'

export interface ShoppingCartItem {
  id: string
  package_id: string
  package_code: string
  package_name: string
  price: number
  total_meals: number
  kcal_min: number | null
  kcal_max: number | null
  image_url: string
  start_delivery_date: string
  delivery_zone_id: string
  custom_count: number
  added_at: string
}

const LEGACY_CART_ITEMS_KEY = 'eatclean_shopping_cart_items_v1'
const CART_BY_OWNER_STORAGE_KEY = 'eatclean_shopping_cart_by_owner_v2'
const SESSION_STORAGE_KEY = 'eatclean_mock_session_v1'
const ACTIVE_USER_ID_KEY = 'eatclean_active_user_id_v1'
const DRAFT_SELECTION_KEY = 'eatclean_selected_plan_draft_v1'
const CART_EVENT_NAME = 'eatclean:cart-updated'
const DEFAULT_ZONE_ID = '01937002-0000-7000-8000-000000000001'

export function setActiveCartUserId(userId: string | null): void {
  if (typeof window === 'undefined') return
  try {
    const prev = window.localStorage.getItem(ACTIVE_USER_ID_KEY)
    const next = userId && userId.trim() ? userId.trim() : null
    if (next) {
      window.localStorage.setItem(ACTIVE_USER_ID_KEY, next)
    } else {
      window.localStorage.removeItem(ACTIVE_USER_ID_KEY)
    }
    if (prev !== next) {
      emitCartChanged()
    }
  } catch {
    // ignore
  }
}

function getActiveCartOwnerKey(): string {
  if (typeof window === 'undefined') return 'guest'
  try {
    if (isMockEnabled()) {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
      if (!raw) return 'guest'
      const parsed = JSON.parse(raw) as { user?: { id?: string } }
      if (parsed?.user?.id) {
        return `user:${parsed.user.id}`
      }
      return 'guest'
    }

    // Live API mode: never fall back to leftover eatclean_mock_session_v1 from prior mock sessions.
    // Only scope to user:<id> when a live access token is present.
    const token = getAuthAccessToken()
    const activeUserId = window.localStorage.getItem(ACTIVE_USER_ID_KEY)
    if (token && activeUserId && activeUserId.trim()) {
      return `user:${activeUserId.trim()}`
    }
  } catch {
    // ignore
  }
  return 'guest'
}

function readAllCartsByOwner(): Record<string, ShoppingCartItem[]> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(CART_BY_OWNER_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, ShoppingCartItem[]>
      }
    }
    // One-time graceful migration from legacy flat cart storage
    const legacyRaw = window.localStorage.getItem(LEGACY_CART_ITEMS_KEY)
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as unknown
      if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
        const ownerKey = getActiveCartOwnerKey()
        const migrated: Record<string, ShoppingCartItem[]> = {
          [ownerKey]: legacyParsed as ShoppingCartItem[],
        }
        window.localStorage.setItem(CART_BY_OWNER_STORAGE_KEY, JSON.stringify(migrated))
        window.localStorage.removeItem(LEGACY_CART_ITEMS_KEY)
        return migrated
      }
    }
  } catch {
    // ignore
  }
  return {}
}

function writeAllCartsByOwner(map: Record<string, ShoppingCartItem[]>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CART_BY_OWNER_STORAGE_KEY, JSON.stringify(map))
    emitCartChanged()
  } catch {
    // Ignore storage quota errors in mock mode
  }
}

export function emitCartChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_EVENT_NAME))
  }
}

export function readShoppingCart(): ShoppingCartItem[] {
  if (typeof window === 'undefined') return []
  const ownerKey = getActiveCartOwnerKey()
  const map = readAllCartsByOwner()
  const list = map[ownerKey]
  return Array.isArray(list) ? list : []
}

function writeShoppingCart(items: ShoppingCartItem[]): void {
  if (typeof window === 'undefined') return
  const ownerKey = getActiveCartOwnerKey()
  const map = readAllCartsByOwner()
  map[ownerKey] = items
  writeAllCartsByOwner(map)
}

export function addPackageToCart(pkg: PackageDetail): ShoppingCartItem {
  const current = readShoppingCart()
  const newItem: ShoppingCartItem = {
    id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    package_id: pkg.id,
    package_code: pkg.code,
    package_name: pkg.name,
    price: pkg.price,
    total_meals: pkg.total_meals,
    kcal_min: pkg.kcal_min,
    kcal_max: pkg.kcal_max,
    image_url: pkg.image_url,
    start_delivery_date: findNextUnlockedStartDate(new Date()),
    delivery_zone_id: DEFAULT_ZONE_ID,
    custom_count: 0,
    added_at: new Date().toISOString(),
  }
  writeShoppingCart([newItem, ...current])
  return newItem
}

export function updateShoppingCartItem(
  itemId: string,
  patch: Partial<Pick<ShoppingCartItem, 'start_delivery_date' | 'delivery_zone_id' | 'custom_count'>>,
): void {
  const current = readShoppingCart()
  const next = current.map((item) => (item.id === itemId ? { ...item, ...patch } : item))
  writeShoppingCart(next)
}

export function removeShoppingCartItem(itemId: string): void {
  const current = readShoppingCart()
  writeShoppingCart(current.filter((item) => item.id !== itemId))
}

/**
 * When a CUSTOMER logs in or registers, merge any items added while browsing as guest
 * into their personal cart (`user:<userId>`) and clear the guest bucket.
 */
export function mergeGuestCartToUser(userId: string): void {
  if (typeof window === 'undefined') return
  const map = readAllCartsByOwner()
  const guestItems = Array.isArray(map.guest) ? map.guest : []
  if (guestItems.length > 0) {
    const userKey = `user:${userId}`
    const existingUserItems = Array.isArray(map[userKey]) ? map[userKey] : []
    const existingIds = new Set(existingUserItems.map((i) => i.id))
    const merged = [...guestItems.filter((i) => !existingIds.has(i.id)), ...existingUserItems]
    map[userKey] = merged
    map.guest = []
    writeAllCartsByOwner(map)
    return
  }
  emitCartChanged()
}

/** Clear only the temporary draft selection on logout while keeping every user's saved cart intact. */
export function clearDraftSelectionOnLogout(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(DRAFT_SELECTION_KEY)
  } catch {
    // ignore
  }
  emitCartChanged()
}

export function clearShoppingCart(): void {
  if (typeof window === 'undefined') return
  const ownerKey = getActiveCartOwnerKey()
  const map = readAllCartsByOwner()
  map[ownerKey] = []
  try {
    window.localStorage.removeItem(DRAFT_SELECTION_KEY)
  } catch {
    // ignore
  }
  writeAllCartsByOwner(map)
}

export function useShoppingCart() {
  const [items, setItems] = useState<ShoppingCartItem[]>(() => readShoppingCart())

  useEffect(() => {
    const sync = () => setItems(readShoppingCart())
    window.addEventListener(CART_EVENT_NAME, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CART_EVENT_NAME, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return {
    items,
    count: items.length,
    addPackage: addPackageToCart,
    updateItem: updateShoppingCartItem,
    removeItem: removeShoppingCartItem,
  }
}
