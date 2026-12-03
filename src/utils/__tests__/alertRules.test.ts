import { afterEach, describe, expect, test } from 'bun:test'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { AlertRule } from '@/types/alertRule'
import type { NotificationChannel } from '@/types/notification'
import { api } from '@/utils/api'
import {
  draftFromRule,
  LIST_ERRORS,
  newDraft,
  ruleRequest,
  syncRules,
  validateDrafts,
  type AlertRuleDraft,
} from '@/utils/alertRules'

const email: NotificationChannel = {
  id: 'ch1',
  name: 'Me',
  type: 'email',
  config: { address: 'me@example.com' },
  enabled: true,
}
const muted: NotificationChannel = { ...email, id: 'ch2', name: 'Old', enabled: false }

const checkRule: AlertRule = {
  id: 'r1',
  serviceId: 's1',
  scope: 'check',
  trigger: 'check_failed',
  config: { failures: 3 },
  checkId: 'c1',
  logSourceId: null,
  channelIds: ['ch1'],
  cooldownSeconds: 0,
  enabled: true,
  lastFiredAt: null,
}
const logRule: AlertRule = {
  id: 'r2',
  serviceId: 's1',
  scope: 'container',
  trigger: 'log_regex',
  config: { pattern: '/error \\d+/i', occurrences: 5, windowSeconds: 600 },
  checkId: null,
  logSourceId: 'l1',
  channelIds: ['ch1'],
  cooldownSeconds: 300,
  enabled: false,
  lastFiredAt: '2026-12-03T12:00:00+00:00',
}

function draft(changes: Partial<AlertRuleDraft> = {}): AlertRuleDraft {
  return { ...newDraft('check', [email]), ...changes }
}

describe('newDraft', () => {
  test('a check rule alerts after 3 failures on every enabled channel', () => {
    const rule = newDraft('check', [email, muted])

    expect(rule.trigger).toBe('check_failed')
    expect(rule.failures).toBe(3)
    expect(rule.channelIds).toEqual(['ch1'])
    expect(rule.cooldownSeconds).toBe(0)
    expect(rule.id).toBeUndefined()
  })

  test('a log rule watches every container and waits 5 minutes before the next alert', () => {
    const rule = newDraft('container', [email])

    expect(rule.trigger).toBe('log_contains')
    expect(rule.logSourceId).toBeNull()
    expect(rule.cooldownSeconds).toBe(300)
  })

  test('every draft gets its own key', () => {
    expect(newDraft('check', []).key).not.toBe(newDraft('check', []).key)
  })
})

describe('ruleRequest', () => {
  test('a saved rule comes back as the same request', () => {
    expect(ruleRequest(draftFromRule(checkRule), 'c1')).toEqual({
      trigger: 'check_failed',
      config: { failures: 3 },
      checkId: 'c1',
      logSourceId: null,
      channelIds: ['ch1'],
      cooldownSeconds: 0,
      enabled: true,
    })
    expect(ruleRequest(draftFromRule(logRule))).toEqual({
      trigger: 'log_regex',
      config: { pattern: '/error \\d+/i', occurrences: 5, windowSeconds: 600 },
      checkId: null,
      logSourceId: 'l1',
      channelIds: ['ch1'],
      cooldownSeconds: 300,
      enabled: false,
    })
  })

  test('sends only the fields of the chosen trigger', () => {
    const rule = draft({ trigger: 'check_recovered', afterFailures: 2, text: 'typed before' })

    expect(ruleRequest(rule, 'c1').config).toEqual({ afterFailures: 2 })
  })

  test('a single occurrence needs no window', () => {
    const rule = draft({
      trigger: 'log_contains',
      text: 'ERROR',
      occurrences: 1,
      windowSeconds: 900,
    })

    expect(ruleRequest(rule).config).toEqual({
      text: 'ERROR',
      caseSensitive: false,
      occurrences: 1,
      windowSeconds: null,
    })
  })
})

