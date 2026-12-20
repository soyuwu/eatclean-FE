import type { ProductionBatchDetail } from '../admin-production-packing/types'
import type { InventoryLot, StockMovement } from './types'

export const FEFO_EPS = 0.0005

export function roundFefoQty(value: number): number {
  const rounded = Number(value.toFixed(3))
  return Object.is(rounded, -0) ? 0 : rounded
}

export interface IngredientMeta {
  name: string
  unit: string
}

export interface DailyFefoAllocationItem {
  key: string
  requirement_key: string
  batch_id: string
  dish_name: string
  portion_factor: number
  planned_portions: number
  ingredient_id: string
  ingredient_name: string
  unit: string
  lot_id: string
  lot_code: string
  expiry_date: string
  lot_quantity_on_hand: number
  qty: number
}

export type DailyFefoRequirementStatus =
  | 'ALREADY_ISSUED'
  | 'READY'
  | 'PARTIAL'
  | 'OUT_OF_STOCK'

export interface DailyFefoRequirementSummary {
  key: string
  batch_id: string
  dish_name: string
  portion_factor: number
  planned_portions: number
  ingredient_id: string
  ingredient_name: string
  unit: string
  required_qty: number
  already_issued_qty: number
  remaining_qty: number
  allocated_qty: number
  shortage_qty: number
  status: DailyFefoRequirementStatus
  allocations: DailyFefoAllocationItem[]
}

export interface DailyFefoPlanResult {
  requiredIngredientIds: Set<string>
  missingMetaIngredientIds: string[]
  batchCountWithReq: number
  batchCountWithoutReq: number
  requirements: DailyFefoRequirementSummary[]
  allocations: DailyFefoAllocationItem[]
  shortageRequirements: DailyFefoRequirementSummary[]
  hasInventoryShortage: boolean
}

export interface BuildDailyFefoPlanParams {
  batches: ProductionBatchDetail[]
  lots: InventoryLot[]
  movements: StockMovement[]
  requiredMinExpiry: string
  fallbackIngredientMeta?: Map<string, IngredientMeta>
}

export function buildIngredientMetaFromLots(
  lots: InventoryLot[],
  fallback?: Map<string, IngredientMeta>,
): Map<string, IngredientMeta> {
  const meta = new Map<string, IngredientMeta>()
  if (fallback) {
    for (const [id, info] of fallback.entries()) {
      meta.set(id, info)
    }
  }
  for (const lot of lots) {
    meta.set(lot.ingredient_id, {
      name: lot.ingredient_name,
      unit: lot.unit,
    })
  }
  return meta
}

function compareLotsFefo(a: InventoryLot, b: InventoryLot): number {
  const expCmp = a.expiry_date.localeCompare(b.expiry_date)
  if (expCmp !== 0) return expCmp
  const recCmp = a.received_at.localeCompare(b.received_at)
  if (recCmp !== 0) return recCmp
  return a.lot_code.localeCompare(b.lot_code)
}

