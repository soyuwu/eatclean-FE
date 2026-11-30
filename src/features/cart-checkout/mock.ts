import type { AddOnProduct } from './types'

export const MOCK_ADD_ON_PRODUCTS: AddOnProduct[] = [
  {
    id: '01937200-0000-7000-8000-000000000001',
    name: 'Nước ép cần tây táo xanh ép lạnh 300ml',
    price: 35000,
    is_active: true,
    unit_label: 'Chai 300ml',
    image_url: '/images/addon-juice.jpg',
  },
  {
    id: '01937200-0000-7000-8000-000000000002',
    name: 'Ức gà thảo mộc & hạt granola 100g',
    price: 42000,
    is_active: true,
    unit_label: 'Hộp 100g',
    image_url: '/images/addon-protein.jpg',
  },
  {
    id: '01937200-0000-7000-8000-000000000003',
    name: 'Trái cây & rau củ tươi cắt sẵn 200g',
    price: 32000,
    is_active: true,
    unit_label: 'Hộp 200g',
    image_url: '/images/pkg-slim.jpg',
  },
  {
    id: '01937200-0000-7000-8000-000000000004',
    name: 'Sữa hạt hạnh nhân không đường 250ml',
    price: 38000,
    is_active: true,
    unit_label: 'Chai 250ml',
    image_url: '/images/addon-nutmilk.jpg',
  },
]

export const MOCK_DECLARED_ALLERGEN_IDS = [
  '01937100-0000-7000-8000-000000000001', // Đậu phộng
]

export const MOCK_ZONE_DELIVERY_FEES: Record<string, number> = {
  '01937002-0000-7000-8000-000000000001': 18000, // Quận 1
  '01937002-0000-7000-8000-000000000002': 18000, // Quận 3
  '01937002-0000-7000-8000-000000000003': 20000, // Bình Thạnh
  '01937002-0000-7000-8000-000000000004': 20000, // Phú Nhuận
  '01937002-0000-7000-8000-000000000005': 22000, // Gò Vấp
  '01937002-0000-7000-8000-000000000006': 25000, // Quận 7
  '01937002-0000-7000-8000-000000000007': 25000, // Thủ Đức
}
