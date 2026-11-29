import { afterEach, expect, test } from 'bun:test'
import type { InternalAxiosRequestConfig } from 'axios'
import { checks } from '@/api/checks'
import type { Check, CreateCheck } from '@/types/check'
import { api } from '@/utils/api'

const originalAdapter = api.defaults.adapter

function respondWith(data: unknown) {
  const requests: { method?: string; url?: string; params?: unknown; body: unknown }[] = []
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    requests.push({
      method: config.method,
      url: config.url,
      params: config.params,
      body: config.data && JSON.parse(config.data),
    })
    return { status: 200, statusText: '', headers: {}, config, data }
  }
  return requests
}

afterEach(() => {
  api.defaults.adapter = originalAdapter
})

const create: CreateCheck = {
  name: 'Database',
  type: 'tcp',
  config: { host: 'shop-db', port: 5432 },
  intervalSeconds: 60,
  timeoutSeconds: 5,
  enabled: true,
}
const check: Check = {
  ...create,
  id: 'c1',
  serviceId: 's1',
  status: 'pending',
  lastCheckedAt: null,
}

test('lists checks', async () => {
  const requests = respondWith([check])

  expect(await checks.list()).toEqual([check])
  expect(requests).toEqual([{ method: 'get', url: '/checks', body: undefined }])
})

test('creates a check of a service', async () => {
  const requests = respondWith(check)

  expect(await checks.create('s1', create)).toEqual(check)
  expect(requests).toEqual([{ method: 'post', url: '/services/s1/checks', body: create }])
})

test('replaces a check', async () => {
  const requests = respondWith(check)

  expect(await checks.update('c1', create)).toEqual(check)
  expect(requests).toEqual([{ method: 'put', url: '/checks/c1', body: create }])
})

test('gets the stats of a check for a range', async () => {
  const stats = {
    range: '7d',
    bucketSeconds: 14400,
    from: '2026-11-22T16:00:00+00:00',
    to: '2026-11-29T16:00:00+00:00',
    total: 0,
    ok: 0,
    uptime: null,
    avgMs: null,
    buckets: [],
  }
  const requests = respondWith(stats)

  expect(await checks.stats('c1', '7d')).toEqual(stats)
  expect(requests).toEqual([
    { method: 'get', url: '/checks/c1/stats', params: { range: '7d' }, body: undefined },
  ])
})

test('removes a check', async () => {
  const requests = respondWith(undefined)

  await checks.remove('c1')
  expect(requests).toEqual([{ method: 'delete', url: '/checks/c1', body: undefined }])
})
