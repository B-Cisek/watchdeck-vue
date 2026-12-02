<script setup lang="ts">
import { ref } from 'vue'
import { notificationChannels } from '@/api/notificationChannels'
import type { NotificationChannel } from '@/types/notification'
import { sortChannels } from '@/utils/notifications'

const channels = ref<NotificationChannel[]>([])
const status = ref<'loading' | 'ready' | 'error'>('loading')

const editModalOpen = ref(false)
const deleteModalOpen = ref(false)
/** The channel a modal works on; none in the edit modal adds a new one. */
const selected = ref<NotificationChannel>()

async function load() {
  status.value = 'loading'
  try {
    channels.value = sortChannels(await notificationChannels.list())
    status.value = 'ready'
  } catch {
    status.value = 'error'
  }
}

function add() {
  selected.value = undefined
  editModalOpen.value = true
}

function edit(channel: NotificationChannel) {
  selected.value = channel
  editModalOpen.value = true
}

function confirmDelete(channel: NotificationChannel) {
  selected.value = channel
  deleteModalOpen.value = true
}

function onSaved(channel: NotificationChannel) {
  channels.value = sortChannels([...channels.value.filter(({ id }) => id !== channel.id), channel])
}

function onDeleted(channel: NotificationChannel) {
  channels.value = channels.value.filter(({ id }) => id !== channel.id)
}

load()
</script>

<template>
  <div>
    <UPageCard title="Notification channels" variant="naked" orientation="horizontal" class="mb-4">
      <UButton
        label="New channel"
        icon="i-lucide-plus"
        color="neutral"
        :disabled="status !== 'ready'"
        class="w-fit lg:ms-auto"
        @click="add"
      />
    </UPageCard>

    <div v-if="status === 'loading'" class="space-y-2" role="status" aria-label="Loading channels">
      <USkeleton v-for="i in 2" :key="i" class="h-16 w-full" />
    </div>

    <UEmpty
      v-else-if="status === 'error'"
      role="alert"
      variant="naked"
      icon="i-lucide-circle-alert"
      title="Could not load channels"
      description="Check your connection and try again."
      :actions="[{ label: 'Retry', icon: 'i-lucide-refresh-cw', color: 'neutral', onClick: load }]"
    />

    <UEmpty
      v-else-if="!channels.length"
      variant="subtle"
      icon="i-lucide-bell-off"
      title="No channels yet"
      description="Nobody hears about a check going down. Add an email address or a Discord webhook."
      :actions="[{ label: 'New channel', icon: 'i-lucide-plus', onClick: add }]"
    />

    <UPageCard v-else variant="subtle">
      <template v-for="(channel, index) in channels" :key="channel.id">
        <USeparator v-if="index" />
        <SettingsChannelRow
          :channel="channel"
          @edit="edit(channel)"
          @delete="confirmDelete(channel)"
        />
      </template>
    </UPageCard>

    <SettingsChannelModal v-model:open="editModalOpen" :channel="selected" @saved="onSaved" />
    <SettingsDeleteChannelModal
      v-model:open="deleteModalOpen"
      :channel="selected"
      @deleted="onDeleted"
    />
  </div>
</template>
