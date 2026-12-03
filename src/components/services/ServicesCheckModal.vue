<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import type * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { checks } from '@/api/checks'
import { useAlertRules } from '@/composables/useAlertRules'
import type { Check, CheckTarget, HttpCheckMethod } from '@/types/check'
import type { Service } from '@/types/service'
import { checkSchema, formatSeconds } from '@/utils/checks'
import { fieldErrors } from '@/utils/violations'

/** Edits `check` when given, otherwise adds a new check to `service`. */
const props = defineProps<{ service?: Service; check?: Check }>()
const emit = defineEmits<{ saved: [check: Check] }>()
const open = defineModel<boolean>('open', { default: false })

type Schema = z.output<typeof checkSchema>

const FIELDS = [
  'name',
  'type',
  'config.url',
  'config.method',
  'config.expectedStatus',
  'config.host',
  'config.port',
  'intervalSeconds',
  'timeoutSeconds',
] as const

const typeItems = [
  { label: 'HTTP', value: 'http', description: 'A URL answers with the expected status.' },
  { label: 'TCP', value: 'tcp', description: 'A port accepts connections.' },
]

const INTERVALS = [
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '5 minutes', value: 300 },
  { label: '15 minutes', value: 900 },
  { label: '1 hour', value: 3600 },
]

const methodItems: HttpCheckMethod[] = ['GET', 'HEAD']

function initialState(check?: Check) {
  return {
    name: check?.name ?? '',
    type: check?.type ?? ('http' as CheckTarget['type']),
    config: {
      url: '',
      method: 'GET' as HttpCheckMethod,
      expectedStatus: 200,
      host: '',
      port: undefined as number | undefined,
      ...check?.config,
    },
    intervalSeconds: check?.intervalSeconds ?? 60,
    timeoutSeconds: check?.timeoutSeconds ?? 5,
    enabled: check?.enabled ?? true,
  }
}

const toast = useToast()
const form = useTemplateRef('form')
const state = reactive(initialState())
const failed = ref(false)
const rules = useAlertRules('check')
/**
 * Set once the check is saved while its rules are not: the next try updates this check
 * instead of adding another one.
 */
const savedCheck = ref<Check>()
const rulesFailed = ref(false)

const editing = computed(() => !!(savedCheck.value ?? props.check))
// An interval set through the API may not be one of the presets.
const intervalItems = computed(() => {
  const current = props.check?.intervalSeconds
  return current === undefined || INTERVALS.some(({ value }) => value === current)
    ? INTERVALS
    : [...INTERVALS, { label: formatSeconds(current), value: current }].sort(
        (a, b) => a.value - b.value,
      )
})

watch(open, (isOpen) => {
  if (isOpen) {
    Object.assign(state, initialState(props.check))
    failed.value = false
    rulesFailed.value = false
    savedCheck.value = undefined
    rules.load(props.check ? { checkId: props.check.id } : null)
  }
})

watch(
  () => state.type,
  () => form.value?.clear(),
)

