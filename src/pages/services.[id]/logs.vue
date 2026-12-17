<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDistanceToNowStrict } from 'date-fns'
import { useLogLines } from '@/composables/useLogLines'
import { useServicePage } from '@/composables/useServicePage'
import { logRuleSubject, ruleDelivery, ruleSentence } from '@/utils/serviceSetup'

const page = useServicePage()
const { service, sources, rules, channels, actions } = page

/** The container picked; until then, or once it is gone, the first one. */
const pickedId = ref<string>()
const selected = computed(
  () => sources.value.find(({ id }) => id === pickedId.value) ?? sources.value[0],
)
const logLines = useLogLines(() => selected.value?.id ?? null)

/** Rules of the container shown, and those that watch every container. */
const selectedRules = computed(() =>
  rules.value.filter(
    ({ scope, logSourceId }) =>
      scope === 'container' && (logSourceId === null || logSourceId === selected.value?.id),
  ),
)
const waiting = computed(() => sources.value.filter(({ lastLogAt }) => !lastLogAt))
</script>

<template>
  <USkeleton
    v-if="page.sourcesStatus.value === 'loading'"
    class="h-96"
    role="status"
    aria-label="Loading logs"
  />

  <UAlert
    v-else-if="page.sourcesStatus.value === 'error'"
    role="alert"
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    title="Could not load the containers"
    :actions="[
      {
        label: 'Retry',
        icon: 'i-lucide-refresh-cw',
        color: 'neutral',
        variant: 'outline',
        onClick: page.loadSources,
      },
    ]"
  />

  <UEmpty
    v-else-if="!sources.length"
    size="lg"
    icon="i-lucide-scroll-text"
    title="No logs yet"
    :description="`Add a Docker container of ${service?.name} to read its logs here instead of over SSH.`"
    :actions="[{ label: 'Add container', icon: 'i-lucide-plus', onClick: actions.addContainer }]"
  />

  <div v-else class="flex flex-col gap-4 xl:flex-row">
    <section aria-label="Logs" class="min-w-0 flex-1 space-y-3">
      <div role="group" aria-label="Container" class="flex flex-wrap gap-2">
        <UButton
          v-for="source in sources"
          :key="source.id"
          :aria-pressed="selected?.id === source.id"
          color="neutral"
          :variant="selected?.id === source.id ? 'solid' : 'outline'"
          @click="pickedId = source.id"
        >
          <span
            class="size-2 shrink-0 rounded-full"
            :class="source.lastLogAt ? 'bg-success' : 'bg-warning'"
            aria-hidden="true"
          />
          <span class="font-mono">{{ source.containerName }}</span>
          <span v-if="source.host" class="opacity-70">{{ source.host }}</span>
          <span v-if="!source.lastLogAt" class="sr-only">(no lines yet)</span>
        </UButton>
      </div>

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
        :key="selected?.id ?? ''"
        :lines="logLines.lines.value"
        :live="logLines.live.value"
        :has-older="logLines.hasOlder.value"
        :loading-older="logLines.loadingOlder.value"
        fill
        @load-older="logLines.loadOlder"
      />
    </section>

    <aside
      v-if="selected"
      aria-label="About this container"
      class="w-full shrink-0 space-y-4 xl:w-80"
    >
      <UAlert
        v-if="waiting.length"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="`${waiting.map(({ containerName }) => containerName).join(', ')} ${waiting.length === 1 ? 'has' : 'have'} sent no lines yet`"
        description="Put the Vector config you got when adding the container on its host, then restart Vector."
      />

      <UCard :ui="{ body: 'space-y-2' }">
        <h2 class="font-mono font-medium text-highlighted">{{ selected.containerName }}</h2>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-muted">Host</dt>
          <dd>{{ selected.host ?? 'Not set' }}</dd>
          <dt class="text-muted">Last line</dt>
          <dd>
            {{
              selected.lastLogAt
                ? formatDistanceToNowStrict(selected.lastLogAt, { addSuffix: true })
                : 'None yet'
            }}
          </dd>
        </dl>
      </UCard>

      <UCard :ui="{ body: 'space-y-3' }">
        <h2 class="font-semibold text-highlighted">Alerts on these logs</h2>
        <USkeleton v-if="page.rulesStatus.value === 'loading'" class="h-16" />
        <p v-else-if="page.rulesStatus.value === 'error'" class="text-muted">
          Could not load the alerts.
        </p>
        <ul v-else-if="selectedRules.length" class="space-y-3">
          <li v-for="rule in selectedRules" :key="rule.id" :class="!rule.enabled && 'text-muted'">
            <p class="text-sm text-muted">{{ logRuleSubject(rule, sources) }}</p>
            <p :class="rule.enabled && 'text-highlighted'">
              {{ ruleSentence(rule) }}<template v-if="!rule.enabled"> (off)</template>
            </p>
            <p class="text-sm text-muted">{{ ruleDelivery(rule, channels) }}</p>
          </li>
        </ul>
        <p v-else class="text-muted">Nobody is told what these logs say.</p>
        <UButton
          :label="selectedRules.length ? 'Edit log alerts' : 'Add log alert'"
          :icon="selectedRules.length ? 'i-lucide-pencil' : 'i-lucide-bell-plus'"
          color="neutral"
          variant="outline"
          @click="actions.editLogAlerts"
        />
      </UCard>
    </aside>
  </div>
</template>
