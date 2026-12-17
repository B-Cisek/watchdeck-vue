<script setup lang="ts">
import { computed } from 'vue'
import { fleetSummary } from '@/utils/fleet'
import type { ServiceOverview } from '@/utils/overview'

const props = defineProps<{ services: ServiceOverview[] }>()

const TONES = {
  down: { icon: 'i-lucide-circle-x', color: 'error' },
  stale: { icon: 'i-lucide-clock-alert', color: 'warning' },
  pending: { icon: 'i-lucide-hourglass', color: 'neutral' },
  up: { icon: 'i-lucide-circle-check', color: 'success' },
  unmonitored: { icon: 'i-lucide-circle-dashed', color: 'neutral' },
} as const

const summary = computed(() => fleetSummary(props.services))
const tone = computed(() => TONES[summary.value.tone])
</script>

<template>
  <UAlert
    role="status"
    variant="subtle"
    :title="summary.title"
    :description="summary.description"
    :icon="tone.icon"
    :color="tone.color"
    :ui="{ title: 'text-base' }"
    class="shrink-0"
  />
</template>
