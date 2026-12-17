<script setup lang="ts">
/** One alert rule in words, with a switch to turn it on or off. */
defineProps<{
  /** What it watches, when that is not clear from the list it is in. */
  subject?: string
  sentence: string
  delivery: string
}>()
const enabled = defineModel<boolean>('enabled', { required: true })
</script>

<template>
  <li class="flex items-start gap-3 px-4 py-3 sm:px-6">
    <USwitch
      v-model="enabled"
      :aria-label="`${sentence}: ${enabled ? 'on' : 'off'}`"
      class="mt-0.5"
    />
    <div class="min-w-0 flex-1" :class="!enabled && 'text-muted'">
      <p v-if="subject" class="text-sm text-muted">{{ subject }}</p>
      <p class="wrap-anywhere" :class="enabled && 'text-highlighted'">{{ sentence }}</p>
      <p class="text-sm text-muted">{{ enabled ? delivery : `Off. ${delivery}` }}</p>
    </div>
  </li>
</template>
