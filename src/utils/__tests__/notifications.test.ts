import { describe, expect, test } from 'bun:test'
import type { NotificationChannel } from '@/types/notification'
import { channelSchema, channelTarget, sortChannels } from '@/utils/notifications'

const WEBHOOK = 'https://discord.com/api/webhooks/123456/abc-DEF_789'

describe('channelSchema', () => {
  test('accepts an email channel and trims it', () => {
    const result = channelSchema.parse({
      name: ' Me ',
      type: 'email',
      config: { address: ' me@example.com ' },
      enabled: true,
    })

    expect(result).toEqual({
      name: 'Me',
      type: 'email',
      config: { address: 'me@example.com' },
      enabled: true,
    })
  })

  test('keeps only the config of the chosen type', () => {
    const result = channelSchema.parse({
      name: 'Ops',
      type: 'discord',
      config: { address: 'me@example.com', webhookUrl: WEBHOOK },
      enabled: false,
    })

    expect(result.config).toEqual({ webhookUrl: WEBHOOK })
  })

  test.each([
    ['blank name', { name: '  ' }, 'name'],
    ['too long name', { name: 'a'.repeat(101) }, 'name'],
    ['invalid email', { config: { address: 'me' } }, 'config.address'],
    [
      'other webhook host',
      { type: 'discord', config: { webhookUrl: 'https://evil.com/api/webhooks/1/a' } },
      'config.webhookUrl',
    ],
  ])('rejects %s', (_, changes, path) => {
    const result = channelSchema.safeParse({
      name: 'Me',
      type: 'email',
      config: { address: 'me@example.com' },
      enabled: true,
      ...changes,
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([path])
  })
})

describe('channelTarget', () => {
  test('shows the address of an email channel', () => {
    expect(channelTarget({ type: 'email', config: { address: 'me@example.com' } })).toBe(
      'me@example.com',
    )
  })

  test('shows a webhook without its token', () => {
    expect(channelTarget({ type: 'discord', config: { webhookUrl: WEBHOOK } })).toBe(
      'Webhook 123456',
    )
  })
})

test('sortChannels sorts by name, ignoring case', () => {
  const channel = (name: string): NotificationChannel => ({
    id: name,
    name,
    type: 'email',
    config: { address: 'me@example.com' },
    enabled: true,
  })

  expect(
    sortChannels([channel('ops'), channel('Alerts'), channel('me')]).map(({ name }) => name),
  ).toEqual(['Alerts', 'me', 'ops'])
})
