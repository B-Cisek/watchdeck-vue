import type { CheckStatsState } from '@/composables/useCheckStats'
import type { CheckStats, StatsBucket } from '@/types/check'
import type { ServiceOverview, ServiceState } from '@/utils/overview'
import { joinNames } from '@/utils/serviceSetup'

/**
 * The stats of a service from those of its checks: the runs of each bucket added up, so a bucket
 * where one check failed shows as partly down. Buckets line up from the newest one.
 * `undefined` while a check still loads, `'error'` when none loaded, `null` without checks.
 */
export function combineStats(states: CheckStatsState[]): CheckStatsState | null {
  if (!states.length) {
    return null
  }
  if (states.some((state) => state === undefined)) {
    return undefined
  }
  const loaded = states.filter((state): state is CheckStats => !!state && state !== 'error')
  if (!loaded.length) {
    return 'error'
  }

  const longest = loaded.reduce((a, b) => (b.buckets.length > a.buckets.length ? b : a))
  const buckets = longest.buckets.map((bucket, index): StatsBucket => {
    const fromEnd = longest.buckets.length - index
    let total = 0
    let ok = 0
    for (const stats of loaded) {
      const match = stats.buckets[stats.buckets.length - fromEnd]
      total += match?.total ?? 0
      ok += match?.ok ?? 0
    }
    return {
      from: bucket.from,
      total,
      ok,
      uptime: total ? ok / total : null,
      avgMs: null,
      p95Ms: null,
    }
  })

  const total = loaded.reduce((sum, stats) => sum + stats.total, 0)
  const ok = loaded.reduce((sum, stats) => sum + stats.ok, 0)
  return { ...longest, total, ok, uptime: total ? ok / total : null, avgMs: null, buckets }
}

export interface FleetSummary {
  title: string
  description?: string
  /** The state that needs attention most. */
  tone: ServiceState
}

const services = (n: number) => (n === 1 ? 'service' : 'services')

/** The state of every service in a sentence, naming those that need attention. */
export function fleetSummary(items: ServiceOverview[]): FleetSummary {
  const named = (state: ServiceState) =>
    items.filter((item) => item.state === state).map(({ service }) => service.name)
  const down = named('down')
  const stale = named('stale')
  const pending = named('pending')
  const up = named('up').length
  const unmonitored = named('unmonitored')

  if (down.length) {
    const others = up ? ` ${up} other ${services(up)} ${up === 1 ? 'is' : 'are'} up.` : ''
    return {
      title: `${joinNames(down)} ${down.length === 1 ? 'is' : 'are'} down.${others}`,
      ...(stale.length && { description: `No recent results for ${joinNames(stale)}.` }),
      tone: 'down',
    }
  }
  if (stale.length) {
    return {
      title: `No recent results for ${joinNames(stale)}.`,
      description: 'Statuses may be out of date. Check that the scheduler worker is running.',
      tone: 'stale',
    }
  }
  if (pending.length) {
    return { title: `Waiting for the first results of ${joinNames(pending)}.`, tone: 'pending' }
  }
  if (up) {
    const title =
      up === 1
        ? `${items.find((i) => i.state === 'up')!.service.name} is up.`
        : `All ${up} monitored services are up.`
    return {
      title,
      ...(unmonitored.length && {
        description: `${joinNames(unmonitored)} ${unmonitored.length === 1 ? 'has' : 'have'} no checks yet.`,
      }),
      tone: 'up',
    }
  }
  return {
    title: 'Nothing is monitored yet.',
    description: 'Open a service and add its first check.',
    tone: 'unmonitored',
  }
}
