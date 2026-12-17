<script setup lang="ts">
import type { Service } from '@/types/service'
import type { Problem } from '@/utils/overview'

defineProps<{
  problems: Problem[]
  /** Services nothing checks yet: set up, but not watched. */
  unmonitored: Service[]
}>()
</script>

<template>
  <ul class="divide-y divide-default overflow-hidden rounded-lg ring ring-default">
    <li v-for="{ service, check, reason } in problems" :key="check.id">
      <ULink
        :to="`/services/${service.id}/checks`"
        class="flex flex-col gap-1 px-4 py-3 hover:bg-elevated/50 focus-visible:-outline-offset-2"
      >
        <span class="flex items-center gap-2">
          <HomeStateBadge :state="reason" />
          <span class="min-w-0 truncate font-medium text-highlighted">{{ service.name }}</span>
        </span>
        <span class="text-sm text-default">
          {{ check.name }}
          {{ reason === 'down' ? 'is down' : 'has no recent result' }},
          <ServicesCheckedAt :last-checked-at="check.lastCheckedAt" class="text-muted" />
        </span>
      </ULink>
    </li>
    <li v-for="service in unmonitored" :key="service.id">
      <ULink
        :to="`/services/${service.id}`"
        class="flex flex-col gap-1 px-4 py-3 hover:bg-elevated/50 focus-visible:-outline-offset-2"
      >
        <span class="flex items-center gap-2">
          <HomeStateBadge state="unmonitored" />
          <span class="min-w-0 truncate font-medium text-highlighted">{{ service.name }}</span>
        </span>
        <span class="text-sm text-muted">Nothing watches it yet. Set it up.</span>
      </ULink>
    </li>
  </ul>
</template>
