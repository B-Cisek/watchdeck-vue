<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useCheckStats } from '@/composables/useCheckStats'
import { useServicePage } from '@/composables/useServicePage'
import type { Check, StatsRange } from '@/types/check'
import { checkTarget, formatSeconds } from '@/utils/checks'
import { ruleDelivery, ruleSentence } from '@/utils/serviceSetup'
import { formatUptime, STATS_RANGES } from '@/utils/stats'

const page = useServicePage()
const { service, checks, rules, channels, actions } = page
const base = computed(() => `/services/${page.serviceId.value}`)

const range = ref<StatsRange>('24h')
const { stats } = useCheckStats(() => checks.value.map(({ id }) => id), range)

/** The check picked; until then, or once it is gone, the first one down, else the first one. */
const pickedId = ref<string>()
const selected = computed(
  () =>
    checks.value.find(({ id }) => id === pickedId.value) ??
    checks.value.find((check) => check.enabled && check.status === 'down') ??
    checks.value[0],
)

const selectedRules = computed(() =>
  rules.value.filter(({ checkId }) => checkId === selected.value?.id),
)

function uptimeOf(check: Check): string {
  const state = stats.value[check.id]
  return state && state !== 'error' ? formatUptime(state.uptime) : ''
}

function expects(check: Check): string {
  return check.type === 'http'
    ? `${check.config.method}, status ${check.config.expectedStatus}`
    : 'An open port'
}

function menuItems(check: Check): DropdownMenuItem[][] {
  return [
    [
      { label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => actions.editCheck(check) },
      {
        label: check.enabled ? 'Pause' : 'Resume',
        icon: check.enabled ? 'i-lucide-pause' : 'i-lucide-play',
        onSelect: () => page.setCheckEnabled(check, !check.enabled),
      },
      { label: 'Alerts', icon: 'i-lucide-bell', onSelect: () => actions.editCheckAlerts(check) },
    ],
    [
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => actions.deleteCheck(check),
      },
    ],
  ]
}
</script>

