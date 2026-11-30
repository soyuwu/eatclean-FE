import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getFeaturedPackages, getMealCatalog, saveSelectedPlanDraft } from './api'
import type { SelectedPlanDraft } from './api'
import { getRemainingTimeUntilMidnight } from './schedule'

export const mealCatalogKeys = {
  all: ['meal-catalog'] as const,
  featured: ['meal-catalog', 'featured-packages'] as const,
}

export function useMealCatalog() {
  return useQuery({
    queryKey: mealCatalogKeys.all,
    queryFn: ({ signal }) => getMealCatalog(signal),
    staleTime: 1000 * 60 * 5,
  })
}

export function useFeaturedPackages() {
  return useQuery({
    queryKey: mealCatalogKeys.featured,
    queryFn: ({ signal }) => getFeaturedPackages(signal),
    staleTime: 1000 * 60 * 5,
  })
}

export function persistPlanSelection(draft: SelectedPlanDraft): void {
  saveSelectedPlanDraft(draft)
}

export function useMidnightCountdown(intervalMs = 30_000): {
  now: Date
  remainingText: string
} {
  const [now, setNow] = useState<Date>(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])

  return {
    now,
    remainingText: getRemainingTimeUntilMidnight(now),
  }
}
