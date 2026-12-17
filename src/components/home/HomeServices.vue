<script setup lang="ts">
import { computed } from 'vue'
import type { CheckStatsState } from '@/composables/useCheckStats'
import type { ServiceOverview } from '@/utils/overview'
import { formatUptime } from '@/utils/stats'

/** Every service by group, with the uptime of its checks over the last 24 hours. */
const props = defineProps<{
  services: ServiceOverview[]
  /** By service id; null for a service without running checks. */
  stats: Record<string, CheckStatsState | null>
}>()

const sections = computed(() => {
  const byGroup = new Map<string, { name: string | null; items: ServiceOverview[] }>()
  for (const item of [...props.services].sort((a, b) =>
    a.service.name.localeCompare(b.service.name),
  )) {
    const key = item.service.group?.id ?? ''
    const section = byGroup.get(key) ?? { name: item.service.group?.name ?? null, items: [] }
    section.items.push(item)
    byGroup.set(key, section)
  }
  // Groups by name, services outside any group at the end.
  return [...byGroup.entries()]
    .sort(([a, x], [b, y]) => (a === '' ? 1 : b === '' ? -1 : x.name!.localeCompare(y.name!)))
    .map(([key, section]) => ({ key, ...section }))
})

function details({ up, total }: ServiceOverview): string {
  if (!total) {
    return 'No checks'
  }
  return `${up} of ${total} ${total === 1 ? 'check' : 'checks'} up`
}

function uptimeOf(serviceId: string): string {
  const state = props.stats[serviceId]
  return state && state !== 'error' ? formatUptime(state.uptime) : ''
}
</script>

<template>
  <div class="space-y-4">
    <UCard
      v-for="section in sections"
      :key="section.key"
      :ui="{ header: 'flex items-baseline gap-2 py-3 sm:py-3', body: 'p-0 sm:p-0' }"
    >
      <template #header>
        <h3 class="font-semibold text-highlighted">{{ section.name ?? 'No group' }}</h3>
        <span class="text-sm text-muted">{{ section.items.length }}</span>
      </template>
      <ul class="divide-y divide-default">
        <li v-for="item in section.items" :key="item.service.id">
          <ULink
            :to="`/services/${item.service.id}`"
            class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-elevated/50 focus-visible:-outline-offset-2 sm:px-6"
          >
            <span class="w-32 shrink-0"><HomeStateBadge :state="item.state" /></span>
            <span class="min-w-0 flex-1 basis-40">
              <span class="block truncate font-medium text-highlighted">
                {{ item.service.name }}
              </span>
              <span class="block truncate text-sm text-muted">{{ details(item) }}</span>
            </span>
            <span class="order-last w-full md:order-none md:w-72">
              <ServicesUptimeStrip
                v-if="stats[item.service.id] !== null"
                :stats="stats[item.service.id] ?? undefined"
                :name="item.service.name"
              />
              <span v-else class="text-sm text-dimmed">Nothing to show yet</span>
            </span>
            <span class="hidden w-16 text-right text-muted tabular-nums sm:inline">
              {{ uptimeOf(item.service.id) }}
            </span>
          </ULink>
        </li>
      </ul>
    </UCard>
  </div>
</template>
