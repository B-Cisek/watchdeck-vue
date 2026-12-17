import { describe, expect, test } from 'bun:test'
import type { CheckStats, StatsBucket } from '@/types/check'
import type { Service } from '@/types/service'
import { combineStats, fleetSummary } from '@/utils/fleet'
import type { ServiceOverview, ServiceState } from '@/utils/overview'

function bucket(from: string, total: number, ok: number): StatsBucket {
  return { from, total, ok, uptime: total ? ok / total : null, avgMs: null, p95Ms: null }
}

function stats(buckets: StatsBucket[]): CheckStats {
  const total = buckets.reduce((sum, b) => sum + b.total, 0)
  const ok = buckets.reduce((sum, b) => sum + b.ok, 0)
  return {
    range: '24h',
    bucketSeconds: 1800,
    from: buckets[0]?.from ?? '',
    to: '',
    total,
    ok,
    uptime: total ? ok / total : null,
    avgMs: null,
    buckets,
  }
}

describe('combineStats', () => {
  test('adds up the runs of each bucket and the uptime', () => {
    const combined = combineStats([
      stats([bucket('a', 10, 10), bucket('b', 10, 0)]),
      stats([bucket('a', 10, 10), bucket('b', 10, 10)]),
    ])

    expect(combined).not.toBeUndefined()
    expect(combined).not.toBe('error')
    const result = combined as CheckStats
    expect(result.buckets.map(({ total, ok }) => [total, ok])).toEqual([
      [20, 20],
      [20, 10],
    ])
    expect(result.uptime).toBe(0.75)
  })

  test('lines up buckets from the newest when a check has fewer', () => {
    const result = combineStats([
      stats([bucket('a', 1, 1), bucket('b', 1, 1)]),
      stats([bucket('b', 1, 0)]),
    ]) as CheckStats

    expect(result.buckets.map(({ total, ok }) => [total, ok])).toEqual([
      [1, 1],
      [2, 1],
    ])
  })

  test('waits until every check is loaded', () => {
    expect(combineStats([stats([bucket('a', 1, 1)]), undefined])).toBeUndefined()
  })

  test('leaves out checks that failed to load', () => {
    const result = combineStats([stats([bucket('a', 4, 3)]), 'error']) as CheckStats
    expect(result.uptime).toBe(0.75)
  })

  test('is an error when no check loaded', () => {
    expect(combineStats(['error', 'error'])).toBe('error')
  })

  test('is null without checks', () => {
    expect(combineStats([])).toBeNull()
  })
})

describe('fleetSummary', () => {
  function item(name: string, state: ServiceState): ServiceOverview {
    const service: Service = { id: name, name, group: null }
    return { service, state, up: 0, total: state === 'unmonitored' ? 0 : 1 }
  }

  test('names the services that are down', () => {
    expect(
      fleetSummary([item('Shop', 'down'), item('Mail', 'up'), item('Database', 'up')]),
    ).toEqual({ title: 'Shop is down. 2 other services are up.', tone: 'down' })
  })

  test('names several services that are down', () => {
    expect(fleetSummary([item('Shop', 'down'), item('Mail', 'down')]).title).toBe(
      'Shop and Mail are down.',
    )
  })

  test('tells to check the scheduler when results are old', () => {
    expect(fleetSummary([item('Shop', 'stale'), item('Mail', 'up')])).toEqual({
      title: 'No recent results for Shop.',
      description: 'Statuses may be out of date. Check that the scheduler worker is running.',
      tone: 'stale',
    })
  })

  test('waits for first results', () => {
    expect(fleetSummary([item('Shop', 'pending')]).title).toBe(
      'Waiting for the first results of Shop.',
    )
  })

  test('says all are up and counts those without checks', () => {
    expect(
      fleetSummary([item('Shop', 'up'), item('Mail', 'up'), item('Billing', 'unmonitored')]),
    ).toEqual({
      title: 'All 2 monitored services are up.',
      description: 'Billing has no checks yet.',
      tone: 'up',
    })
  })

  test('says when one service is up', () => {
    expect(fleetSummary([item('Shop', 'up')]).title).toBe('Shop is up.')
  })

  test('says when nothing is monitored', () => {
    expect(fleetSummary([item('Billing', 'unmonitored')])).toEqual({
      title: 'Nothing is monitored yet.',
      description: 'Open a service and add its first check.',
      tone: 'unmonitored',
    })
  })
})
