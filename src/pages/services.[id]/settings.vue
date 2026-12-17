<script setup lang="ts">
import { computed } from 'vue'
import { useServicePage } from '@/composables/useServicePage'
import { count } from '@/utils/text'

const page = useServicePage()
const { service, checks, sources, rules, actions } = page

const removes = computed(() =>
  [
    count(checks.value.length, 'check'),
    count(sources.value.length, 'container'),
    count(rules.value.length, 'alert'),
  ].join(', '),
)
</script>

<template>
  <div class="w-full max-w-2xl space-y-6">
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="font-semibold text-highlighted">General</h2>
      </template>
      <dl class="divide-y divide-default">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <dt class="w-24 text-muted">Name</dt>
          <dd class="min-w-0 flex-1 font-medium text-highlighted">{{ service?.name }}</dd>
          <dd>
            <UButton
              label="Rename"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              @click="actions.rename"
            />
          </dd>
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <dt class="w-24 text-muted">Group</dt>
          <dd class="min-w-0 flex-1">{{ service?.group?.name ?? 'No group' }}</dd>
        </div>
      </dl>
    </UCard>

    <UCard
      :ui="{
        root: 'ring-error/40',
        body: 'flex flex-wrap items-center gap-x-6 gap-y-3',
      }"
    >
      <div class="min-w-0 flex-1 basis-72">
        <h2 class="font-semibold text-highlighted">Delete {{ service?.name }}</h2>
        <p class="text-muted">Removes its {{ removes }} and all their history.</p>
      </div>
      <UButton
        label="Delete service"
        icon="i-lucide-trash-2"
        color="error"
        variant="outline"
        @click="actions.remove"
      />
    </UCard>
  </div>
</template>
