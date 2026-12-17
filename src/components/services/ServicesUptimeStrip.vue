<script setup lang="ts">
import { computed } from 'vue'
import type { CheckStatsState } from '@/composables/useCheckStats'
import { bucketState, formatUptime, type BucketState } from '@/utils/stats'

/** Uptime of a check as a row of bars, one per bucket; the full chart is on the Checks tab. */
const props = defineProps<{ stats: CheckStatsState; name: string }>()

const BAR_COLOR: Record<BucketState, string> = {
  empty: 'bg-accented',
  up: 'bg-success',
  partial: 'bg-warning',
  down: 'bg-error',
}

const loaded = computed(() => (props.stats && props.stats !== 'error' ? props.stats : undefined))
</script>

<template>
  <USkeleton v-if="stats === undefined" class="h-5 w-full" />
  <span v-else-if="stats === 'error'" class="text-sm text-muted">Could not load uptime</span>
  <div
    v-else-if="loaded"
    role="img"
    :aria-label="`Uptime of ${name}: ${formatUptime(loaded.uptime)}`"
    class="flex h-5 w-full gap-px"
  >
    <span
      v-for="bucket in loaded.buckets"
      :key="bucket.from"
      class="min-w-0 flex-1 rounded-[1px]"
      :class="BAR_COLOR[bucketState(bucket)]"
    />
  </div>
</template>
