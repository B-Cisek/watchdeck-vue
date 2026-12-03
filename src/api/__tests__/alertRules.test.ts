import { afterEach, expect, test } from 'bun:test'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { alertRules } from '@/api/alertRules'
import type { AlertRule, SaveAlertRule } from '@/types/alertRule'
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

function failWith(status: number) {
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const response = { status, statusText: '', headers: {}, config, data: {} }
    throw new AxiosError('failed', undefined, config, undefined, response)
  }
}

afterEach(() => {
  api.defaults.adapter = originalAdapter
})

const save: SaveAlertRule = {
  trigger: 'check_failed',
  config: { failures: 3 },
  checkId: 'c1',
  channelIds: ['ch1'],
  cooldownSeconds: 0,
  enabled: true,
}
const rule: AlertRule = {
  ...save,
  id: 'r1',
  serviceId: 's1',
  scope: 'check',
  checkId: 'c1',
  logSourceId: null,
  lastFiredAt: null,
}

test('lists the rules of a check', async () => {
  const requests = respondWith([rule])

  expect(await alertRules.list({ checkId: 'c1' })).toEqual([rule])
  expect(requests).toEqual([
    { method: 'get', url: '/alert-rules', params: { checkId: 'c1' }, body: undefined },
  ])
})

test('lists every rule without a filter', async () => {
  const requests = respondWith([])

  await alertRules.list()
  expect(requests).toEqual([{ method: 'get', url: '/alert-rules', params: {}, body: undefined }])
})

test('creates a rule of a service', async () => {
  const requests = respondWith(rule)

  expect(await alertRules.create('s1', save)).toEqual(rule)
  expect(requests).toEqual([{ method: 'post', url: '/services/s1/alert-rules', body: save }])
})

test('replaces a rule', async () => {
  const requests = respondWith(rule)

  expect(await alertRules.update('r1', save)).toEqual(rule)
  expect(requests).toEqual([{ method: 'put', url: '/alert-rules/r1', body: save }])
})

test('removes a rule', async () => {
  const requests = respondWith(undefined)

  await alertRules.remove('r1')
  expect(requests).toEqual([{ method: 'delete', url: '/alert-rules/r1', body: undefined }])
})

test('a rule that is already gone counts as removed', async () => {
  failWith(404)

  await expect(alertRules.remove('r1')).resolves.toBeUndefined()
})