async function onSubmit({ data }: FormSubmitEvent<Schema>) {
  const { service } = props
  const current = savedCheck.value ?? props.check
  const save = current
    ? () => checks.update(current.id, data)
    : service && (() => checks.create(service.id, data))
  // Rules that could not be loaded are left as they are; the check can still be saved.
  const withRules = rules.status.value === 'ready'
  if (!save || rules.status.value === 'loading' || (withRules && !rules.validate())) {
    return
  }

  failed.value = false
  rulesFailed.value = false
  let check: Check
  try {
    check = await save()
  } catch (e) {
    const errors = fieldErrors(e, FIELDS)
    form.value?.setErrors(errors)
    failed.value = !errors.length
    return
  }

  emit('saved', check)
  if (withRules && !(await rules.save(check.serviceId, check.id))) {
    savedCheck.value = check
    rulesFailed.value = true
    return
  }

  open.value = false
  toast.add({
    title: current ? 'Check saved' : 'Check added',
    description: service ? `${check.name} in ${service.name}` : check.name,
    icon: 'i-lucide-check',
    color: 'success',
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? 'Edit check' : 'New check'"
    :description="
      editing
        ? 'Changing the type or target starts the check over as pending.'
        : `Watch whether ${service?.name ?? 'the service'} is up.`
    "
  >
    <template #body>
      <!-- Validates on submit only, like login: a blur error shifts the layout mid-click. -->
      <UForm
        ref="form"
        :schema="checkSchema"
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
          :title="`Could not ${editing ? 'save' : 'add'} the check. Please try again.`"
        />
        <UAlert
          v-if="rulesFailed"
          role="alert"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          title="The check is saved, but some notification rules are not."
          description="Fix the rules marked below and save again."
        />

        <UFormField label="Name" name="name" required>
          <UInput v-model="state.name" placeholder="Home page" autofocus class="w-full" />
        </UFormField>

        <UFormField label="Type" name="type">
          <URadioGroup
            v-model="state.type"
            :items="typeItems"
            variant="card"
            orientation="horizontal"
            :ui="{ fieldset: 'grid grid-cols-2 w-full', item: 'min-w-0' }"
          />
        </UFormField>

        <template v-if="state.type === 'http'">
          <UFormField label="URL" name="config.url" required>
            <UInput
              v-model="state.config.url"
              inputmode="url"
              placeholder="https://example.com/health"
              class="w-full"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Method" name="config.method">
              <USelect v-model="state.config.method" :items="methodItems" class="w-full" />
            </UFormField>
            <UFormField
              label="Expected status"
              name="config.expectedStatus"
              help="Redirects are not followed."
            >
              <UInputNumber
                v-model="state.config.expectedStatus"
                :min="100"
                :max="599"
                class="w-full"
              />
            </UFormField>
          </div>
        </template>

        <div v-if="state.type === 'tcp'" class="grid grid-cols-3 gap-4">
          <UFormField label="Host" name="config.host" required class="col-span-2">
            <UInput v-model="state.config.host" placeholder="shop-db" class="w-full" />
          </UFormField>
          <UFormField label="Port" name="config.port" required>
            <UInputNumber
              v-model="state.config.port"
              :min="1"
              :max="65535"
              :format-options="{ useGrouping: false }"
              :increment="false"
              :decrement="false"
              placeholder="5432"
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Check every" name="intervalSeconds">
            <USelect v-model="state.intervalSeconds" :items="intervalItems" class="w-full" />
          </UFormField>
          <UFormField label="Timeout (seconds)" name="timeoutSeconds">
            <UInputNumber v-model="state.timeoutSeconds" :min="1" :max="60" class="w-full" />
          </UFormField>
        </div>

        <UFormField
          name="enabled"
          :help="
            state.enabled
              ? 'Runs on schedule and counts towards the service status.'
              : 'Kept with its history, but not run until you turn it back on.'
          "
        >
          <USwitch v-model="state.enabled" label="Active" />
        </UFormField>

        <section
          aria-labelledby="check-notifications"
          class="space-y-3 border-t border-default pt-4"
        >
          <div>
            <h3 id="check-notifications" class="font-medium text-highlighted">Notifications</h3>
            <p class="text-sm text-muted">Where to send an alert, and after how many failures.</p>
          </div>

          <USkeleton
            v-if="rules.status.value === 'loading'"
            class="h-24"
            role="status"
            aria-label="Loading notification rules"
          />
          <UAlert
            v-else-if="rules.status.value === 'error'"
            role="alert"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="Could not load the notification rules"
            :actions="[
              {
                label: 'Retry',
                icon: 'i-lucide-refresh-cw',
                color: 'neutral',
                variant: 'outline',
                onClick: () => rules.load(check ? { checkId: check.id } : null),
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
        </section>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="subtle" @click="open = false" />
          <UButton :label="editing ? 'Save' : 'Add check'" type="submit" loading-auto />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
