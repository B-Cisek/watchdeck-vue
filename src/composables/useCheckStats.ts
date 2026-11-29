import { ref, watch, type Ref } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { checks as checksApi } from '@/api/checks'
import type { CheckStats, StatsRange } from '@/types/check'

/** `undefined` while the first load runs, `'error'` when it failed. */
export type CheckStatsState = CheckStats | 'error' | undefined

/**
 * Stats of the given checks for the chosen range, refreshed every minute.
 * A check whose stats fail to load does not hide the others.
 */
export function useCheckStats(checkIds: () => string[], range: Ref<StatsRange>) {
  const stats = ref<Record<string, CheckStatsState>>({})
  // Only the latest load may write, so a slow answer for an older range is dropped.
  let latest = 0

  async function load({ keep }: { keep: boolean }) {
    const ids = checkIds()
    const current = ++latest
    if (!keep) {
      stats.value = {}
    }

    const results = await Promise.allSettled(ids.map((id) => checksApi.stats(id, range.value)))
    if (current !== latest) {
      return
    }

    stats.value = Object.fromEntries(
      ids.map((id, index) => {
        const result = results[index]!
        if (result.status === 'fulfilled') {
          return [id, result.value]
        }
        // A refresh that failed keeps what was already shown.
        return [id, keep ? (stats.value[id] ?? 'error') : 'error']
      }),
    )
  }

  watch(range, () => load({ keep: false }))
  // A new range is a different chart, but a new or removed check leaves the others as they are.
  watch(
    () => checkIds().join(),
    () => load({ keep: true }),
    { immediate: true },
  )

  useIntervalFn(() => {
    if (!document.hidden) {
      load({ keep: true })
    }
  }, 60_000)

  return { stats }
}
