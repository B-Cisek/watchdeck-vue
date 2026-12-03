import { ref } from 'vue'
import { alertRules } from '@/api/alertRules'
import { notificationChannels } from '@/api/notificationChannels'
import type { AlertRule, AlertRuleScope, AlertRulesFilter } from '@/types/alertRule'
import type { NotificationChannel } from '@/types/notification'
import {
  draftFromRule,
  syncRules,
  TRIGGER_SCOPES,
  validateDrafts,
  type AlertRuleDraft,
  type RuleErrors,
} from '@/utils/alertRules'
import { sortChannels } from '@/utils/notifications'

/** The notification rules a modal edits: those of one check, or the log rules of a service. */
export function useAlertRules(scope: AlertRuleScope) {
  const channels = ref<NotificationChannel[]>([])
  const saved = ref<AlertRule[]>([])
  const drafts = ref<AlertRuleDraft[]>([])
  const errors = ref<Record<string, RuleErrors>>({})
  const status = ref<'loading' | 'ready' | 'error'>('ready')
  let loads = 0

  /** The channels, and the rules matching the filter; none for a check not added yet. */
  async function load(filter: AlertRulesFilter | null) {
    const load = ++loads
    status.value = 'loading'
    saved.value = []
    drafts.value = []
    errors.value = {}
    try {
      const [channelList, ruleList] = await Promise.all([
        notificationChannels.list(),
        filter ? alertRules.list(filter) : Promise.resolve([]),
      ])
      // The modal may have been opened on another check meanwhile.
      if (load !== loads) {
        return
      }
      channels.value = sortChannels(channelList)
      saved.value = ruleList.filter(({ trigger }) => TRIGGER_SCOPES[trigger] === scope)
      drafts.value = saved.value.map(draftFromRule)
      status.value = 'ready'
    } catch {
      if (load === loads) {
        status.value = 'error'
      }
    }
  }

  /** Shows the errors of the drafts; true when all of them can be saved. */
  function validate(): boolean {
    errors.value = validateDrafts(drafts.value)
    return Object.keys(errors.value).length === 0
  }

  /** True when every rule was saved; otherwise the errors are shown on their rows. */
  async function save(serviceId: string, checkId?: string): Promise<boolean> {
    const result = await syncRules(serviceId, saved.value, drafts.value, checkId)
    saved.value = result.rules
    drafts.value = result.drafts
    errors.value = result.errors
    return Object.keys(result.errors).length === 0
  }

  return { channels, drafts, errors, status, load, validate, save }
}