<template>
  <UEmpty
    v-if="!checks.length"
    size="lg"
    icon="i-lucide-activity"
    title="No checks yet"
    :description="`A check calls a URL or a port of ${service?.name} and tells you when it stops answering.`"
    :actions="[{ label: 'Add check', icon: 'i-lucide-plus', onClick: actions.addCheck }]"
  />

  <div v-else class="space-y-4">
    <div class="flex flex-wrap items-center gap-3">
      <p class="min-w-0 flex-1 basis-64 text-muted">
        Requests WatchDeck sends to {{ service?.name }} from outside, to see if it answers.
      </p>
      <UTabs
        v-model="range"
        :items="STATS_RANGES"
        :content="false"
        size="sm"
        color="neutral"
        aria-label="Range of uptime and response time"
        class="w-auto"
      />
    </div>

    <ul
      class="divide-y divide-default overflow-hidden rounded-lg ring ring-default"
      aria-label="Checks"
    >
      <li
        v-for="check in checks"
        :key="check.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-4"
        :class="selected?.id === check.id ? 'bg-elevated' : 'hover:bg-elevated/50'"
      >
        <ServicesStatusBadge :status="check.enabled ? check.status : 'paused'" size="md" />
        <button
          type="button"
          :aria-pressed="selected?.id === check.id"
          class="min-w-0 flex-1 basis-40 cursor-pointer rounded-sm text-left focus-visible:outline-2 focus-visible:outline-primary"
          @click="pickedId = check.id"
        >
          <span class="block truncate font-medium text-highlighted">{{ check.name }}</span>
          <span class="block truncate text-sm text-muted">{{ checkTarget(check) }}</span>
        </button>
        <div class="order-last w-full md:order-none md:w-60">
          <ServicesUptimeStrip :stats="stats[check.id]" :name="check.name" />
        </div>
        <span class="hidden w-14 text-right text-muted tabular-nums sm:inline">{{
          uptimeOf(check)
        }}</span>
        <ServicesCheckedAt
          v-if="check.enabled"
          :last-checked-at="check.lastCheckedAt"
          class="hidden w-40 text-right text-sm whitespace-nowrap text-muted lg:inline"
        />
        <span v-else class="hidden w-40 text-right text-sm whitespace-nowrap text-muted lg:inline"
          >Paused</span
        >
        <UDropdownMenu :items="menuItems(check)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis-vertical"
            color="neutral"
            variant="ghost"
            :aria-label="`Actions for ${check.name}`"
          />
        </UDropdownMenu>
      </li>
    </ul>

    <UCard
      v-if="selected"
      :key="selected.id"
      :ui="{
        header: 'flex flex-wrap items-center gap-x-3 gap-y-2',
        body: 'grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
      }"
    >
      <template #header>
        <h2 class="font-semibold text-highlighted">{{ selected.name }}</h2>
        <UBadge :label="selected.type.toUpperCase()" color="neutral" variant="outline" />
        <span class="min-w-0 truncate text-sm text-muted">{{ checkTarget(selected) }}</span>
        <div class="ms-auto flex gap-2">
          <UButton
            label="Edit"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
            @click="actions.editCheck(selected)"
          />
          <UButton
            :label="selected.enabled ? 'Pause' : 'Resume'"
            :icon="selected.enabled ? 'i-lucide-pause' : 'i-lucide-play'"
            color="neutral"
            variant="outline"
            @click="page.setCheckEnabled(selected, !selected.enabled)"
          />
        </div>
      </template>

      <div class="space-y-4">
        <dl class="flex flex-wrap gap-x-8 gap-y-2">
          <div>
            <dt class="text-sm text-muted">Expects</dt>
            <dd>{{ expects(selected) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-muted">Every</dt>
            <dd>{{ formatSeconds(selected.intervalSeconds) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-muted">Timeout</dt>
            <dd>{{ formatSeconds(selected.timeoutSeconds) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-muted">Last run</dt>
            <dd>
              <ServicesCheckedAt
                v-if="selected.enabled"
                :last-checked-at="selected.lastCheckedAt"
                class="first-letter:uppercase"
              />
              <template v-else>Paused, not run until resumed</template>
            </dd>
          </div>
        </dl>
        <ServicesCheckStats :stats="stats[selected.id]" :range="range" />
      </div>

      <section :aria-labelledby="`alerts-${selected.id}`" class="space-y-3">
        <h3 :id="`alerts-${selected.id}`" class="text-sm text-muted">Alerts for this check</h3>
        <USkeleton v-if="page.rulesStatus.value === 'loading'" class="h-16" />
        <p v-else-if="page.rulesStatus.value === 'error'" class="text-muted">
          Could not load the alerts.
        </p>
        <ul v-else-if="selectedRules.length" class="space-y-2">
          <li
            v-for="rule in selectedRules"
            :key="rule.id"
            class="rounded-md px-3 py-2 ring ring-default"
            :class="!rule.enabled && 'text-muted'"
          >
            <p :class="rule.enabled && 'text-highlighted'">
              {{ ruleSentence(rule) }}<template v-if="!rule.enabled"> (off)</template>
            </p>
            <p class="text-sm text-muted">{{ ruleDelivery(rule, channels) }}</p>
          </li>
        </ul>
        <p v-else class="text-muted">Nobody is told when this check fails.</p>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
          <UButton
            :label="selectedRules.length ? 'Edit alerts' : 'Add alert'"
            :icon="selectedRules.length ? 'i-lucide-pencil' : 'i-lucide-bell-plus'"
            color="neutral"
            variant="outline"
            @click="actions.editCheckAlerts(selected)"
          />
          <UButton :to="`${base}/alerts`" label="All alerts" color="neutral" variant="link" />
        </div>
      </section>
    </UCard>
  </div>
</template>
