<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import type { CheckStatsState } from '@/composables/useCheckStats'
import type { StatsBucket, StatsRange } from '@/types/check'
import {
  bucketLabel,
  bucketState,
  bucketSummary,
  formatMs,
  formatUptime,
  niceCeil,
  rangeDescription,
  responseTimeRuns,
  type BucketState,
} from '@/utils/stats'

const props = defineProps<{ stats: CheckStatsState; range: StatsRange }>()

const BAR_COLOR: Record<BucketState, string> = {
  empty: 'bg-accented',
  up: 'bg-success',
  partial: 'bg-warning',
  down: 'bg-error',
}

const plot = useTemplateRef('plot')
/** The bucket under the pointer or picked with the arrow keys; both charts follow it. */
const activeIndex = ref<number | null>(null)

const loaded = computed(() => (props.stats && props.stats !== 'error' ? props.stats : undefined))
const buckets = computed(() => loaded.value?.buckets ?? [])
const active = computed<StatsBucket | undefined>(() =>
  activeIndex.value === null ? undefined : buckets.value[activeIndex.value],
)

const runs = computed(() => responseTimeRuns(buckets.value))
const maxMs = computed(() => niceCeil(Math.max(0, ...runs.value.flat().map(({ ms }) => ms)) * 1.1))

function y(ms: number): number {
  return 100 - (ms / maxMs.value) * 100
}

/** Lines in a viewBox one unit wide per bucket; a lone point gets a short dash to stay visible. */
const paths = computed(() =>
  runs.value.map((run) => {
    const points =
      run.length === 1
        ? [
            { x: run[0]!.index + 0.2, y: y(run[0]!.ms) },
            { x: run[0]!.index + 0.8, y: y(run[0]!.ms) },
          ]
        : run.map(({ index, ms }) => ({ x: index + 0.5, y: y(ms) }))
    const line = points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ')
    return {
      line,
      area: `${line} L${points.at(-1)!.x},100 L${points[0]!.x},100 Z`,
    }
  }),
)

const activeLeft = computed(() =>
  activeIndex.value === null ? 0 : ((activeIndex.value + 0.5) / buckets.value.length) * 100,
)

const label = computed(
  () => `Uptime and response time, ${rangeDescription(props.range).toLowerCase()}`,
)

function pick(event: PointerEvent) {
  const rect = plot.value?.getBoundingClientRect()
  if (!rect || !buckets.value.length) {
    return
  }
  const index = Math.floor(((event.clientX - rect.left) / rect.width) * buckets.value.length)
  activeIndex.value = Math.min(Math.max(index, 0), buckets.value.length - 1)
}

function onKeydown(event: KeyboardEvent) {
  const last = buckets.value.length - 1
  const current = activeIndex.value ?? last + 1
  const next = {
    ArrowLeft: current - 1,
    ArrowRight: activeIndex.value === null ? last : current + 1,
    Home: 0,
    End: last,
  }[event.key]

  if (event.key === 'Escape') {
    activeIndex.value = null
  } else if (next !== undefined) {
    event.preventDefault()
    activeIndex.value = Math.min(Math.max(next, 0), last)
  }
}
</script>

<template>
  <USkeleton v-if="stats === undefined" class="h-36" role="status" aria-label="Loading uptime" />

  <p v-else-if="stats === 'error'" class="text-sm text-muted">Could not load uptime</p>

  <div
    v-else-if="loaded"
    role="group"
    :aria-label="label"
    tabindex="0"
    class="-mx-1 space-y-2 rounded-md px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-primary"
    @pointermove="pick"
    @pointerdown="pick"
    @pointerleave="activeIndex = null"
    @blur="activeIndex = null"
    @keydown="onKeydown"
  >
    <div class="flex items-baseline justify-between gap-2 text-sm" aria-live="polite">
      <span class="truncate text-muted">
        {{ active ? bucketLabel(active, loaded.bucketSeconds) : rangeDescription(range) }}
      </span>
      <span v-if="active" class="shrink-0 font-medium text-highlighted">
        {{ bucketSummary(active) }}
      </span>
      <span v-else class="shrink-0">
        <span class="font-medium text-highlighted">{{ formatUptime(loaded.uptime) }}</span>
        <span v-if="loaded.uptime !== null" class="text-muted"> uptime</span>
      </span>
    </div>

    <div ref="plot" class="flex h-7 gap-0.5" aria-hidden="true">
      <div
        v-for="(bucket, index) in buckets"
        :key="bucket.from"
        class="min-w-0 flex-1 rounded-[2px] transition-opacity"
        :class="[
          BAR_COLOR[bucketState(bucket)],
          activeIndex !== null && activeIndex !== index && 'opacity-40',
        ]"
      />
    </div>

    <div class="flex items-baseline justify-between gap-2 pt-1 text-sm" aria-live="polite">
      <span class="text-muted">Response time</span>
      <span class="shrink-0">
        <span class="font-medium text-highlighted">
          {{ formatMs(active ? active.avgMs : loaded.avgMs) }}
        </span>
        <span v-if="(active ? active.avgMs : loaded.avgMs) !== null" class="text-muted"> avg</span>
        <template v-if="active?.p95Ms != null">
          <span class="text-muted"> · </span>
          <span class="font-medium text-highlighted">{{ formatMs(active.p95Ms) }}</span>
          <span class="text-muted"> p95</span>
        </template>
      </span>
    </div>

    <div class="relative h-14 border-y border-default" aria-hidden="true">
      <span
        v-if="paths.length"
        class="absolute top-0.5 left-0 text-xs leading-none text-dimmed tabular-nums"
      >
        {{ formatMs(maxMs) }}
      </span>
      <svg
        v-if="paths.length"
        class="absolute inset-0 size-full overflow-visible text-info"
        :viewBox="`0 0 ${buckets.length} 100`"
        preserveAspectRatio="none"
      >
        <g v-for="(path, index) in paths" :key="index">
          <path :d="path.area" fill="currentColor" fill-opacity="0.1" />
          <path
            :d="path.line"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </svg>
      <p v-else class="absolute inset-0 grid place-items-center text-xs text-dimmed">
        No successful checks
      </p>

      <template v-if="active">
        <div
          class="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-(--ui-border-accented)"
          :style="{ left: `${activeLeft}%` }"
        />
        <div
          v-if="active.avgMs !== null"
          class="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-info ring-2 ring-(--ui-bg)"
          :style="{ left: `${activeLeft}%`, top: `${y(active.avgMs)}%` }"
        />
      </template>
    </div>

    <div class="flex justify-between text-xs text-dimmed" aria-hidden="true">
      <span>{{ range }} ago</span>
      <span>Now</span>
    </div>
  </div>
</template>
