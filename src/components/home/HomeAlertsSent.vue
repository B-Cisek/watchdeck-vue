<script setup lang="ts">
import { computed } from 'vue'
import { formatDistanceToNowStrict } from 'date-fns'
import type { AlertRule } from '@/types/alertRule'
import type { Check } from '@/types/check'
import type { Service } from '@/types/service'
import { ruleSentence } from '@/utils/serviceSetup'

/** The alerts sent last, across every service. */
const props = defineProps<{ rules: AlertRule[]; services: Service[]; checks: Check[] }>()

const sent = computed(() =>
  props.rules
    .filter((rule): rule is AlertRule & { lastFiredAt: string } => !!rule.lastFiredAt)
    .sort((a, b) => b.lastFiredAt.localeCompare(a.lastFiredAt))
    .slice(0, 6)
    .map((rule) => ({
      rule,
      service: props.services.find(({ id }) => id === rule.serviceId),
      subject:
        rule.scope === 'check'
          ? (props.checks.find(({ id }) => id === rule.checkId)?.name ?? 'A removed check')
          : 'Container logs',
    })),
)
</script>

<template>
  <ol
    v-if="sent.length"
    class="divide-y divide-default overflow-hidden rounded-lg ring ring-default"
  >
    <li v-for="{ rule, service, subject } in sent" :key="rule.id">
      <ULink
        :to="service ? `/services/${service.id}/alerts` : '/services'"
        class="flex flex-col gap-0.5 px-4 py-3 hover:bg-elevated/50 focus-visible:-outline-offset-2"
      >
        <span class="flex items-baseline gap-2">
          <span class="min-w-0 truncate font-medium text-highlighted">
            {{ service?.name ?? 'A removed service' }}
          </span>
          <time :datetime="rule.lastFiredAt" class="ms-auto shrink-0 text-sm text-muted">
            {{ formatDistanceToNowStrict(rule.lastFiredAt, { addSuffix: true }) }}
          </time>
        </span>
        <span class="text-sm text-default">{{ subject }}</span>
        <span class="text-sm text-muted">{{ ruleSentence(rule) }}</span>
      </ULink>
    </li>
  </ol>
  <p v-else class="text-muted">No alert sent yet.</p>
</template>
