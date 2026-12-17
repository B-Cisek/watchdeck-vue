<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAlertRules } from '@/composables/useAlertRules'
import type { LogSource } from '@/types/log'
import type { Service } from '@/types/service'

/** Edits the log rules of a service: of one container each, or of all of them. */
const props = defineProps<{ service?: Service; logSources: LogSource[] }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })

const toast = useToast()
const rules = useAlertRules('container')
const saving = ref(false)
const failed = ref(false)

function load() {
  if (props.service) {
    rules.load({ serviceId: props.service.id })
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    failed.value = false
    load()
  }
})

async function save() {
  const { service } = props
  if (!service || rules.status.value !== 'ready' || !rules.validate()) {
    return
  }

  saving.value = true
  failed.value = false
  try {
    if (!(await rules.save(service.id))) {
      failed.value = true
      return
    }
  } finally {
    saving.value = false
  }

  open.value = false
  emit('saved')
  toast.add({
    title: 'Log alerts saved',
    description: service.name,
    icon: 'i-lucide-check',
    color: 'success',
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Log alerts"
    :description="`Get notified when the logs of ${service?.name ?? 'the service'} show a problem.`"
  >
    <template #body>
      <form class="space-y-4" @submit.prevent="save">
        <UAlert
          v-if="failed"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Some rules could not be saved."
          description="Fix the rules marked below and save again."
        />

        <USkeleton
          v-if="rules.status.value === 'loading'"
          class="h-48"
          role="status"
          aria-label="Loading log alerts"
        />
        <UAlert
          v-else-if="rules.status.value === 'error'"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load the log alerts"
          :actions="[
            {
              label: 'Retry',
              icon: 'i-lucide-refresh-cw',
              color: 'neutral',
              variant: 'outline',
              onClick: load,
            },
          ]"
        />
        <ServicesAlertRules
          v-else
          v-model:rules="rules.drafts.value"
          scope="container"
          :channels="rules.channels.value"
          :log-sources="logSources"
          :errors="rules.errors.value"
        />

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="subtle" @click="open = false" />
          <UButton
            label="Save"
            type="submit"
            :loading="saving"
            :disabled="rules.status.value !== 'ready'"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
