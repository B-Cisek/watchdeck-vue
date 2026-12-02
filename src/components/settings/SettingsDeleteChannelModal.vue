<script setup lang="ts">
import { ref, watch } from 'vue'
import { notificationChannels } from '@/api/notificationChannels'
import type { NotificationChannel } from '@/types/notification'

const props = defineProps<{ channel?: NotificationChannel }>()

const emit = defineEmits<{ deleted: [channel: NotificationChannel] }>()
const open = defineModel<boolean>('open', { default: false })

const toast = useToast()
const failed = ref(false)

watch(open, (isOpen) => {
  if (isOpen) {
    failed.value = false
  }
})

async function onDelete() {
  const { channel } = props
  if (!channel) {
    return
  }
  failed.value = false
  try {
    await notificationChannels.remove(channel.id)
    emit('deleted', channel)
    open.value = false
    toast.add({
      title: 'Channel deleted',
      description: channel.name,
      icon: 'i-lucide-trash-2',
      color: 'success',
    })
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`Delete ${channel?.name}?`"
    description="It gets no more notifications. To stop them for a while, turn it off instead. This cannot be undone."
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="failed"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not delete the channel. Please try again."
        />

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="subtle" @click="open = false" />
          <UButton label="Delete" color="error" loading-auto @click="onDelete" />
        </div>
      </div>
    </template>
  </UModal>
</template>
