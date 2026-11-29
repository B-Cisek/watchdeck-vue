import { format } from 'date-fns'
import type { StatsBucket, StatsRange } from '@/types/check'

export const STATS_RANGES = [
  { label: '24h', value: '24h', description: 'Last 24 hours' },
  { label: '7d', value: '7d', description: 'Last 7 days' },
  { label: '30d', value: '30d', description: 'Last 30 days' },
  { label: '90d', value: '90d', description: 'Last 90 days' },
] as const satisfies { label: string; value: StatsRange; description: string }[]

export function rangeDescription(range: StatsRange): string {
  return STATS_RANGES.find(({ value }) => value === range)!.description
}

/** `empty` when nothing ran; `partial` when only some checks of the bucket failed. */
export type BucketState = 'empty' | 'up' | 'partial' | 'down'

export function bucketState({ total, ok }: StatsBucket): BucketState {
  if (total === 0) {
    return 'empty'
  }
  if (ok === total) {
    return 'up'
  }
  return ok === 0 ? 'down' : 'partial'
}

/**
 * Rounded down, so a single failure never shows as 100%.
 * Two decimals, since 99% and 99.9% are a world apart for uptime.
 */
export function formatUptime(uptime: number | null): string {
  if (uptime === null) {
    return 'No data'
  }
  const percent = Math.floor(uptime * 10_000) / 100
  return `${percent.toFixed(percent === 100 ? 0 : 2)}%`
}

export function formatMs(ms: number | null): string {
  if (ms === null) {
    return '–'
  }
  return ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)} s` : `${ms} ms`
}

/** E.g. "29 Nov, 12:00–12:30" for buckets shorter than a day, "29 Nov" for whole days. */
export function bucketLabel(bucket: StatsBucket, bucketSeconds: number): string {
  const from = new Date(bucket.from)
  if (bucketSeconds >= 86_400) {
    return format(from, 'd MMM')
  }
  const to = new Date(from.getTime() + bucketSeconds * 1000)
  return `${format(from, 'd MMM, HH:mm')}–${format(to, 'HH:mm')}`
}

/** What a bar says in words, so it is never told by its colour alone. */
export function bucketSummary(bucket: StatsBucket): string {
  switch (bucketState(bucket)) {
    case 'empty':
      return 'Not checked'
    case 'up':
      return `All ${bucket.total} up`
    default:
      return `${bucket.total - bucket.ok} of ${bucket.total} failed`
  }
}

/** The smallest of 1, 2 or 5 × 10ⁿ at or above `value`, as the top of the response time axis. */
export function niceCeil(value: number): number {
  if (value <= 0) {
    return 1
  }
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((step) => step * magnitude >= value)!
  return step * magnitude
}

/**
 * Runs of consecutive buckets with a response time, as indexes and values.
 * The line breaks where nothing succeeded instead of dropping to zero.
 */
export function responseTimeRuns(buckets: StatsBucket[]): { index: number; ms: number }[][] {
  const runs: { index: number; ms: number }[][] = []
  let current: { index: number; ms: number }[] = []

  buckets.forEach(({ avgMs }, index) => {
    if (avgMs === null) {
      if (current.length) {
        runs.push(current)
      }
      current = []
      return
    }
    current.push({ index, ms: avgMs })
  })
  if (current.length) {
    runs.push(current)
  }

  return runs
}
