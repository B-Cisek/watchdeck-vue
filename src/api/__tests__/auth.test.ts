import { afterEach, expect, test } from 'bun:test'
import type { InternalAxiosRequestConfig } from 'axios'
import { auth } from '@/api/auth'
import { api } from '@/utils/api'

const originalAdapter = api.defaults.adapter

afterEach(() => {
  api.defaults.adapter = originalAdapter
})

// The first page waits for this request, so a hanging server must not block it forever.
test('me gives up after 10 seconds', async () => {
  let timeout: number | undefined
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    timeout = config.timeout
    return { status: 200, statusText: '', headers: {}, config, data: {} }
  }

  await auth.me()

  expect(timeout).toBe(10_000)
})

test('changePassword sends the current and the new password', async () => {
  let request: { method?: string; url?: string; data?: unknown } = {}
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    request = { method: config.method, url: config.url, data: JSON.parse(config.data) }
    return { status: 204, statusText: '', headers: {}, config, data: '' }
  }

  await auth.changePassword('old-secret', 'new-secret')

  expect(request).toEqual({
    method: 'put',
    url: '/me/password',
    data: { currentPassword: 'old-secret', newPassword: 'new-secret' },
  })
})

test('changeEmail sends the current password and returns the updated user', async () => {
  const user = { id: '1', email: 'new@example.com', roles: ['ROLE_USER'] }
  let request: { method?: string; url?: string; data?: unknown } = {}
  api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    request = { method: config.method, url: config.url, data: JSON.parse(config.data) }
    return { status: 200, statusText: '', headers: {}, config, data: user }
  }

  expect(await auth.changeEmail('secret', 'new@example.com')).toEqual(user)
  expect(request).toEqual({
    method: 'put',
    url: '/me/email',
    data: { currentPassword: 'secret', email: 'new@example.com' },
  })
})
