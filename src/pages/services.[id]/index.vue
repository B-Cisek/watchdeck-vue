<script setup lang="ts">
import { computed, ref } from 'vue'
import { format, formatDistanceToNowStrict } from 'date-fns'
import { useCheckStats } from '@/composables/useCheckStats'
import { useRecentErrors } from '@/composables/useRecentErrors'
import { useServicePage } from '@/composables/useServicePage'
import type { AlertRule } from '@/types/alertRule'
import type { StatsRange } from '@/types/check'
import { formatUptime } from '@/utils/stats'
import { logRuleSubject, ruleSentence, statusSentence, watchSummary } from '@/utils/serviceSetup'
import { count } from '@/utils/text'

const page = useServicePage()
const { service, checks, status, sources, rules, actions } = page
const base = computed(() => `/services/${page.serviceId.value}`)

const isNew = computed(
  () => page.sourcesStatus.value === 'ready' && !checks.value.length && !sources.value.length,
)

const range = ref<StatsRange>('24h')
const { stats } = useCheckStats(() => checks.value.map(({ id }) => id), range)
const errors = useRecentErrors(() => sources.value)

const sentence = computed(() => statusSentence(checks.value))
const summary = computed(() => watchSummary(checks.value, sources.value, rules.value))

const STATUS_ALERT = {
  down: { color: 'error', icon: 'i-lucide-circle-x' },
  pending: { color: 'neutral', icon: 'i-lucide-loader-circle' },
  up: { color: 'success', icon: 'i-lucide-circle-check' },
} as const
const statusAlert = computed(() =>
  status.value
    ? STATUS_ALERT[status.value]
    : ({ color: 'neutral', icon: 'i-lucide-circle-pause' } as const),
)

function subjectOf(rule: AlertRule): string {
  if (rule.scope === 'check') {
    return checks.value.find(({ id }) => id === rule.checkId)?.name ?? 'A removed check'
  }
  return logRuleSubject(rule, sources.value)
}

const sent = computed(() =>
  rules.value
    .filter((rule): rule is AlertRule & { lastFiredAt: string } => !!rule.lastFiredAt)
    .sort((a, b) => b.lastFiredAt.localeCompare(a.lastFiredAt))
    .slice(0, 5),
)

const watches = computed(() => {
  const { checks: c, containers, alerts } = summary.value
  return [
    {
      label: c.paused ? `${count(c.total, 'check')}, ${c.paused} paused` : count(c.total, 'check'),
      warning: c.total ? undefined : 'Nothing checks whether it answers.',
      to: `${base.value}/checks`,
      action: 'Manage checks',
    },
    {
      label: count(containers.total, 'container'),
      warning: containers.waiting.length
        ? `${containers.waiting.join(', ')} ${containers.waiting.length === 1 ? 'has' : 'have'} sent no lines yet.`
        : undefined,
      to: `${base.value}/logs`,
      action: 'Manage logs',
    },
    {
      label: alerts.off
        ? `${count(alerts.total, 'alert')}, ${alerts.off} off`
        : count(alerts.total, 'alert'),
      warning: alerts.total ? undefined : 'Nobody is told when something breaks.',
      to: `${base.value}/alerts`,
      action: 'Manage alerts',
    },
  ]
})

const steps = computed(() => [
  {
    title: 'Add a health check',
    description: `WatchDeck calls a URL or a port of ${service.value?.name} and tells you when it stops answering.`,
    label: 'Add check',
    onClick: actions.addCheck,
  },
  {
    title: 'Add a container',
    description: `Read the Docker logs of ${service.value?.name} here instead of over SSH. You get a Vector config to put on its host.`,
    label: 'Add container',
    onClick: actions.addContainer,
  },
  {
    title: 'Add an alert',
    description: 'Get an email or a Discord message when a check fails or a log line shows up.',
    hint: 'Needs a check or a container first.',
  },
])

function uptimeOf(checkId: string): string {
  const state = stats.value[checkId]
  return state && state !== 'error' ? formatUptime(state.uptime) : ''
}
</script>

