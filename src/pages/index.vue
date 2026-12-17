<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNow } from '@vueuse/core'
import { alertRules as alertRulesApi } from '@/api/alertRules'
import { useCheckStats } from '@/composables/useCheckStats'
import { useMonitoring } from '@/composables/useMonitoring'
import type { AlertRule } from '@/types/alertRule'
import type { StatsRange } from '@/types/check'
import { combineStats } from '@/utils/fleet'
import { overview } from '@/utils/overview'

const { services, checks, status, load } = useMonitoring()

// Results also become outdated while nothing new arrives.
const now = useNow({ interval: 10_000 })
const current = computed(() => overview(services.value, checks.value, now.value.getTime()))
const unmonitored = computed(() =>
  current.value.services
    .filter(({ state }) => state === 'unmonitored')
    .map(({ service }) => service),
)
const needsAttention = computed(() => current.value.problems.length + unmonitored.value.length)

// Paused checks are not watched, so they do not count towards the uptime of their service.
const running = computed(() => checks.value.filter(({ enabled }) => enabled))
const range = ref<StatsRange>('24h')
const { stats } = useCheckStats(() => running.value.map(({ id }) => id), range)
const serviceStats = computed(() =>
  Object.fromEntries(
    services.value.map((service) => [
      service.id,
      combineStats(
        running.value
          .filter(({ serviceId }) => serviceId === service.id)
          .map(({ id }) => stats.value[id]),
      ),
    ]),
  ),
)

const rules = ref<AlertRule[]>([])
const rulesStatus = ref<'loading' | 'ready' | 'error'>('loading')

async function loadRules() {
  rulesStatus.value = 'loading'
  try {
    rules.value = await alertRulesApi.list()
    rulesStatus.value = 'ready'
  } catch {
    rulesStatus.value = 'error'
  }
}

loadRules()
</script>

<template>
  <UDashboardPanel id="home">
    <template #header>
      <UDashboardNavbar title="Home">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>

        <template #right>
          <UButton
            label="All services"
            icon="i-lucide-server"
            color="neutral"
            variant="outline"
            to="/services"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div
        v-if="status === 'loading'"
        class="space-y-6"
        role="status"
        aria-label="Loading overview"
      >
        <USkeleton class="h-14" />
        <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <USkeleton class="h-80" />
          <USkeleton class="h-48" />
        </div>
      </div>

      <UEmpty
        v-else-if="status === 'error'"
        role="alert"
        variant="naked"
        icon="i-lucide-circle-alert"
        title="Could not load the overview"
        description="Check your connection and try again."
        :actions="[
          { label: 'Retry', icon: 'i-lucide-refresh-cw', color: 'neutral', onClick: load },
        ]"
      />

      <UEmpty
        v-else-if="!services.length"
        variant="naked"
        icon="i-lucide-server"
        title="No services yet"
        description="Add the first service you want to monitor to see its status here."
        :actions="[{ label: 'Go to services', icon: 'i-lucide-server', to: '/services' }]"
      />

      <template v-else>
        <HomeSummary :services="current.services" />

        <!-- Narrow: what needs attention comes first. Wide: it sits beside the services. -->
        <div
          class="grid shrink-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]"
        >
          <section
            v-if="needsAttention"
            aria-labelledby="home-attention"
            class="space-y-3 xl:col-start-2 xl:row-start-1"
          >
            <h2 id="home-attention" class="font-semibold text-highlighted">
              Needs attention
              <span class="font-normal text-muted">{{ needsAttention }}</span>
            </h2>
            <HomeProblems :problems="current.problems" :unmonitored="unmonitored" />
          </section>

          <section
            aria-labelledby="home-services"
            class="space-y-3 xl:col-start-1 xl:row-span-2 xl:row-start-1"
          >
            <div class="flex items-baseline justify-between gap-2">
              <h2 id="home-services" class="font-semibold text-highlighted">Services</h2>
              <span class="text-sm text-muted">Last 24 hours</span>
            </div>
            <HomeServices :services="current.services" :stats="serviceStats" />
          </section>

          <section
            aria-labelledby="home-alerts"
            class="space-y-3 xl:col-start-2"
            :class="needsAttention ? 'xl:row-start-2' : 'xl:row-start-1'"
          >
            <h2 id="home-alerts" class="font-semibold text-highlighted">Alerts sent lately</h2>
            <USkeleton v-if="rulesStatus === 'loading'" class="h-32" />
            <p v-else-if="rulesStatus === 'error'" class="text-muted">
              Could not load the alerts.
              <UButton
                label="Retry"
                color="neutral"
                variant="link"
                class="p-0"
                @click="loadRules"
              />
            </p>
            <HomeAlertsSent v-else :rules="rules" :services="services" :checks="checks" />
          </section>
        </div>
      </template>
    </template>
  </UDashboardPanel>
</template>
