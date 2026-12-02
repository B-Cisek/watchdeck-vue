<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import type * as z from 'zod'
import type { FormSubmitEvent, SelectItem } from '@nuxt/ui'
import { notificationChannels } from '@/api/notificationChannels'
import type { ChannelType, NotificationChannel } from '@/types/notification'
import { CHANNEL_ICONS, channelSchema } from '@/utils/notifications'
import { fieldErrors } from '@/utils/violations'

/** Edits `channel` when given, otherwise adds a new one. */
const props = defineProps<{ channel?: NotificationChannel }>()
const emit = defineEmits<{ saved: [channel: NotificationChannel] }>()
const open = defineModel<boolean>('open', { default: false })

type Schema = z.output<typeof channelSchema>

const FIELDS = ['name', 'type', 'config.address', 'config.webhookUrl'] as const

const typeItems = (
  [
    { label: 'Email', value: 'email', description: 'A message to one address.' },
    { label: 'Discord', value: 'discord', description: 'A post through a channel webhook.' },
  ] as const
).map((item) => ({
  ...item,
  icon: CHANNEL_ICONS[item.value].name,
  ui: { itemLeadingIcon: CHANNEL_ICONS[item.value].class },
})) satisfies SelectItem[]

function initialState(channel?: NotificationChannel) {
  return {
    name: channel?.name ?? '',
    type: channel?.type ?? ('email' as ChannelType),
    // Both types' fields, so switching the type back and forth keeps what was typed.
    config: { address: '', webhookUrl: '', ...channel?.config },
    enabled: channel?.enabled ?? true,
  }
}

const toast = useToast()
const form = useTemplateRef('form')
const state = reactive(initialState())
const failed = ref(false)

const editing = computed(() => !!props.channel)

watch(open, (isOpen) => {
  if (isOpen) {
    Object.assign(state, initialState(props.channel))
    failed.value = false
  }
})

watch(
  () => state.type,
  () => form.value?.clear(),
)

async function onSubmit({ data }: FormSubmitEvent<Schema>) {
  const current = props.channel
  failed.value = false
  try {
    const channel = current
      ? await notificationChannels.update(current.id, data)
      : await notificationChannels.create(data)
    emit('saved', channel)
    open.value = false
    toast.add({
      title: current ? 'Channel saved' : 'Channel added',
      description: channel.name,
      icon: 'i-lucide-check',
      color: 'success',
    })
  } catch (e) {
    const errors = fieldErrors(e, FIELDS)
    form.value?.setErrors(errors)
    failed.value = !errors.length
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? 'Edit channel' : 'New channel'"
    description="Where to send a notification when a check goes down or comes back up."
  >
    <template #body>
      <!-- Validates on submit only, like login: a blur error shifts the layout mid-click. -->
      <UForm
        ref="form"
        :schema="channelSchema"
        :state="state"
        :validate-on="[]"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UAlert
          v-if="failed"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="`Could not ${editing ? 'save' : 'add'} the channel. Please try again.`"
        />

        <UFormField label="Name" name="name" required>
          <UInput v-model="state.name" placeholder="On-call team" autofocus class="w-full" />
        </UFormField>

        <UFormField label="Type" name="type">
          <USelect
            v-model="state.type"
            :items="typeItems"
            :icon="CHANNEL_ICONS[state.type].name"
            :ui="{ leadingIcon: CHANNEL_ICONS[state.type].class }"
            class="w-full"
          />
        </UFormField>

        <UFormField v-if="state.type === 'email'" label="Email" name="config.address" required>
          <UInput
            v-model="state.config.address"
            type="email"
            placeholder="oncall@example.com"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-else
          label="Webhook URL"
          name="config.webhookUrl"
          help="In Discord: channel settings → Integrations → Webhooks → Copy Webhook URL."
          required
        >
          <UInput
            v-model="state.config.webhookUrl"
            inputmode="url"
            placeholder="https://discord.com/api/webhooks/…"
            class="w-full"
          />
        </UFormField>

        <UFormField
          name="enabled"
          :help="
            state.enabled
              ? 'Gets a notification on every status change.'
              : 'Kept, but gets no notifications until you turn it back on.'
          "
        >
          <USwitch v-model="state.enabled" label="Active" />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="subtle" @click="open = false" />
          <UButton :label="editing ? 'Save' : 'Add channel'" type="submit" loading-auto />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
