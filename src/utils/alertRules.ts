import { isAxiosError } from 'axios'
import * as z from 'zod'
import { alertRules } from '@/api/alertRules'
import type { AlertRule, AlertRuleScope, AlertTriggerType, SaveAlertRule } from '@/types/alertRule'
import type { NotificationChannel } from '@/types/notification'

/**
 * A rule as the form edits it: the fields of every trigger of its scope at once, so switching
 * the trigger back and forth keeps what was typed.
 */
export interface AlertRuleDraft {
  /** Unset until the rule is saved. */
  id?: string
  /** Stable across saves, for `v-for` and for the errors of the row. */
  key: string
  trigger: AlertTriggerType
  failures: number | undefined
  afterFailures: number | undefined
  text: string
  caseSensitive: boolean
  pattern: string
  occurrences: number | undefined
  /** Used once occurrences is above 1. */
  windowSeconds: number
  /** On a log trigger, null watches every container of the service. */
  logSourceId: string | null
  channelIds: string[]
  cooldownSeconds: number
  enabled: boolean
}

export const RULE_FIELDS = [
  'trigger',
  'failures',
  'afterFailures',
  'text',
  'pattern',
  'occurrences',
  'windowSeconds',
  'logSourceId',
  'channelIds',
  'cooldownSeconds',
] as const
export type RuleField = (typeof RULE_FIELDS)[number]

/** Messages of one row, by field; `rule` for what belongs to no field. */
export type RuleErrors = Partial<Record<RuleField | 'rule', string>>

export const TRIGGER_SCOPES: Record<AlertTriggerType, AlertRuleScope> = {
  check_failed: 'check',
  check_recovered: 'check',
  log_contains: 'container',
  log_regex: 'container',
}

/** Typed as any trigger: a select's value is typed after its items, and a draft holds any trigger. */
interface TriggerItem {
  label: string
  value: AlertTriggerType
  description?: string
}

export const CHECK_TRIGGER_ITEMS: TriggerItem[] = [
  { label: 'Fails', value: 'check_failed', description: 'This many times in a row' },
  { label: 'Recovers', value: 'check_recovered', description: 'After this many failures' },
]

export const LOG_TRIGGER_ITEMS: TriggerItem[] = [
  { label: 'Contains text', value: 'log_contains' },
  { label: 'Matches regex', value: 'log_regex' },
]

export const WINDOW_ITEMS = [
  { label: '1 min', value: 60 },
  { label: '5 min', value: 300 },
  { label: '15 min', value: 900 },
  { label: '1 h', value: 3600 },
  { label: '24 h', value: 86400 },
]

export const COOLDOWN_ITEMS = [
  { label: 'Off', value: 0 },
  { label: '5 min', value: 300 },
  { label: '15 min', value: 900 },
  { label: '1 h', value: 3600 },
  { label: '24 h', value: 86400 },
]

let lastKey = 0
function nextKey(): string {
  lastKey += 1
  return `rule-${lastKey}`
}

const DEFAULTS = {
  failures: 3,
  afterFailures: 1,
  text: '',
  caseSensitive: false,
  pattern: '',
  occurrences: 1,
  windowSeconds: 300,
  logSourceId: null,
  enabled: true,
}

/** A new rule sent to every enabled channel; one of logs waits 5 minutes before the next alert. */
export function newDraft(scope: AlertRuleScope, channels: NotificationChannel[]): AlertRuleDraft {
  return {
    key: nextKey(),
    ...DEFAULTS,
    trigger: scope === 'check' ? 'check_failed' : 'log_contains',
    channelIds: channels.filter(({ enabled }) => enabled).map(({ id }) => id),
    cooldownSeconds: scope === 'check' ? 0 : 300,
  }
}

