import { describe, expect, test } from 'bun:test'
import type { LogLine } from '@/types/log'
import { filterLogs, logSourceSchema, logTopic, mergeLines } from '@/utils/logs'

const started: LogLine = {
  id: 1,
  sourceId: 'app',
  container: 'shop-app',
  loggedAt: '2026-11-25T10:00:00Z',
  stream: 'stdout',
  message: 'Server started',
}
const failed: LogLine = {
  id: 2,
  sourceId: 'db',
  container: 'shop-db',
  loggedAt: '2026-11-25T10:00:01Z',
  stream: 'stderr',
  message: 'Connection refused',
}
const lines = [started, failed]

describe('filterLogs', () => {
  test('keeps every line without filters', () => {
    expect(filterLogs(lines, { query: '  ', stream: 'all' })).toEqual(lines)
  })

  test('keeps lines of one stream', () => {
    expect(filterLogs(lines, { query: '', stream: 'stderr' })).toEqual([failed])
  })

  test('finds lines by message', () => {
    expect(filterLogs(lines, { query: ' REFUSED ', stream: 'all' })).toEqual([failed])
  })

  test('applies both filters', () => {
    expect(filterLogs(lines, { query: 'started', stream: 'stderr' })).toEqual([])
  })
})

describe('mergeLines', () => {
  const at = (id: number, loggedAt: string): LogLine => ({ ...started, id, loggedAt })

  test('keeps each line once', () => {
    expect(mergeLines([started, failed], [failed])).toEqual([started, failed])
  })

  test('orders by time, then id, whatever order lines arrive in', () => {
    const late = at(1, '2026-11-25T10:00:02+00:00')
    const early = at(5, '2026-11-25T10:00:01+00:00')
    const sameSecond = at(3, '2026-11-25T10:00:02+00:00')

    expect(mergeLines([late], [sameSecond, early])).toEqual([early, late, sameSecond])
  })

  test('drops the oldest lines beyond the limit', () => {
    expect(mergeLines([started], [failed], 1)).toEqual([failed])
  })
})

test('logTopic matches the topic the API grants', () => {
  expect(logTopic('0193')).toBe('log-sources/0193')
})

describe('logSourceSchema', () => {
  test('trims the values and turns a blank host into null', () => {
    expect(logSourceSchema.parse({ containerName: ' shop-app-1 ', host: '  ' })).toEqual({
      containerName: 'shop-app-1',
      host: null,
    })
  })

  test('keeps a host', () => {
    expect(logSourceSchema.parse({ containerName: 'shop', host: 'vps-1' }).host).toBe('vps-1')
  })

  test.each(['', '-shop', 'shop app', 'shop"x'])('rejects container name %p', (containerName) => {
    expect(logSourceSchema.safeParse({ containerName, host: '' }).success).toBe(false)
  })
})