export function buildDailyFefoPlan({
  batches,
  lots,
  movements,
  requiredMinExpiry,
  fallbackIngredientMeta,
}: BuildDailyFefoPlanParams): DailyFefoPlanResult {
  const lotIngredientById = new Map(lots.map((lot) => [lot.id, lot.ingredient_id]))
  const ingredientMeta = buildIngredientMetaFromLots(lots, fallbackIngredientMeta)

  const alreadyIssuedMap = new Map<string, number>()
  for (const mv of movements) {
    if (mv.reason !== 'ISSUE_TO_KITCHEN' || !mv.production_batch_id) continue
    const ingredientId = lotIngredientById.get(mv.inventory_lot_id)
    if (!ingredientId) continue
    const key = `${mv.production_batch_id}::${ingredientId}`
    alreadyIssuedMap.set(key, roundFefoQty((alreadyIssuedMap.get(key) ?? 0) + mv.qty))
  }

  const eligibleLots = lots
    .filter((lot) => lot.quantity_on_hand > FEFO_EPS && lot.expiry_date >= requiredMinExpiry)
    .sort(compareLotsFefo)

  const eligibleLotsByIngredient = new Map<string, InventoryLot[]>()
  for (const lot of eligibleLots) {
    const list = eligibleLotsByIngredient.get(lot.ingredient_id) ?? []
    list.push(lot)
    eligibleLotsByIngredient.set(lot.ingredient_id, list)
  }

  const virtualAvailable = new Map<string, number>(
    eligibleLots.map((lot) => [lot.id, roundFefoQty(lot.quantity_on_hand)]),
  )

  const requiredIngredientIds = new Set<string>()
  const missingMetaSet = new Set<string>()
  const requirements: DailyFefoRequirementSummary[] = []
  const allocations: DailyFefoAllocationItem[] = []
  let batchCountWithReq = 0
  let batchCountWithoutReq = 0

  for (const batch of batches) {
    const reqs = batch.material_requirements ?? []
    if (reqs.length === 0) {
      batchCountWithoutReq += 1
      continue
    }
    batchCountWithReq += 1

    for (const req of reqs) {
      requiredIngredientIds.add(req.ingredient_id)
      const meta = ingredientMeta.get(req.ingredient_id)
      if (!meta) missingMetaSet.add(req.ingredient_id)

      const ingredientName = meta?.name ?? `Nguyên liệu (${req.ingredient_id.slice(0, 8)})`
      const unit = meta?.unit ?? 'đv'
      const reqKey = `${batch.id}::${req.ingredient_id}`
      const alreadyIssued = roundFefoQty(alreadyIssuedMap.get(reqKey) ?? 0)
      const requiredQty = roundFefoQty(req.required_qty)
      const remainingQty = roundFefoQty(Math.max(0, requiredQty - alreadyIssued))

      if (remainingQty <= FEFO_EPS) {
        requirements.push({
          key: reqKey,
          batch_id: batch.id,
          dish_name: batch.dish_name,
          portion_factor: batch.portion_factor,
          planned_portions: batch.planned_portions,
          ingredient_id: req.ingredient_id,
          ingredient_name: ingredientName,
          unit,
          required_qty: requiredQty,
          already_issued_qty: alreadyIssued,
          remaining_qty: 0,
          allocated_qty: 0,
          shortage_qty: 0,
          status: 'ALREADY_ISSUED',
          allocations: [],
        })
        continue
      }

      const candidateLots = eligibleLotsByIngredient.get(req.ingredient_id) ?? []
      const reqAllocations: DailyFefoAllocationItem[] = []
      let need = remainingQty
      let allocatedTotal = 0

      for (const lot of candidateLots) {
        if (need <= FEFO_EPS) break
        const available = virtualAvailable.get(lot.id) ?? 0
        if (available <= FEFO_EPS) continue
        const take = roundFefoQty(Math.min(need, available))
        if (take <= FEFO_EPS) continue

        virtualAvailable.set(lot.id, roundFefoQty(Math.max(0, available - take)))
        need = roundFefoQty(Math.max(0, need - take))
        allocatedTotal = roundFefoQty(allocatedTotal + take)

        const alloc: DailyFefoAllocationItem = {
          key: `${batch.id}::${req.ingredient_id}::${lot.id}`,
          requirement_key: reqKey,
          batch_id: batch.id,
          dish_name: batch.dish_name,
          portion_factor: batch.portion_factor,
          planned_portions: batch.planned_portions,
          ingredient_id: req.ingredient_id,
          ingredient_name: ingredientName,
          unit,
          lot_id: lot.id,
          lot_code: lot.lot_code,
          expiry_date: lot.expiry_date,
          lot_quantity_on_hand: lot.quantity_on_hand,
          qty: take,
        }
        reqAllocations.push(alloc)
        allocations.push(alloc)
      }

      const shortageQty = roundFefoQty(Math.max(0, remainingQty - allocatedTotal))
      let status: DailyFefoRequirementStatus
      if (shortageQty <= FEFO_EPS) {
        status = 'READY'
      } else if (allocatedTotal > FEFO_EPS) {
        status = 'PARTIAL'
      } else {
        status = 'OUT_OF_STOCK'
      }

      requirements.push({
        key: reqKey,
        batch_id: batch.id,
        dish_name: batch.dish_name,
        portion_factor: batch.portion_factor,
        planned_portions: batch.planned_portions,
        ingredient_id: req.ingredient_id,
        ingredient_name: ingredientName,
        unit,
        required_qty: requiredQty,
        already_issued_qty: alreadyIssued,
        remaining_qty: remainingQty,
        allocated_qty: allocatedTotal,
        shortage_qty: shortageQty,
        status,
        allocations: reqAllocations,
      })
    }
  }

  const shortageRequirements = requirements.filter(
    (r) => r.status === 'PARTIAL' || r.status === 'OUT_OF_STOCK',
  )

  return {
    requiredIngredientIds,
    missingMetaIngredientIds: Array.from(missingMetaSet),
    batchCountWithReq,
    batchCountWithoutReq,
    requirements,
    allocations,
    shortageRequirements,
    hasInventoryShortage: shortageRequirements.length > 0,
  }
}

export interface EditedAllocationValidation {
  lotRequestedSum: Map<string, number>
  overflowLotIds: Set<string>
  requirementEditedSum: Map<string, number>
  hasLotOverflow: boolean
}

export function validateEditedAllocations(
  selectedAllocations: DailyFefoAllocationItem[],
  qtyByKey: Record<string, number>,
  lotsById: Map<string, InventoryLot>,
): EditedAllocationValidation {
  const lotRequestedSum = new Map<string, number>()
  const requirementEditedSum = new Map<string, number>()

  for (const alloc of selectedAllocations) {
    const qty = roundFefoQty(Math.max(0, qtyByKey[alloc.key] ?? alloc.qty))
    if (qty <= FEFO_EPS) continue
    lotRequestedSum.set(
      alloc.lot_id,
      roundFefoQty((lotRequestedSum.get(alloc.lot_id) ?? 0) + qty),
    )
    requirementEditedSum.set(
      alloc.requirement_key,
      roundFefoQty((requirementEditedSum.get(alloc.requirement_key) ?? 0) + qty),
    )
  }

  const overflowLotIds = new Set<string>()
  for (const [lotId, requested] of lotRequestedSum.entries()) {
    const lot = lotsById.get(lotId)
    if (!lot) continue
    if (requested > lot.quantity_on_hand + FEFO_EPS) {
      overflowLotIds.add(lotId)
    }
  }

  return {
    lotRequestedSum,
    overflowLotIds,
    requirementEditedSum,
    hasLotOverflow: overflowLotIds.size > 0,
  }
}
