import { computed, inject, provide, ref, watch, type InjectionKey } from 'vue'
import { alertRules as alertRulesApi } from '@/api/alertRules'
import { checks as checksApi } from '@/api/checks'
import { notificationChannels } from '@/api/notificationChannels'
import type { AlertRule } from '@/types/alertRule'
import type { Check, CreateCheck } from '@/types/check'
import type { NotificationChannel } from '@/types/notification'
import { draftFromRule, ruleRequest } from '@/utils/alertRules'
import { checksByService, serviceStatus } from '@/utils/checks'
import { sortChannels } from '@/utils/notifications'
import { useLogSources } from './useLogSources'
import { useMonitoring } from './useMonitoring'

/** What the tabs of a service page ask the page to open; the page owns the modals. */
export interface ServicePageActions {
  addCheck(): void
  editCheck(check: Check): void
  deleteCheck(check: Check): void
  editCheckAlerts(check: Check): void
  addContainer(): void
  editLogAlerts(): void
  rename(): void
  remove(): void
}

function checkRequest(check: Check, enabled: boolean): CreateCheck {
  const { name, intervalSeconds, timeoutSeconds } = check
  const common = { name, intervalSeconds, timeoutSeconds, enabled }
  return check.type === 'http'
    ? { ...common, type: 'http', config: check.config }
    : { ...common, type: 'tcp', config: check.config }
}

/**
 * Everything the tabs of one service show: the service, its checks, containers and alert rules,
 * plus the channels to name in the rules. Loaded once by the page, shared with every tab.
 */
function createServicePage(serviceId: () => string, actions: ServicePageActions) {
  const toast = useToast()
  const monitoring = useMonitoring()
  const logSources = useLogSources(serviceId)

  const service = computed(() => monitoring.services.value.find(({ id }) => id === serviceId()))
  const checks = computed(() => checksByService(monitoring.checks.value).get(serviceId()) ?? [])
  const status = computed(() => serviceStatus(checks.value))

  const rules = ref<AlertRule[]>([])
  const channels = ref<NotificationChannel[]>([])
  const rulesStatus = ref<'loading' | 'ready' | 'error'>('loading')
  let rulesLoad = 0

  async function loadRules() {
    const id = serviceId()
    const current = ++rulesLoad
    // A reload after a save keeps the list on screen instead of flashing a skeleton.
    if (rulesStatus.value !== 'ready') {
      rulesStatus.value = 'loading'
    }
    try {
      const [ruleList, channelList] = await Promise.all([
        alertRulesApi.list({ serviceId: id }),
        notificationChannels.list(),
      ])
      if (current !== rulesLoad) {
        return
      }
      rules.value = ruleList
      channels.value = sortChannels(channelList)
      rulesStatus.value = 'ready'
    } catch {
      if (current === rulesLoad) {
        rulesStatus.value = 'error'
      }
    }
  }

  watch(
    serviceId,
    () => {
      rulesStatus.value = 'loading'
      loadRules()
    },
    { immediate: true },
  )

  function saveCheck(saved: Check) {
    const list = monitoring.checks.value
    monitoring.checks.value = list.some(({ id }) => id === saved.id)
      ? list.map((check) => (check.id === saved.id ? saved : check))
      : [...list, saved]
  }

  function forgetCheck(removed: Check) {
    monitoring.checks.value = monitoring.checks.value.filter(({ id }) => id !== removed.id)
    rules.value = rules.value.filter(({ checkId }) => checkId !== removed.id)
  }

  async function setCheckEnabled(check: Check, enabled: boolean) {
    try {
      saveCheck(await checksApi.update(check.id, checkRequest(check, enabled)))
      toast.add({
        title: enabled ? 'Check resumed' : 'Check paused',
        description: check.name,
        icon: 'i-lucide-check',
        color: 'success',
      })
    } catch {
      toast.add({
        title: `Could not ${enabled ? 'resume' : 'pause'} ${check.name}`,
        description: 'Please try again.',
        icon: 'i-lucide-circle-alert',
        color: 'error',
      })
    }
  }

  async function setRuleEnabled(rule: AlertRule, enabled: boolean) {
    const request = ruleRequest({ ...draftFromRule(rule), enabled }, rule.checkId ?? undefined)
    // Shown right away; put back if the save fails.
    rules.value = rules.value.map((r) => (r.id === rule.id ? { ...r, enabled } : r))
    try {
      const saved = await alertRulesApi.update(rule.id, request)
      rules.value = rules.value.map((r) => (r.id === saved.id ? saved : r))
    } catch {
      rules.value = rules.value.map((r) => (r.id === rule.id ? rule : r))
      toast.add({
        title: `Could not turn the alert ${enabled ? 'on' : 'off'}`,
        description: 'Please try again.',
        icon: 'i-lucide-circle-alert',
        color: 'error',
      })
    }
  }

  return {
    serviceId: computed(serviceId),
    service,
    services: monitoring.services,
    checks,
    status,
    loadStatus: monitoring.status,
    load: monitoring.load,
    saveCheck,
    forgetCheck,
    setCheckEnabled,
    sources: logSources.sources,
    sourcesStatus: logSources.status,
    loadSources: logSources.load,
    addSource: logSources.addSource,
    rules,
    channels,
    rulesStatus,
    loadRules,
    setRuleEnabled,
    actions,
  }
}

export type ServicePage = ReturnType<typeof createServicePage>

const KEY: InjectionKey<ServicePage> = Symbol('service-page')

/** Creates the state of a service page and shares it with its tabs. */
export function provideServicePage(
  serviceId: () => string,
  actions: ServicePageActions,
): ServicePage {
  const page = createServicePage(serviceId, actions)
  provide(KEY, page)
  return page
}

/** The state of the service page this tab is shown in. */
export function useServicePage(): ServicePage {
  const page = inject(KEY)
  if (!page) {
    throw new Error('useServicePage() is only available inside a service page')
  }
  return page
}
