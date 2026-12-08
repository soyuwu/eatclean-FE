import { useEffect, useState } from 'react'
import { getMinSelectableDeliveryDate, toIsoDate } from '../meal-catalog/schedule'
import type { PackageDetail } from '../meal-catalog'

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

const CART_ITEMS_STORAGE_KEY = 'eatclean_shopping_cart_items_v1'
const CART_EVENT_NAME = 'eatclean:cart-updated'
const DEFAULT_ZONE_ID = '01937002-0000-7000-8000-000000000001'

function emitCartChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_EVENT_NAME))
  }
}

export function readShoppingCart(): ShoppingCartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(CART_ITEMS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as ShoppingCartItem[]) : []
  } catch {
    return []
  }
}

function writeShoppingCart(items: ShoppingCartItem[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CART_ITEMS_STORAGE_KEY, JSON.stringify(items))
    emitCartChanged()
  } catch {
    // Ignore storage quota errors in mock mode
  }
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
    start_delivery_date: toIsoDate(getMinSelectableDeliveryDate(new Date())),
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

export function clearShoppingCart(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(CART_ITEMS_STORAGE_KEY)
    window.localStorage.removeItem('eatclean_selected_plan_draft_v1')
    emitCartChanged()
  } catch {
    // Ignore storage errors
  }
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
