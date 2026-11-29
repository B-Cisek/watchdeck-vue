import { describe, expect, test } from 'bun:test'
import type { StatsBucket } from '@/types/check'
import {
  bucketLabel,
  bucketState,
  bucketSummary,
  formatMs,
  formatUptime,
  niceCeil,
  rangeDescription,
  responseTimeRuns,
} from '@/utils/stats'

function bucket(total: number, ok: number, avgMs: number | null = null): StatsBucket {
  return {
    from: '2026-11-29T12:00:00',
    total,
    ok,
    uptime: total ? ok / total : null,
    avgMs,
    p95Ms: avgMs,
  }
}

describe('bucketState', () => {
  test('tells an unchecked bucket from a down one', () => {
    expect(bucketState(bucket(0, 0))).toBe('empty')
    expect(bucketState(bucket(3, 0))).toBe('down')
  })

  test('is partial as soon as one check failed', () => {
    expect(bucketState(bucket(30, 29))).toBe('partial')
    expect(bucketState(bucket(30, 30))).toBe('up')
  })
})

describe('bucketSummary', () => {
  test('says how many checks failed', () => {
    expect(bucketSummary(bucket(0, 0))).toBe('Not checked')
    expect(bucketSummary(bucket(30, 30))).toBe('All 30 up')
    expect(bucketSummary(bucket(30, 28))).toBe('2 of 30 failed')
    expect(bucketSummary(bucket(2, 0))).toBe('2 of 2 failed')
  })
})

describe('formatUptime', () => {
  test('never rounds a failure up to 100%', () => {
    expect(formatUptime(0.99999)).toBe('99.99%')
    expect(formatUptime(1)).toBe('100%')
  })

  test('keeps two decimals', () => {
    expect(formatUptime(0.5)).toBe('50.00%')
    expect(formatUptime(0)).toBe('0.00%')
  })

  test('has no number without data', () => {
    expect(formatUptime(null)).toBe('No data')
  })
})

describe('formatMs', () => {
  test('switches to seconds from one second', () => {
    expect(formatMs(120)).toBe('120 ms')
    expect(formatMs(1540)).toBe('1.5 s')
    expect(formatMs(12_400)).toBe('12 s')
    expect(formatMs(null)).toBe('–')
  })
})

describe('bucketLabel', () => {
  test('shows the time span of a bucket shorter than a day', () => {
    expect(bucketLabel(bucket(1, 1), 1800)).toBe('29 Nov, 12:00–12:30')
  })

  test('shows only the date of a whole day', () => {
    expect(bucketLabel(bucket(1, 1), 86_400)).toBe('29 Nov')
  })
})

test('describes each range', () => {
  expect(rangeDescription('24h')).toBe('Last 24 hours')
  expect(rangeDescription('90d')).toBe('Last 90 days')
})

describe('niceCeil', () => {
  test('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceCeil(87)).toBe(100)
    expect(niceCeil(120)).toBe(200)
    expect(niceCeil(260)).toBe(500)
    expect(niceCeil(500)).toBe(500)
    expect(niceCeil(4)).toBe(5)
  })

  test('has a scale without any value', () => {
    expect(niceCeil(0)).toBe(1)
  })
})

describe('responseTimeRuns', () => {
  test('breaks the line where nothing succeeded', () => {
    const buckets = [
      bucket(1, 1, 100),
      bucket(1, 1, 120),
      bucket(1, 0),
      bucket(0, 0),
      bucket(1, 1, 90),
    ]

    expect(responseTimeRuns(buckets)).toEqual([
      [
        { index: 0, ms: 100 },
        { index: 1, ms: 120 },
      ],
      [{ index: 4, ms: 90 }],
    ])
  })

  test('has no runs without response times', () => {
    expect(responseTimeRuns([bucket(0, 0), bucket(2, 0)])).toEqual([])
  })
})