export function draftFromRule(rule: AlertRule): AlertRuleDraft {
  const draft: AlertRuleDraft = {
    id: rule.id,
    key: nextKey(),
    ...DEFAULTS,
    trigger: rule.trigger,
    logSourceId: rule.logSourceId,
    channelIds: [...rule.channelIds],
    cooldownSeconds: rule.cooldownSeconds,
    enabled: rule.enabled,
  }

  switch (rule.trigger) {
    case 'check_failed':
      return { ...draft, failures: rule.config.failures }
    case 'check_recovered':
      return { ...draft, afterFailures: rule.config.afterFailures }
    case 'log_contains':
      return {
        ...draft,
        text: rule.config.text,
        caseSensitive: rule.config.caseSensitive,
        occurrences: rule.config.occurrences,
        windowSeconds: rule.config.windowSeconds ?? DEFAULTS.windowSeconds,
      }
    case 'log_regex':
      return {
        ...draft,
        pattern: rule.config.pattern,
        occurrences: rule.config.occurrences,
        windowSeconds: rule.config.windowSeconds ?? DEFAULTS.windowSeconds,
      }
  }
}

/** As PCRE takes it: the same character on both ends, or a pair of brackets, then the flags. */
const DELIMITED = /^(?:([^\w\s\\]).*\1|\(.*\)|\{.*\}|\[.*\]|<.*>)[a-zA-Z]*$/s

const common = {
  channelIds: z.array(z.string()).min(1, 'Choose at least one channel'),
  cooldownSeconds: z.number(),
  enabled: z.boolean(),
}
const occurrences = z
  .number('Count is required')
  .int('Use a whole number')
  .min(1, 'Use 1 to 10000')
  .max(10000, 'Use 1 to 10000')

/** Same rules as the API, so a valid form is saved without a round trip of errors. */
const draftSchema = z.discriminatedUnion('trigger', [
  z.object({
    ...common,
    trigger: z.literal('check_failed'),
    failures: z
      .number('Count is required')
      .int('Use a whole number')
      .min(1, 'Use 1 to 100')
      .max(100, 'Use 1 to 100'),
  }),
  z.object({
    ...common,
    trigger: z.literal('check_recovered'),
    afterFailures: z
      .number('Count is required')
      .int('Use a whole number')
      .min(1, 'Use 1 to 100')
      .max(100, 'Use 1 to 100'),
  }),
  z.object({
    ...common,
    trigger: z.literal('log_contains'),
    text: z.string().min(1, 'Text is required').max(500, 'Use 500 characters or fewer'),
    occurrences,
  }),
  z.object({
    ...common,
    trigger: z.literal('log_regex'),
    // The API checks the pattern itself; delimiters are the usual mistake.
    pattern: z
      .string()
      .min(1, 'Pattern is required')
      .max(500, 'Use 500 characters or fewer')
      .regex(DELIMITED, 'Wrap it in delimiters, e.g. /error \\d+/i'),
    occurrences,
  }),
])

/** Errors of each draft by its key; empty when every draft can be saved. */
export function validateDrafts(drafts: AlertRuleDraft[]): Record<string, RuleErrors> {
  const result: Record<string, RuleErrors> = {}

  for (const draft of drafts) {
    const parsed = draftSchema.safeParse(draft)
    if (parsed.success) {
      continue
    }

    const errors: RuleErrors = {}
    for (const issue of parsed.error.issues) {
      const field = RULE_FIELDS.find((name) => name === issue.path[0]) ?? 'rule'
      errors[field] ??= issue.message
    }
    result[draft.key] = errors
  }

  return result
}

