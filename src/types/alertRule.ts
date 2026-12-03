/** What a rule watches: one check, or the logs of a container or of every container of a service. */
export type AlertRuleScope = 'check' | 'container'

export interface CheckFailedTrigger {
  trigger: 'check_failed'
  /** Failures in a row that send the alert; one alert per run of failures. */
  config: { failures: number }
}

export interface CheckRecoveredTrigger {
  trigger: 'check_recovered'
  /** A success after fewer failures in a row is not a recovery. */
  config: { afterFailures: number }
}

export interface LogContainsTrigger {
  trigger: 'log_contains'
  config: {
    text: string
    caseSensitive: boolean
    occurrences: number
    /** Required when occurrences is above 1. */
    windowSeconds: number | null
  }
}

export interface LogRegexTrigger {
  trigger: 'log_regex'
  config: {
    /** PCRE with its delimiters, e.g. `/error \d+/i`. */
    pattern: string
    occurrences: number
    windowSeconds: number | null
  }
}

export type AlertTrigger =
  CheckFailedTrigger | CheckRecoveredTrigger | LogContainsTrigger | LogRegexTrigger
export type AlertTriggerType = AlertTrigger['trigger']

export type SaveAlertRule = AlertTrigger & {
  /** Required by a check trigger. */
  checkId?: string | null
  /** On a log trigger, null watches every container of the service. */
  logSourceId?: string | null
  channelIds: string[]
  /** After an alert, no other one is sent for this long. */
  cooldownSeconds: number
  /** A disabled rule is kept but sends nothing. */
  enabled: boolean
}

export type AlertRule = AlertTrigger & {
  id: string
  serviceId: string
  scope: AlertRuleScope
  checkId: string | null
  logSourceId: string | null
  channelIds: string[]
  cooldownSeconds: number
  enabled: boolean
  lastFiredAt: string | null
}

/** Both left out: every rule. */
export interface AlertRulesFilter {
  checkId?: string
  /** Every rule of the service: of its checks and of its containers. */
  serviceId?: string
}
