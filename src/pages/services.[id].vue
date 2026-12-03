<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useCheckStats } from '@/composables/useCheckStats'
import { useMonitoring } from '@/composables/useMonitoring'
import { useLogLines } from '@/composables/useLogLines'
import { useLogSources } from '@/composables/useLogSources'
import type { Check, StatsRange } from '@/types/check'
import type { Service } from '@/types/service'
import { checksByService, serviceStatus } from '@/utils/checks'
import { STATS_RANGES } from '@/utils/stats'

const route = useRoute('/services.[id]')
const router = useRouter()

const { services, checks, status, load } = useMonitoring()
const checkModalOpen = ref(false)
const editedCheck = ref<Check>()
/** The container picked; until then, or once it is gone, the first one. */
const pickedLogSourceId = ref<string | null>(null)
const deleteCheckModalOpen = ref(false)
const deletedCheck = ref<Check>()
const renameModalOpen = ref(false)
const deleteModalOpen = ref(false)
const logsModalOpen = ref(false)
const logAlertsModalOpen = ref(false)
const {
  sources: logSources,
  status: logStatus,
  load: loadLogs,
  addSource: onLogSourceCreated,
} = useLogSources(() => route.params.id)
const logSourceId = computed(
  () =>
    logSources.value.find(({ id }) => id === pickedLogSourceId.value)?.id ??
    logSources.value[0]?.id ??
    null,
)
const logLines = useLogLines(() => logSourceId.value)

const service = computed(() => services.value.find(({ id }) => id === route.params.id))
const serviceChecks = computed(() => checksByService(checks.value).get(route.params.id) ?? [])
const overallStatus = computed(() => serviceStatus(serviceChecks.value))
const statsRange = ref<StatsRange>('24h')
const { stats } = useCheckStats(() => serviceChecks.value.map(({ id }) => id), statsRange)

const serviceMenuItems: DropdownMenuItem[][] = [
  [
    {
      label: 'Rename',
      icon: 'i-lucide-pencil',
      onSelect: () => {
        renameModalOpen.value = true
      },
    },
  ],
  [
    {
      label: 'Delete',
      icon: 'i-lucide-trash-2',
      color: 'error',
      onSelect: () => {
        deleteModalOpen.value = true
      },
    },
  ],
]

function onServiceRenamed(renamed: Service) {
  services.value = services.value.map((service) => (service.id === renamed.id ? renamed : service))
}

function addCheck() {
  editedCheck.value = undefined
  checkModalOpen.value = true
}

function editCheck(check: Check) {
  editedCheck.value = check
  checkModalOpen.value = true
}

function deleteCheck(check: Check) {
  deletedCheck.value = check
  deleteCheckModalOpen.value = true
}

function onCheckDeleted(deleted: Check) {
  checks.value = checks.value.filter(({ id }) => id !== deleted.id)
}

function onCheckSaved(saved: Check) {
  checks.value = checks.value.some(({ id }) => id === saved.id)
    ? checks.value.map((check) => (check.id === saved.id ? saved : check))
    : [...checks.value, saved]
}
</script>

