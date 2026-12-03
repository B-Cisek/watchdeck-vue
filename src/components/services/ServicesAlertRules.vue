<script setup lang="ts">
import { computed } from 'vue'
import type { SelectItem } from '@nuxt/ui'
import type { AlertRuleScope } from '@/types/alertRule'
import type { LogSource } from '@/types/log'
import type { NotificationChannel } from '@/types/notification'
import {
  CHECK_TRIGGER_ITEMS,
  COOLDOWN_ITEMS,
  LIST_ERRORS,
  LOG_TRIGGER_ITEMS,
  newDraft,
  WINDOW_ITEMS,
  type AlertRuleDraft,
  type RuleErrors,
} from '@/utils/alertRules'
import { formatSeconds } from '@/utils/checks'
import { CHANNEL_ICONS } from '@/utils/notifications'

/** Edits the notification rules of a check, or the log rules of a service. */
const props = defineProps<{
  scope: AlertRuleScope
  channels: NotificationChannel[]
  /** For log rules: the containers a rule can watch. */
  logSources?: LogSource[]
  errors: Record<string, RuleErrors>
}>()
const rules = defineModel<AlertRuleDraft[]>('rules', { required: true })

/** Select items cannot hold null: this stands for "every container". */
const ALL_CONTAINERS = 'all'

const channelItems = computed(() =>
  props.channels.map((channel) => ({
    label: channel.enabled ? channel.name : `${channel.name} (off)`,
    value: channel.id,
    icon: CHANNEL_ICONS[channel.type].name,
    ui: { itemLeadingIcon: CHANNEL_ICONS[channel.type].class },
  })),
) satisfies { value: SelectItem[] }

const containerItems = computed(() => [
  { label: 'All containers', value: ALL_CONTAINERS, icon: 'i-lucide-layers' },
  ...(props.logSources ?? []).map((source) => ({
    label: source.host ? `${source.containerName} on ${source.host}` : source.containerName,
    value: source.id,
    icon: 'i-lucide-container',
  })),
])

/** A value set through the API may not be one of the presets. */
function withCurrent(items: { label: string; value: number }[], current: number) {
  return items.some(({ value }) => value === current)
    ? items
    : [...items, { label: formatSeconds(current), value: current }].sort(
        (a, b) => a.value - b.value,
      )
}

function add() {
  rules.value = [...rules.value, newDraft(props.scope, props.channels)]
}

function remove(key: string) {
  rules.value = rules.value.filter((rule) => rule.key !== key)
}

function errorOf(rule: AlertRuleDraft, field: keyof RuleErrors): string | undefined {
  return props.errors[rule.key]?.[field]
}
</script>

<template>
  <div class="space-y-3">
    <UAlert
      v-if="errors[LIST_ERRORS]?.rule"
      role="alert"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="errors[LIST_ERRORS]?.rule"
    />

    <UAlert
      v-if="!channels.length"
      color="neutral"
      variant="subtle"
      icon="i-lucide-bell-off"
      title="No notification channels yet"
      description="Add an email or Discord channel in Settings, then pick it here."
      :actions="[
        {
          label: 'Open settings',
          color: 'neutral',
          variant: 'outline',
          to: '/settings/notifications',
        },
      ]"
    />

    <ul v-if="rules.length" class="space-y-3" aria-label="Notification rules">
      <li
        v-for="rule in rules"
        :key="rule.key"
        class="space-y-3 rounded-lg bg-elevated/50 p-3 ring ring-default"
      >
        <UAlert
          v-if="errorOf(rule, 'rule')"
          role="alert"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorOf(rule, 'rule')"
        />

        <div v-if="scope === 'check'" class="grid grid-cols-[1fr_8rem] gap-3">
          <UFormField label="When the check" :error="errorOf(rule, 'trigger')">
            <USelect v-model="rule.trigger" :items="CHECK_TRIGGER_ITEMS" class="w-full" />
          </UFormField>
          <UFormField
            v-if="rule.trigger === 'check_failed'"
            label="Times in a row"
            :error="errorOf(rule, 'failures')"
          >
            <UInputNumber v-model="rule.failures" :min="1" :max="100" class="w-full" />
          </UFormField>
          <UFormField v-else label="After failures" :error="errorOf(rule, 'afterFailures')">
            <UInputNumber v-model="rule.afterFailures" :min="1" :max="100" class="w-full" />
          </UFormField>
        </div>

        <template v-else>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Container" :error="errorOf(rule, 'logSourceId')">
              <USelect
                :model-value="rule.logSourceId ?? ALL_CONTAINERS"
                :items="containerItems"
                class="w-full"
                @update:model-value="
                  (value) => (rule.logSourceId = value === ALL_CONTAINERS ? null : String(value))
                "
              />
            </UFormField>
            <UFormField label="When a line" :error="errorOf(rule, 'trigger')">
              <USelect v-model="rule.trigger" :items="LOG_TRIGGER_ITEMS" class="w-full" />
            </UFormField>
          </div>

          <UFormField
            v-if="rule.trigger === 'log_contains'"
            label="Text"
            :error="errorOf(rule, 'text')"
          >
            <div class="flex items-center gap-3">
              <UInput v-model="rule.text" placeholder="ERROR" class="min-w-0 flex-1" />
              <UCheckbox v-model="rule.caseSensitive" label="Match case" class="shrink-0" />
            </div>
          </UFormField>
          <UFormField
            v-else
            label="Pattern"
            help="PCRE with delimiters and flags."
            :error="errorOf(rule, 'pattern')"
          >
            <UInput
              v-model="rule.pattern"
              placeholder='/HTTP\/1\.1" 5\d\d/i'
              class="w-full font-mono"
            />
          </UFormField>

          <div class="grid grid-cols-3 gap-3">
            <UFormField label="Times" :error="errorOf(rule, 'occurrences')">
              <UInputNumber v-model="rule.occurrences" :min="1" :max="10000" class="w-full" />
            </UFormField>
            <UFormField label="Within" :error="errorOf(rule, 'windowSeconds')">
              <USelect
                v-model="rule.windowSeconds"
                :items="withCurrent(WINDOW_ITEMS, rule.windowSeconds)"
                :disabled="(rule.occurrences ?? 1) <= 1"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Then quiet for" :error="errorOf(rule, 'cooldownSeconds')">
              <USelect
                v-model="rule.cooldownSeconds"
                :items="withCurrent(COOLDOWN_ITEMS, rule.cooldownSeconds)"
                class="w-full"
              />
            </UFormField>
          </div>
        </template>

        <UFormField label="Notify" :error="errorOf(rule, 'channelIds')">
          <USelectMenu
            v-model="rule.channelIds"
            :items="channelItems"
            value-key="value"
            multiple
            placeholder="Choose channels"
            :search-input="false"
            class="w-full"
          />
        </UFormField>

        <div class="flex items-center justify-between gap-2">
          <USwitch v-model="rule.enabled" label="Active" />
          <UButton
            label="Remove"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="sm"
            @click="remove(rule.key)"
          />
        </div>
      </li>
    </ul>

    <p v-else-if="channels.length" class="text-sm text-muted">
      {{
        scope === 'check'
          ? 'No notifications for this check yet.'
          : 'No notifications for these logs yet.'
      }}
    </p>

    <UButton
      label="Add rule"
      icon="i-lucide-bell-plus"
      color="neutral"
      variant="subtle"
      :disabled="!channels.length"
      @click="add"
    />
  </div>
</template>
