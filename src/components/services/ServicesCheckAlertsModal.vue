<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAlertRules } from '@/composables/useAlertRules'
import type { Check } from '@/types/check'

/** Edits the alert rules of one check. */
const props = defineProps<{ check?: Check }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })

const toast = useToast()
const rules = useAlertRules('check')
const saving = ref(false)
const failed = ref(false)

function load() {
  if (props.check) {
    rules.load({ checkId: props.check.id })
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    failed.value = false
    load()
  }
})

async function save() {
  const { check } = props
  if (!check || rules.status.value !== 'ready' || !rules.validate()) {
    return
  }

  saving.value = true
  failed.value = false
  try {
    if (!(await rules.save(check.serviceId, check.id))) {
      failed.value = true
      return
    }
  } finally {
    saving.value = false
  }

  open.value = false
  emit('saved')
  toast.add({
    title: 'Alerts saved',
    description: check.name,
    icon: 'i-lucide-check',
    color: 'success',
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`Alerts for ${check?.name ?? 'the check'}`"
    description="Get notified when the check fails or is back up."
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
          aria-label="Loading alerts"
        />
        <UAlert
          v-else-if="rules.status.value === 'error'"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load the alerts"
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
          scope="check"
          :channels="rules.channels.value"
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