<template>
  <div
    v-if="page.sourcesStatus.value === 'loading'"
    class="space-y-4"
    role="status"
    aria-label="Loading overview"
  >
    <USkeleton class="h-16 w-full" />
    <div class="grid gap-4 lg:grid-cols-2">
      <USkeleton v-for="i in 4" :key="i" class="h-48" />
    </div>
  </div>

  <section v-else-if="isNew" aria-labelledby="setup-title" class="w-full max-w-3xl space-y-4">
    <div>
      <h2 id="setup-title" class="text-xl font-semibold text-highlighted">
        Set up how {{ service?.name }} is watched
      </h2>
      <p class="text-muted">Nothing watches it yet. Start with a check, a container, or both.</p>
    </div>

    <ol class="divide-y divide-default rounded-lg ring ring-default">
      <li
        v-for="(step, index) in steps"
        :key="step.title"
        class="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5"
      >
        <span
          class="grid size-8 shrink-0 place-items-center rounded-full font-semibold ring-2"
          :class="step.onClick ? 'text-primary ring-primary' : 'text-muted ring-accented'"
        >
          {{ index + 1 }}
        </span>
        <div class="min-w-0 flex-1 basis-64">
          <h3 class="font-semibold" :class="step.onClick ? 'text-highlighted' : 'text-muted'">
            {{ step.title }}
          </h3>
          <p class="text-muted">{{ step.description }}</p>
          <p v-if="step.hint" class="text-sm text-dimmed">{{ step.hint }}</p>
        </div>
        <UButton
          v-if="step.onClick"
          :label="step.label"
          icon="i-lucide-plus"
          :color="index === 0 ? 'primary' : 'neutral'"
          :variant="index === 0 ? 'solid' : 'outline'"
          @click="step.onClick"
        />
      </li>
    </ol>
    <p class="text-sm text-muted">
      Later you find each of these in its own tab: Checks, Logs and Alerts.
    </p>
  </section>

  <div v-else class="space-y-4">
    <UAlert
      v-if="sentence"
      :color="statusAlert.color"
      variant="subtle"
      :icon="statusAlert.icon"
      :title="sentence"
      :actions="
        status === 'down' && sources.length
          ? [{ label: 'Open logs', color: 'neutral', variant: 'outline', to: `${base}/logs` }]
          : []
      "
      :ui="{ title: 'text-base' }"
    />

    <div class="grid items-start gap-4 lg:grid-cols-2">
      <UCard :ui="{ header: 'flex items-center justify-between gap-2', body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">Checks, last 24 hours</h2>
          <ULink :to="`${base}/checks`" class="text-sm">All checks</ULink>
        </template>
        <ul v-if="checks.length" class="divide-y divide-default">
          <li
            v-for="check in checks"
            :key="check.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6"
          >
            <ServicesStatusBadge :status="check.enabled ? check.status : 'paused'" />
            <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{
              check.name
            }}</span>
            <div class="order-last w-full sm:order-none sm:w-52">
              <ServicesUptimeStrip :stats="stats[check.id]" :name="check.name" />
            </div>
            <span class="w-14 shrink-0 text-right tabular-nums text-muted">
              {{ uptimeOf(check.id) }}
            </span>
          </li>
        </ul>
        <div v-else class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <p class="text-muted">No checks yet.</p>
          <UButton
            label="Add check"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="actions.addCheck"
          />
        </div>
      </UCard>

      <UCard :ui="{ header: 'flex items-center justify-between gap-2', body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">Latest error lines</h2>
          <ULink v-if="sources.length" :to="`${base}/logs`" class="text-sm">Open logs</ULink>
        </template>
        <div
          v-if="!sources.length"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"
        >
          <p class="text-muted">No containers yet.</p>
          <UButton
            label="Add container"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="actions.addContainer"
          />
        </div>
        <USkeleton v-else-if="errors.status.value === 'loading'" class="m-4 h-32" />
        <p v-else-if="errors.status.value === 'error'" class="px-4 py-4 text-muted sm:px-6">
          Could not load the logs.
          <UButton label="Retry" color="neutral" variant="link" class="p-0" @click="errors.load" />
        </p>
        <p v-else-if="!errors.lines.value.length" class="px-4 py-4 text-muted sm:px-6">
          No stderr lines among the newest lines of each container.
        </p>
        <ul v-else class="divide-y divide-default">
          <li
            v-for="line in errors.lines.value"
            :key="line.id"
            class="space-y-0.5 px-4 py-3 sm:px-6"
          >
            <p class="flex gap-3 text-sm text-muted">
              <time :datetime="line.loggedAt">{{ format(line.loggedAt, 'MMM d HH:mm:ss') }}</time>
              <span class="font-mono">{{ line.container }}</span>
            </p>
            <p class="font-mono text-sm wrap-anywhere text-error">{{ line.message }}</p>
          </li>
        </ul>
      </UCard>

      <UCard :ui="{ header: 'flex items-center justify-between gap-2', body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">Alerts sent</h2>
          <ULink :to="`${base}/alerts`" class="text-sm">All alerts</ULink>
        </template>
        <ul v-if="sent.length" class="divide-y divide-default">
          <li
            v-for="rule in sent"
            :key="rule.id"
            class="flex flex-wrap gap-x-4 gap-y-0.5 px-4 py-3 sm:px-6"
          >
            <span class="min-w-0 flex-1 basis-64">
              <span class="font-medium text-highlighted">{{ subjectOf(rule) }}</span>
              <span class="block text-sm text-muted">{{ ruleSentence(rule) }}</span>
            </span>
            <time :datetime="rule.lastFiredAt" class="text-sm text-muted">
              {{ formatDistanceToNowStrict(rule.lastFiredAt, { addSuffix: true }) }}
            </time>
          </li>
        </ul>
        <p v-else class="px-4 py-4 text-muted sm:px-6">No alert sent yet.</p>
      </UCard>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <h2 class="font-semibold text-highlighted">What {{ service?.name }} watches</h2>
        </template>
        <ul class="divide-y divide-default">
          <li
            v-for="item in watches"
            :key="item.to"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-6"
            :class="item.warning && 'bg-warning/10'"
          >
            <UIcon
              :name="item.warning ? 'i-lucide-triangle-alert' : 'i-lucide-check'"
              class="size-5 shrink-0"
              :class="item.warning ? 'text-warning' : 'text-success'"
            />
            <div class="min-w-0 flex-1 basis-48">
              <p class="text-highlighted">{{ item.label }}</p>
              <p v-if="item.warning" class="text-sm text-muted">{{ item.warning }}</p>
            </div>
            <ULink :to="item.to" class="text-sm">{{ item.action }}</ULink>
          </li>
        </ul>
      </UCard>
    </div>
  </div>
</template>