describe('validateDrafts', () => {
  test('a complete draft has no errors', () => {
    expect(validateDrafts([draft()])).toEqual({})
  })

  test.each([
    [{ failures: 0 }, 'failures'],
    [{ failures: undefined }, 'failures'],
    [{ trigger: 'check_recovered' as const, afterFailures: 101 }, 'afterFailures'],
    [{ channelIds: [] }, 'channelIds'],
    [{ trigger: 'log_contains' as const, text: '' }, 'text'],
    [{ trigger: 'log_contains' as const, text: 'x', occurrences: 0 }, 'occurrences'],
    [{ trigger: 'log_regex' as const, pattern: '' }, 'pattern'],
    [{ trigger: 'log_regex' as const, pattern: 'error \\d+' }, 'pattern'],
  ])('reports %o on %s', (changes, field) => {
    const rule = draft(changes)

    expect(Object.keys(validateDrafts([rule])[rule.key] ?? {})).toEqual([field])
  })

  test.each(['/error/', '/error/i', '~5\\d\\d~', '{a|b}x', '#x#u'])(
    'accepts the pattern %s',
    (pattern) => {
      expect(validateDrafts([draft({ trigger: 'log_regex', pattern })])).toEqual({})
    },
  )

  test('reports each draft under its own key', () => {
    const good = draft()
    const bad = draft({ channelIds: [] })

    expect(Object.keys(validateDrafts([good, bad]))).toEqual([bad.key])
  })
})

describe('syncRules', () => {
  const originalAdapter = api.defaults.adapter

  afterEach(() => {
    api.defaults.adapter = originalAdapter
  })

  /** Answers each request with `respond`, or with the error it throws. */
  function server(respond: (method: string, url: string, body: unknown) => unknown) {
    const requests: string[] = []
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const method = config.method ?? 'get'
      const url = config.url ?? ''
      requests.push(`${method} ${url}`)
      const data = respond(method, url, config.data && JSON.parse(config.data))
      return { status: 200, statusText: '', headers: {}, config, data }
    }
    return requests
  }

  function failure(status: number, data: unknown = {}) {
    const config = { headers: {} } as InternalAxiosRequestConfig
    return new AxiosError('failed', undefined, config, undefined, {
      status,
      statusText: '',
      headers: {},
      config,
      data,
    })
  }

  test('creates new drafts, updates changed rules and leaves the rest alone', async () => {
    const unchanged = { ...checkRule, id: 'r3' }
    const changed = { ...draftFromRule(checkRule), failures: 5 }
    const added = draft()
    const requests = server((method, url, body) => ({
      ...checkRule,
      ...(body as object),
      id: method === 'post' ? 'r9' : url.split('/').pop(),
    }))

    const result = await syncRules(
      's1',
      [checkRule, unchanged],
      [changed, draftFromRule(unchanged), added],
      'c1',
    )

    expect(requests).toEqual(['put /alert-rules/r1', 'post /services/s1/alert-rules'])
    expect(result.errors).toEqual({})
    expect(result.drafts.map(({ id }) => id)).toEqual(['r1', 'r3', 'r9'])
    expect(result.rules.map(({ id }) => id)).toEqual(['r1', 'r3', 'r9'])
  })

  test('removes the rules no longer drafted', async () => {
    const requests = server(() => undefined)

    const result = await syncRules('s1', [checkRule], [], 'c1')

    expect(requests).toEqual(['delete /alert-rules/r1'])
    expect(result.rules).toEqual([])
  })

  test('puts the API errors on the fields of the row and saves the other rules', async () => {
    const bad = draft({ trigger: 'log_regex', pattern: '/(error/' })
    const good = draft()
    server((_method, _url, body) => {
      if ((body as { trigger: string }).trigger === 'log_regex') {
        throw failure(422, {
          errors: {
            'config.pattern': ['This value is not a valid regular expression.'],
            'channelIds[0]': ['Notification channel not found.'],
          },
        })
      }
      return { ...checkRule, id: 'r9' }
    })

    const result = await syncRules('s1', [], [bad, good], 'c1')

    expect(result.errors).toEqual({
      [bad.key]: {
        pattern: 'This value is not a valid regular expression.',
        channelIds: 'Notification channel not found.',
      },
    })
    expect(result.drafts.map(({ id }) => id)).toEqual([undefined, 'r9'])
  })

  test('a rule that fails for another reason gets a message on its row', async () => {
    const rule = draft()
    server(() => {
      throw failure(500)
    })

    const result = await syncRules('s1', [], [rule], 'c1')

    expect(result.errors[rule.key]).toEqual({ rule: 'Could not save this rule. Please try again.' })
  })

  test('a rule that cannot be removed is kept for the next try', async () => {
    server(() => {
      throw failure(500)
    })

    const result = await syncRules('s1', [checkRule], [], 'c1')

    expect(result.rules).toEqual([checkRule])
    expect(result.errors[LIST_ERRORS]).toEqual({
      rule: 'Could not remove a rule. Please try again.',
    })
  })
})
