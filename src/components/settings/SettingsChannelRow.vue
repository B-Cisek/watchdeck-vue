<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { NotificationChannel } from '@/types/notification'
import { CHANNEL_ICONS, channelTarget } from '@/utils/notifications'

defineProps<{ channel: NotificationChannel }>()
const emit = defineEmits<{ edit: []; delete: [] }>()

const menuItems: DropdownMenuItem[][] = [
  [{ label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => emit('edit') }],
  [{ label: 'Delete', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => emit('delete') }],
]
</script>

<template>
  <div class="flex items-center gap-3 text-base" :class="{ 'opacity-60': !channel.enabled }">
    <UIcon
      :name="CHANNEL_ICONS[channel.type].name"
      :class="CHANNEL_ICONS[channel.type].class"
      class="size-5 shrink-0"
    />
    <div class="min-w-0">
      <p class="truncate font-medium text-highlighted">{{ channel.name }}</p>
      <p class="truncate text-sm text-muted">{{ channelTarget(channel) }}</p>
    </div>
    <UBadge
      v-if="!channel.enabled"
      label="Off"
      color="neutral"
      variant="subtle"
      class="ms-auto shrink-0"
    />
    <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
      <UButton
        icon="i-lucide-ellipsis-vertical"
        color="neutral"
        variant="ghost"
        size="sm"
        :class="{ 'ms-auto': channel.enabled }"
        class="-me-1.5 shrink-0"
        :aria-label="`Actions for ${channel.name}`"
      />
    </UDropdownMenu>
  </div>
</template>
