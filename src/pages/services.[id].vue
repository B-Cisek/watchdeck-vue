<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'
import { provideServicePage } from '@/composables/useServicePage'
import type { Check } from '@/types/check'
import type { Service } from '@/types/service'

const route = useRoute('/services.[id]')
const router = useRouter()

const checkModalOpen = ref(false)
const editedCheck = ref<Check>()
const deleteCheckModalOpen = ref(false)
const deletedCheck = ref<Check>()
const checkAlertsModalOpen = ref(false)
const alertedCheck = ref<Check>()
const logsModalOpen = ref(false)
const logAlertsModalOpen = ref(false)
const renameModalOpen = ref(false)
const deleteModalOpen = ref(false)

const page = provideServicePage(() => route.params.id, {
  addCheck() {
    editedCheck.value = undefined
    checkModalOpen.value = true
  },
  editCheck(check) {
    editedCheck.value = check
    checkModalOpen.value = true
  },
  deleteCheck(check) {
    deletedCheck.value = check
    deleteCheckModalOpen.value = true
  },
  editCheckAlerts(check) {
    alertedCheck.value = check
    checkAlertsModalOpen.value = true
  },
  addContainer() {
    logsModalOpen.value = true
  },
  editLogAlerts() {
    logAlertsModalOpen.value = true
  },
  rename() {
    renameModalOpen.value = true
  },
  remove() {
    deleteModalOpen.value = true
  },
})
const { service, checks, status, sources, rules, actions } = page

const base = computed(() => `/services/${page.serviceId.value}`)
/** The tab shown: the part of the path after the service, none being the overview. */
const tab = computed(
  () => route.path.slice(base.value.length).replace(/^\/|\/$/g, '') || 'overview',
)

const tabs = computed<NavigationMenuItem[]>(() => {
  const down = checks.value.filter((check) => check.enabled && check.status === 'down').length
  return [
    { label: 'Overview', icon: 'i-lucide-layout-dashboard', to: base.value, exact: true },
    {
      label: 'Checks',
      icon: 'i-lucide-activity',
      to: `${base.value}/checks`,
      badge: down
        ? { label: `${down} down`, color: 'error', variant: 'subtle' }
        : { label: checks.value.length, color: 'neutral', variant: 'subtle' },
    },
    {
      label: 'Logs',
      icon: 'i-lucide-scroll-text',
      to: `${base.value}/logs`,
      badge: { label: sources.value.length, color: 'neutral', variant: 'subtle' },
    },
    {
      label: 'Alerts',
      icon: 'i-lucide-bell',
      to: `${base.value}/alerts`,
      badge: { label: rules.value.length, color: 'neutral', variant: 'subtle' },
    },
    { label: 'Settings', icon: 'i-lucide-settings', to: `${base.value}/settings` },
  ]
})

const alertMenuItems = computed<DropdownMenuItem[][]>(() => [
  checks.value.length
    ? [
        { type: 'label', label: 'For a check' },
        ...checks.value.map((check) => ({
          label: check.name,
          icon: 'i-lucide-activity',
          onSelect: () => actions.editCheckAlerts(check),
        })),
      ]
    : [{ label: 'No checks yet', icon: 'i-lucide-activity', disabled: true }],
  [
    {
      label: sources.value.length ? 'For container logs' : 'No containers yet',
      icon: 'i-lucide-scroll-text',
      disabled: !sources.value.length,
      onSelect: actions.editLogAlerts,
    },
  ],
])

function onServiceRenamed(renamed: Service) {
  page.services.value = page.services.value.map((item) => (item.id === renamed.id ? renamed : item))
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
          <ServicesStatusBadge v-if="status" :status="status" size="md" />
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

        <template v-if="service" #right>
          <UButton
            v-if="tab === 'checks'"
            label="Add check"
            icon="i-lucide-plus"
            size="lg"
            @click="actions.addCheck"
          />
          <UButton
            v-else-if="tab === 'logs'"
            label="Add container"
            icon="i-lucide-plus"
            size="lg"
            @click="actions.addContainer"
          />
          <UDropdownMenu
            v-else-if="tab === 'alerts'"
            :items="alertMenuItems"
            :content="{ align: 'end' }"
          >
            <UButton
              label="Add alert"
              icon="i-lucide-bell-plus"
              trailing-icon="i-lucide-chevron-down"
              size="lg"
            />
          </UDropdownMenu>
        </template>
      </UDashboardNavbar>

      <UDashboardToolbar v-if="service">
        <!-- NOTE: The `-mx-1` class is used to align with the `DashboardSidebarCollapse` button here. -->
        <UNavigationMenu
          :items="tabs"
          highlight
          :ui="{ item: 'shrink-0', link: 'text-base', linkLeadingIcon: 'size-5' }"
          class="-mx-1 flex-1 overflow-x-auto"
        />
      </UDashboardToolbar>
    </template>

    <template #body>
      <div
        v-if="page.loadStatus.value === 'loading'"
        class="space-y-4"
        role="status"
        aria-label="Loading service"
      >
        <USkeleton class="h-16 w-full" />
        <div class="grid gap-4 lg:grid-cols-2">
          <USkeleton v-for="i in 4" :key="i" class="h-48" />
        </div>
      </div>

      <UEmpty
        v-else-if="page.loadStatus.value === 'error'"
        size="lg"
        role="alert"
        variant="naked"
        icon="i-lucide-circle-alert"
        title="Could not load the service"
        description="Check your connection and try again."
        :actions="[
          { label: 'Retry', icon: 'i-lucide-refresh-cw', color: 'neutral', onClick: page.load },
        ]"
      />

      <UEmpty
        v-else-if="!service"
        size="lg"
        variant="naked"
        icon="i-lucide-search-x"
        title="Service not found"
        description="It may have been removed."
        :actions="[
          { label: 'Back to services', color: 'neutral', variant: 'outline', to: '/services' },
        ]"
      />

      <RouterView v-else />

      <ServicesCheckModal
        v-model:open="checkModalOpen"
        :service="service"
        :check="editedCheck"
        @saved="page.saveCheck"
        @update:open="(open) => !open && page.loadRules()"
      />
      <ServicesDeleteCheckModal
        v-model:open="deleteCheckModalOpen"
        :check="deletedCheck"
        @deleted="page.forgetCheck"
      />
      <ServicesCheckAlertsModal
        v-model:open="checkAlertsModalOpen"
        :check="alertedCheck"
        @saved="page.loadRules"
      />
      <ServicesAddLogsModal
        v-model:open="logsModalOpen"
        :service="service"
        @created="page.addSource"
      />
      <ServicesLogAlertsModal
        v-model:open="logAlertsModalOpen"
        :service="service"
        :log-sources="sources"
        @saved="page.loadRules"
      />
      <ServicesRenameModal
        v-model:open="renameModalOpen"
        :service="service"
        @renamed="onServiceRenamed"
      />
      <ServicesDeleteModal
        v-model:open="deleteModalOpen"
        :service="service"
        :check-count="checks.length"
        @deleted="router.push('/services')"
      />
    </template>
  </UDashboardPanel>
</template>
