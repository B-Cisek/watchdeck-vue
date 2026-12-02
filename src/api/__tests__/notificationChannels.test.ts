import { afterEach, expect, test } from 'bun:test'
import type { InternalAxiosRequestConfig } from 'axios'
import { notificationChannels } from '@/api/notificationChannels'
import type { NotificationChannel, SaveNotificationChannel } from '@/types/notification'
import { api } from '@/utils/api'

const originalAdapter = api.defaults.adapter

function respondWith(data: unknown) {
  const requests: { method?: string; url?: string; body: unknown }[] = []
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    requests.push({
      method: config.method,
      url: config.url,
      body: config.data && JSON.parse(config.data),
    })
    return { status: 200, statusText: '', headers: {}, config, data }
  }
  return requests
}

afterEach(() => {
  api.defaults.adapter = originalAdapter
})

const save: SaveNotificationChannel = {
  name: 'Me',
  type: 'email',
  config: { address: 'me@example.com' },
  enabled: true,
}
const channel: NotificationChannel = { ...save, id: 'n1' }

test('lists channels', async () => {
  const requests = respondWith([channel])

  expect(await notificationChannels.list()).toEqual([channel])
  expect(requests).toEqual([{ method: 'get', url: '/notification-channels', body: undefined }])
})

test('creates a channel', async () => {
  const requests = respondWith(channel)

  expect(await notificationChannels.create(save)).toEqual(channel)
  expect(requests).toEqual([{ method: 'post', url: '/notification-channels', body: save }])
})

test('replaces a channel', async () => {
  const requests = respondWith(channel)

  expect(await notificationChannels.update('n1', save)).toEqual(channel)
  expect(requests).toEqual([{ method: 'put', url: '/notification-channels/n1', body: save }])
})

test('removes a channel', async () => {
  const requests = respondWith(undefined)

  await notificationChannels.remove('n1')
  expect(requests).toEqual([
    { method: 'delete', url: '/notification-channels/n1', body: undefined },
  ])
})
