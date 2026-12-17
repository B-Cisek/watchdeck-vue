import { describe, expect, test } from 'bun:test'
import type { AlertRule, AlertTrigger } from '@/types/alertRule'
import type { Check } from '@/types/check'
import type { LogSource } from '@/types/log'
import type { NotificationChannel } from '@/types/notification'
import {
  joinNames,
  logRuleSubject,
  ruleDelivery,
  ruleSentence,
  statusSentence,
  watchSummary,
} from '@/utils/serviceSetup'

function check(overrides: Partial<Check> = {}): Check {
  return {
    id: 'c1',
    serviceId: 's1',
    name: 'Checkout API',
    type: 'http',
    config: { url: 'https://shop.example.com/health', method: 'GET', expectedStatus: 200 },
    intervalSeconds: 30,
    timeoutSeconds: 10,
    enabled: true,
    status: 'up',
    lastCheckedAt: null,
    ...overrides,
  } as Check
}

function source(overrides: Partial<LogSource> = {}): LogSource {
  return {
    id: 'l1',
    serviceId: 's1',
    containerName: 'shop-api',
    host: 'web-1',
    lastLogAt: '2026-12-17T12:00:00Z',
    ...overrides,
  }
}

function rule(trigger: AlertTrigger, overrides: Partial<AlertRule> = {}): AlertRule {
  return {
    ...trigger,
    id: 'r1',
    serviceId: 's1',
    scope: trigger.trigger.startsWith('check') ? 'check' : 'container',
    checkId: null,
    logSourceId: null,
    channelIds: [],
    cooldownSeconds: 0,
    enabled: true,
    lastFiredAt: null,
    ...overrides,
  } as AlertRule
}

describe('joinNames', () => {
  test.each([
    [[], ''],
    [['a'], 'a'],
    [['a', 'b'], 'a and b'],
    [['a', 'b', 'c'], 'a, b and c'],
  ])('joins %p', (names, expected) => {
    expect(joinNames(names)).toBe(expected)
  })
})

describe('ruleSentence', () => {
  test.each<[AlertTrigger, string]>([
    [{ trigger: 'check_failed', config: { failures: 1 } }, 'When it fails'],
    [{ trigger: 'check_failed', config: { failures: 3 } }, 'When it fails 3 times in a row'],
    [{ trigger: 'check_recovered', config: { afterFailures: 1 } }, 'When it is back up'],
    [
      { trigger: 'check_recovered', config: { afterFailures: 2 } },
      'When it is back up after 2 or more failures',
    ],
    [
      {
        trigger: 'log_contains',
        config: { text: 'FATAL', caseSensitive: false, occurrences: 1, windowSeconds: null },
      },
      'When a line contains “FATAL”',
    ],
    [
      {
        trigger: 'log_contains',
        config: { text: 'Error', caseSensitive: true, occurrences: 5, windowSeconds: 60 },
      },
      'When a line contains “Error” (match case) 5 times in 1 min',
    ],
    [
      {
        trigger: 'log_regex',
        config: { pattern: '/5\\d\\d/', occurrences: 20, windowSeconds: 300 },
      },
      'When a line matches /5\\d\\d/ 20 times in 5 min',
    ],
  ])('describes %p', (trigger, expected) => {
    expect(ruleSentence(trigger)).toBe(expected)
  })
})

describe('ruleDelivery', () => {
  const channels = [
    {
      id: 'a',
      name: 'Ops email',
      type: 'email',
      config: { address: 'ops@example.com' },
      enabled: true,
    },
    { id: 'b', name: 'Discord #ops', type: 'discord', config: { webhookUrl: '' }, enabled: false },
  ] as NotificationChannel[]

  test('names the channels and the quiet time', () => {
    expect(ruleDelivery({ channelIds: ['a', 'b'], cooldownSeconds: 900 }, channels)).toBe(
      'To Ops email and Discord #ops (off). Then quiet for 15 min.',
    )
  })

  test('leaves out channels that are gone', () => {
    expect(ruleDelivery({ channelIds: ['a', 'gone'], cooldownSeconds: 0 }, channels)).toBe(
      'To Ops email.',
    )
  })

  test('says when no channel is left', () => {
    expect(ruleDelivery({ channelIds: ['gone'], cooldownSeconds: 0 }, channels)).toBe(
      'To no channel, so nothing is sent.',
    )
  })
})

describe('logRuleSubject', () => {
  const log = {
    trigger: 'log_contains',
    config: { text: 'x', caseSensitive: false, occurrences: 1, windowSeconds: null },
  } as const

  test('names the container and its host', () => {
    expect(logRuleSubject(rule(log, { logSourceId: 'l1' }), [source()])).toBe('shop-api on web-1')
  })

  test('names every container', () => {
    expect(logRuleSubject(rule(log), [source()])).toBe('Every container')
  })

  test('names a container that is gone', () => {
    expect(logRuleSubject(rule(log, { logSourceId: 'gone' }), [source()])).toBe(
      'A removed container',
    )
  })
})

describe('watchSummary', () => {
  test('counts what is set up and what needs attention', () => {
    const summary = watchSummary(
      [check(), check({ id: 'c2', enabled: false })],
      [source(), source({ id: 'l2', containerName: 'shop-worker', lastLogAt: null })],
      [
        rule({ trigger: 'check_failed', config: { failures: 3 } }),
        rule({ trigger: 'check_failed', config: { failures: 3 } }, { id: 'r2', enabled: false }),
      ],
    )

    expect(summary).toEqual({
      checks: { total: 2, paused: 1 },
      containers: { total: 2, waiting: ['shop-worker'] },
      alerts: { total: 2, off: 1 },
    })
  })
})

describe('statusSentence', () => {
  test('is null without checks', () => {
    expect(statusSentence([])).toBeNull()
  })

  test('says every check is paused', () => {
    expect(statusSentence([check({ enabled: false })])).toBe('Every check is paused.')
  })

  test('names the check that is down and counts the passing ones', () => {
    expect(
      statusSentence([
        check({ status: 'down' }),
        check({ id: 'c2', name: 'Storefront' }),
        check({ id: 'c3', name: 'Status page', enabled: false, status: 'down' }),
      ]),
    ).toBe('Checkout API is down. 1 other check passes.')
  })

  test('names several checks that are down', () => {
    expect(
      statusSentence([
        check({ status: 'down' }),
        check({ id: 'c2', name: 'Storefront', status: 'down' }),
        check({ id: 'c3', name: 'Status page' }),
        check({ id: 'c4', name: 'Admin' }),
      ]),
    ).toBe('Checkout API and Storefront are down. 2 other checks pass.')
  })

  test('waits for first results', () => {
    expect(statusSentence([check({ status: 'pending' }), check({ id: 'c2' })])).toBe(
      'Waiting for the first result of Checkout API.',
    )
  })

  test.each([
    [[check()], 'Its check passes.'],
    [[check(), check({ id: 'c2' })], 'All 2 checks pass.'],
  ])('says all pass', (checks, expected) => {
    expect(statusSentence(checks)).toBe(expected)
  })
})