<template>
  <UDashboardPanel id="service">
    <template #header>
      <UDashboardNavbar :title="service?.name ?? 'Service'" :ui="{ title: 'text-lg' }">
        <template #leading>
          <UDashboardSidebarCollapse />
          <UButton
            icon="i-lucide-arrow-left"
            color="neutral"
            variant="ghost"
            to="/services"
            aria-label="Back to services"
          />
        </template>

        <template #trailing>
          <ServicesStatusBadge v-if="overallStatus" :status="overallStatus" size="md" />
          <UBadge
            v-if="service?.group"
            :label="service.group.name"
            icon="i-lucide-folder"
            color="neutral"
            variant="subtle"
            size="md"
            class="hidden sm:inline-flex"
          />
        </template>

        <template #right>
          <UButton
            v-if="service"
            label="Add check"
            icon="i-lucide-plus"
            size="lg"
            @click="addCheck"
          />
          <UDropdownMenu v-if="service" :items="serviceMenuItems" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis-vertical"
              color="neutral"
              variant="ghost"
              size="lg"
              :aria-label="`Actions for ${service.name}`"
            />
          </UDropdownMenu>
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div v-if="status === 'loading'" class="space-y-4" role="status" aria-label="Loading service">
        <USkeleton class="h-7 w-36" />
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <USkeleton v-for="i in 3" :key="i" class="h-48" />
        </div>
      </div>

      <UEmpty
        size="lg"
        v-else-if="status === 'error'"
        role="alert"
        variant="naked"
        icon="i-lucide-circle-alert"
        title="Could not load the service"
        description="Check your connection and try again."
        :actions="[
          { label: 'Retry', icon: 'i-lucide-refresh-cw', color: 'neutral', onClick: load },
        ]"
      />

      <UEmpty
        size="lg"
        v-else-if="!service"
        variant="naked"
        icon="i-lucide-search-x"
        title="Service not found"
        description="It may have been removed."
        :actions="[
          { label: 'Back to services', color: 'neutral', variant: 'outline', to: '/services' },
        ]"
      />

      <template v-else>
        <section aria-labelledby="service-checks" class="space-y-3">
          <div class="flex items-center gap-2">
            <h2 id="service-checks" class="text-lg font-semibold text-highlighted">Checks</h2>
            <UBadge :label="serviceChecks.length" color="neutral" variant="subtle" size="md" />
            <UTabs
              v-if="serviceChecks.length"
              v-model="statsRange"
              :items="STATS_RANGES"
              :content="false"
              size="sm"
              color="neutral"
              aria-label="Range of uptime and response time"
              class="ms-auto w-auto"
            />
          </div>

          <div v-if="serviceChecks.length" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <ServicesCheckCard
              v-for="check in serviceChecks"
              :key="check.id"
              :check="check"
              :stats="stats[check.id]"
              :range="statsRange"
              @edit="editCheck(check)"
              @delete="deleteCheck(check)"
            />
          </div>

          <UEmpty
            size="lg"
            v-else
            icon="i-lucide-activity"
            title="No checks yet"
            :description="`Add a check to watch whether ${service.name} is up.`"
            :actions="[
              {
                label: 'Add check',
                icon: 'i-lucide-plus',
                onClick: addCheck,
              },
            ]"
          />
        </section>

        <section aria-labelledby="service-logs" class="space-y-3">
          <div class="flex items-center gap-2">
            <h2 id="service-logs" class="text-lg font-semibold text-highlighted">Logs</h2>
            <UBadge
              v-if="logStatus === 'ready'"
              :label="logSources.length"
              color="neutral"
              variant="subtle"
              size="md"
            />
            <UButton
              v-if="logStatus === 'ready' && logSources.length"
              label="Alerts"
              icon="i-lucide-bell"
              color="neutral"
              variant="subtle"
              size="md"
              class="ms-auto"
              @click="logAlertsModalOpen = true"
            />
            <UButton
              v-if="logStatus === 'ready' && logSources.length"
              label="Add logs"
              icon="i-lucide-plus"
              color="neutral"
              variant="subtle"
              size="md"
              @click="logsModalOpen = true"
            />
          </div>

          <USkeleton
            v-if="logStatus === 'loading'"
            class="h-96"
            role="status"
            aria-label="Loading logs"
          />

          <UAlert
            v-else-if="logStatus === 'error'"
            role="alert"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="Could not load the logs"
            :actions="[
              {
                label: 'Retry',
                icon: 'i-lucide-refresh-cw',
                color: 'neutral',
                variant: 'outline',
                onClick: loadLogs,
              },
            ]"
          />

          <UEmpty
            size="lg"
            v-else-if="!logSources.length"
            icon="i-lucide-scroll-text"
            title="No logs yet"
            description="Add a Docker container to see its logs here instead of over SSH."
            :actions="[
              {
                label: 'Add logs',
                icon: 'i-lucide-plus',
                onClick: () => {
                  logsModalOpen = true
                },
              },
            ]"
          />

          <template v-else>
            <ul class="flex flex-wrap gap-2" aria-label="Containers">
              <ServicesLogSource
                v-for="source in logSources"
                :key="source.id"
                :source="source"
                :selected="logSourceId === source.id"
                @select="pickedLogSourceId = source.id"
              />
            </ul>

            <USkeleton
              v-if="logLines.status.value === 'loading'"
              class="h-96"
              role="status"
              aria-label="Loading logs"
            />
            <UAlert
              v-else-if="logLines.status.value === 'error'"
              role="alert"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              title="Could not load the logs of this container"
              :actions="[
                {
                  label: 'Retry',
                  icon: 'i-lucide-refresh-cw',
                  color: 'neutral',
                  variant: 'outline',
                  onClick: logLines.reload,
                },
              ]"
            />
            <ServicesLogs
              v-else
              :key="logSourceId ?? ''"
              :lines="logLines.lines.value"
              :live="logLines.live.value"
              :has-older="logLines.hasOlder.value"
              :loading-older="logLines.loadingOlder.value"
              @load-older="logLines.loadOlder"
            />
          </template>
        </section>
      </template>

      <ServicesCheckModal
        v-model:open="checkModalOpen"
        :service="service"
        :check="editedCheck"
        @saved="onCheckSaved"
      />
      <ServicesDeleteCheckModal
        v-model:open="deleteCheckModalOpen"
        :check="deletedCheck"
        @deleted="onCheckDeleted"
      />
      <ServicesAddLogsModal
        v-model:open="logsModalOpen"
        :service="service"
        @created="onLogSourceCreated"
      />
      <ServicesLogAlertsModal
        v-model:open="logAlertsModalOpen"
        :service="service"
        :log-sources="logSources"
      />
      <ServicesRenameModal
        v-model:open="renameModalOpen"
        :service="service"
        @renamed="onServiceRenamed"
      />
      <ServicesDeleteModal
        v-model:open="deleteModalOpen"
        :service="service"
        :check-count="serviceChecks.length"
        @deleted="router.push('/services')"
      />
    </template>
  </UDashboardPanel>
</template>