/** The request body of a valid draft. A check rule gets the check, a log rule its container. */
export function ruleRequest(draft: AlertRuleDraft, checkId?: string): SaveAlertRule {
  const common = {
    channelIds: draft.channelIds,
    cooldownSeconds: draft.cooldownSeconds,
    enabled: draft.enabled,
  }
  const check = { ...common, checkId: checkId ?? null, logSourceId: null }
  const log = { ...common, checkId: null, logSourceId: draft.logSourceId }
  const occurrences = draft.occurrences ?? 1
  const windowSeconds = occurrences > 1 ? draft.windowSeconds : null

  switch (draft.trigger) {
    case 'check_failed':
      return { ...check, trigger: draft.trigger, config: { failures: draft.failures ?? 0 } }
    case 'check_recovered':
      return {
        ...check,
        trigger: draft.trigger,
        config: { afterFailures: draft.afterFailures ?? 0 },
      }
    case 'log_contains':
      return {
        ...log,
        trigger: draft.trigger,
        config: {
          text: draft.text,
          caseSensitive: draft.caseSensitive,
          occurrences,
          windowSeconds,
        },
      }
    case 'log_regex':
      return {
        ...log,
        trigger: draft.trigger,
        config: { pattern: draft.pattern, occurrences, windowSeconds },
      }
  }
}

function sameRequest(a: SaveAlertRule, b: SaveAlertRule): boolean {
  const normalized = (rule: SaveAlertRule) =>
    JSON.stringify({ ...rule, channelIds: [...rule.channelIds].sort() })
  return normalized(a) === normalized(b)
}

/** Key of the errors that belong to no row, e.g. of a rule that could not be removed. */
export const LIST_ERRORS = ''

/**
 * The API's 422 messages of a rule request, by the field of the row they belong to:
 * `config.failures` is `failures`, `channelIds[1]` is `channelIds`. Null for any other error.
 */
function apiErrors(error: unknown): RuleErrors | null {
  if (!isAxiosError<{ errors?: Record<string, string[]> } | undefined>(error)) {
    return null
  }
  const errors = error.response?.status === 422 ? error.response.data?.errors : undefined
  if (!errors || typeof errors !== 'object') {
    return null
  }

  const result: RuleErrors = {}
  for (const [path, messages] of Object.entries(errors)) {
    const name = path.replace(/^config\./, '').replace(/\[\d+\]$/, '')
    const field = RULE_FIELDS.find((candidate) => candidate === name) ?? 'rule'
    const message = Array.isArray(messages) ? messages[0] : undefined
    if (message) {
      result[field] ??= message
    }
  }
  return result
}

export interface SyncResult {
  /** The drafts again, those created now with their id, so a retry does not create them twice. */
  drafts: AlertRuleDraft[]
  /** The rules as saved, those that failed left as they were. */
  rules: AlertRule[]
  errors: Record<string, RuleErrors>
}

/**
 * Saves the drafts as the rules of the service: removes the rules no longer drafted, creates the
 * new drafts and updates the changed ones. One failing rule does not stop the others.
 */
export async function syncRules(
  serviceId: string,
  saved: AlertRule[],
  drafts: AlertRuleDraft[],
  checkId?: string,
): Promise<SyncResult> {
  const errors: Record<string, RuleErrors> = {}
  const rules: AlertRule[] = []
  const kept = new Set(drafts.flatMap(({ id }) => (id ? [id] : [])))

  for (const rule of saved.filter(({ id }) => !kept.has(id))) {
    try {
      await alertRules.remove(rule.id)
    } catch {
      rules.push(rule)
      errors[LIST_ERRORS] = { rule: 'Could not remove a rule. Please try again.' }
    }
  }

  const result: AlertRuleDraft[] = []
  for (const draft of drafts) {
    const request = ruleRequest(draft, checkId)
    const current = saved.find(({ id }) => id === draft.id)

    try {
      if (current && sameRequest(request, ruleRequest(draftFromRule(current), checkId))) {
        rules.push(current)
        result.push(draft)
        continue
      }

      const rule = current
        ? await alertRules.update(current.id, request)
        : await alertRules.create(serviceId, request)
      rules.push(rule)
      result.push({ ...draft, id: rule.id })
    } catch (e) {
      if (current) {
        rules.push(current)
      }
      result.push(draft)
      errors[draft.key] = apiErrors(e) ?? { rule: 'Could not save this rule. Please try again.' }
    }
  }

  return { drafts: result, rules, errors }
}
