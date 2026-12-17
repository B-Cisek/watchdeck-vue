<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDistanceToNowStrict } from 'date-fns'
import { useServicePage } from '@/composables/useServicePage'
import type { AlertRule } from '@/types/alertRule'
import { logRuleSubject, ruleDelivery, ruleSentence } from '@/utils/serviceSetup'

const page = useServicePage()
const { service, checks, sources, rules, channels, actions } = page

const filter = ref<'all' | 'checks' | 'logs'>('all')
const filterItems = computed(() => [
  { label: `All ${rules.value.length}`, value: 'all' },
  { label: 'Checks', value: 'checks' },
  { label: 'Logs', value: 'logs' },
])

const byCheck = computed(() =>
  checks.value.map((check) => ({
    check,
    rules: rules.value.filter(({ checkId }) => checkId === check.id),
  })),
)
const logRules = computed(() => rules.value.filter(({ scope }) => scope === 'container'))

const sent = computed(() =>
  rules.value
    .filter((rule): rule is AlertRule & { lastFiredAt: string } => !!rule.lastFiredAt)
    .sort((a, b) => b.lastFiredAt.localeCompare(a.lastFiredAt))
    .slice(0, 8),
)

function subjectOf(rule: AlertRule): string {
  if (rule.scope === 'check') {
    return checks.value.find(({ id }) => id === rule.checkId)?.name ?? 'A removed check'
  }
  return logRuleSubject(rule, sources.value)
}
</script>

<template>
  <USkeleton
    v-if="page.rulesStatus.value === 'loading'"
    class="h-96"
    role="status"
    aria-label="Loading alerts"
  />

  <UAlert
    v-else-if="page.rulesStatus.value === 'error'"
    role="alert"
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    title="Could not load the alerts"
    :actions="[
      {
        label: 'Retry',
        icon: 'i-lucide-refresh-cw',
        color: 'neutral',
        variant: 'outline',
        onClick: page.loadRules,
      },
    ]"
  />

  <UEmpty
    v-else-if="!checks.length && !sources.length"
    size="lg"
    icon="i-lucide-bell"
    title="Nothing to alert on yet"
    :description="`Add a check or a container to ${service?.name} first, then choose who gets told when it breaks.`"
  />

  <div v-else class="flex flex-col gap-6 xl:flex-row">
    <div class="min-w-0 flex-1 space-y-4">
      <div class="flex flex-wrap items-center gap-3">
        <p class="min-w-0 flex-1 basis-64 text-muted">
          Who gets told, and when. Each alert watches one check, one container, or every container
          of {{ service?.name }}.
        </p>
        <UTabs
          v-model="filter"
          :items="filterItems"
          :content="false"
          size="sm"
          color="neutral"
          aria-label="Show alerts of"
          class="w-auto"
        />
      </div>

      <UAlert
        v-if="!channels.length"
        color="warning"
        variant="subtle"
        icon="i-lucide-bell-off"
        title="No notification channels yet"
        description="Alerts need somewhere to go. Add an email or Discord channel first."
        :actions="[
          {
            label: 'Add a channel',
            color: 'neutral',
            variant: 'outline',
            to: '/settings/notifications',
          },
        ]"
      />

      <template v-if="filter !== 'logs'">
        <UCard
          v-for="{ check, rules: checkRules } in byCheck"
          :key="check.id"
          :ui="{ header: 'flex flex-wrap items-center gap-x-3 gap-y-2', body: 'p-0 sm:p-0' }"
        >
          <template #header>
            <h2 class="font-semibold text-highlighted">{{ check.name }}</h2>
            <span class="text-sm text-muted">Check</span>
            <UButton
              :label="checkRules.length ? 'Edit' : 'Add alert'"
              :icon="checkRules.length ? 'i-lucide-pencil' : 'i-lucide-bell-plus'"
              color="neutral"
              variant="outline"
              size="sm"
              class="ms-auto"
              @click="actions.editCheckAlerts(check)"
            />
          </template>
          <ul v-if="checkRules.length" class="divide-y divide-default">
            <ServicesAlertRuleRow
              v-for="rule in checkRules"
              :key="rule.id"
              :sentence="ruleSentence(rule)"
              :delivery="ruleDelivery(rule, channels)"
              :enabled="rule.enabled"
              @update:enabled="(enabled) => page.setRuleEnabled(rule, enabled)"
            />
          </ul>
          <p v-else class="px-4 py-3 text-muted sm:px-6">Nobody is told when this check fails.</p>
        </UCard>
      </template>

      <UCard
        v-if="filter !== 'checks' && sources.length"
        :ui="{ header: 'flex flex-wrap items-center gap-x-3 gap-y-2', body: 'p-0 sm:p-0' }"
      >
        <template #header>
          <h2 class="font-semibold text-highlighted">Container logs</h2>
          <span class="text-sm text-muted">{{ sources.length }} containers</span>
          <UButton
            :label="logRules.length ? 'Edit' : 'Add alert'"
            :icon="logRules.length ? 'i-lucide-pencil' : 'i-lucide-bell-plus'"
            color="neutral"
            variant="outline"
            size="sm"
            class="ms-auto"
            @click="actions.editLogAlerts"
          />
        </template>
        <ul v-if="logRules.length" class="divide-y divide-default">
          <ServicesAlertRuleRow
            v-for="rule in logRules"
            :key="rule.id"
            :subject="logRuleSubject(rule, sources)"
            :sentence="ruleSentence(rule)"
            :delivery="ruleDelivery(rule, channels)"
            :enabled="rule.enabled"
            @update:enabled="(enabled) => page.setRuleEnabled(rule, enabled)"
          />
        </ul>
        <p v-else class="px-4 py-3 text-muted sm:px-6">Nobody is told what these logs say.</p>
      </UCard>
    </div>

    <aside aria-labelledby="alerts-sent" class="w-full shrink-0 space-y-3 xl:w-80">
      <h2 id="alerts-sent" class="font-semibold text-highlighted">Sent lately</h2>
      <ol v-if="sent.length" class="divide-y divide-default">
        <li v-for="rule in sent" :key="rule.id" class="py-2.5">
          <p class="text-sm text-muted">
            {{ formatDistanceToNowStrict(rule.lastFiredAt, { addSuffix: true }) }}
          </p>
          <p class="text-highlighted">{{ subjectOf(rule) }}</p>
          <p class="text-sm text-muted">{{ ruleSentence(rule) }}</p>
        </li>
      </ol>
      <p v-else class="text-muted">No alert sent yet.</p>
      <p class="text-sm text-muted">
        Where alerts go is set in
        <ULink to="/settings/notifications" class="text-primary">notification channels</ULink>.
      </p>
    </aside>
  </div>
</template>
