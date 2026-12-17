import type { AlertRule, AlertTrigger } from '@/types/alertRule'
import type { Check } from '@/types/check'
import type { LogSource } from '@/types/log'
import type { NotificationChannel } from '@/types/notification'
import { formatSeconds } from '@/utils/checks'

/** `a`, `a and b`, `a, b and c`. */
export function joinNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? ''
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

function times(occurrences: number, windowSeconds: number | null): string {
  return occurrences > 1 && windowSeconds
    ? ` ${occurrences} times in ${formatSeconds(windowSeconds)}`
    : ''
}

/** When the rule sends an alert, as one sentence: "When it fails 3 times in a row". */
export function ruleSentence(trigger: AlertTrigger): string {
  switch (trigger.trigger) {
    case 'check_failed': {
      const { failures } = trigger.config
      return failures > 1 ? `When it fails ${failures} times in a row` : 'When it fails'
    }
    case 'check_recovered': {
      const { afterFailures } = trigger.config
      return afterFailures > 1
        ? `When it is back up after ${afterFailures} or more failures`
        : 'When it is back up'
    }
    case 'log_contains': {
      const { text, caseSensitive, occurrences, windowSeconds } = trigger.config
      const match = caseSensitive ? ' (match case)' : ''
      return `When a line contains “${text}”${match}${times(occurrences, windowSeconds)}`
    }
    case 'log_regex': {
      const { pattern, occurrences, windowSeconds } = trigger.config
      return `When a line matches ${pattern}${times(occurrences, windowSeconds)}`
    }
  }
}

/** Where the alert goes and how long it then stays quiet. */
export function ruleDelivery(
  rule: Pick<AlertRule, 'channelIds' | 'cooldownSeconds'>,
  channels: NotificationChannel[],
): string {
  const names = rule.channelIds.flatMap((id) => {
    const channel = channels.find((candidate) => candidate.id === id)
    if (!channel) {
      return []
    }
    return [channel.enabled ? channel.name : `${channel.name} (off)`]
  })
  const to = names.length ? `To ${joinNames(names)}.` : 'To no channel, so nothing is sent.'
  return rule.cooldownSeconds > 0
    ? `${to} Then quiet for ${formatSeconds(rule.cooldownSeconds)}.`
    : to
}

export function sourceLabel(source: LogSource): string {
  return source.host ? `${source.containerName} on ${source.host}` : source.containerName
}

/** What a log rule watches. */
export function logRuleSubject(rule: AlertRule, sources: LogSource[]): string {
  if (rule.logSourceId === null) {
    return 'Every container'
  }
  const source = sources.find(({ id }) => id === rule.logSourceId)
  return source ? sourceLabel(source) : 'A removed container'
}

export interface WatchSummary {
  checks: { total: number; paused: number }
  /** `waiting`: names of containers that have sent no line yet. */
  containers: { total: number; waiting: string[] }
  alerts: { total: number; off: number }
}

/** What a service has set up, and what of it needs attention. */
export function watchSummary(
  checks: Check[],
  sources: LogSource[],
  rules: AlertRule[],
): WatchSummary {
  return {
    checks: { total: checks.length, paused: checks.filter(({ enabled }) => !enabled).length },
    containers: {
      total: sources.length,
      waiting: sources
        .filter(({ lastLogAt }) => !lastLogAt)
        .map(({ containerName }) => containerName),
    },
    alerts: { total: rules.length, off: rules.filter(({ enabled }) => !enabled).length },
  }
}

/** The state of a service's checks in a sentence; null when it has none. */
export function statusSentence(checks: Check[]): string | null {
  const running = checks.filter(({ enabled }) => enabled)
  if (!running.length) {
    return checks.length ? 'Every check is paused.' : null
  }

  const named = (status: Check['status']) =>
    running.filter((check) => check.status === status).map(({ name }) => name)
  const down = named('down')
  const pending = named('pending')
  const up = named('up').length

  if (down.length) {
    const others = up === 1 ? ' 1 other check passes.' : up > 1 ? ` ${up} other checks pass.` : ''
    return `${joinNames(down)} ${down.length === 1 ? 'is' : 'are'} down.${others}`
  }
  if (pending.length) {
    return `Waiting for the first result of ${joinNames(pending)}.`
  }
  return running.length === 1 ? 'Its check passes.' : `All ${running.length} checks pass.`
}
