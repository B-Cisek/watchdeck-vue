import { ref, watch } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { logs as logsApi } from '@/api/logs'
import type { LogSource } from '@/types/log'

/** A service's log sources, refreshed while the page is visible to keep "last line" current. */
export function useLogSources(serviceId: () => string) {
  const sources = ref<LogSource[]>([])
  const status = ref<'loading' | 'ready' | 'error'>('loading')

  async function load() {
    const id = serviceId()
    status.value = 'loading'
    try {
      const list = await logsApi.sources(id)
      // The route may have moved to another service meanwhile.
      if (id !== serviceId()) {
        return
      }
      sources.value = list
      status.value = 'ready'
    } catch {
      if (id === serviceId()) {
        status.value = 'error'
      }
    }
  }

  async function refresh() {
    const id = serviceId()
    if (status.value !== 'ready' || document.hidden) {
      return
    }
    const before = sources.value
    try {
      const list = await logsApi.sources(id)
      // A source added in the meantime may be missing from this response.
      if (id === serviceId() && sources.value === before) {
        sources.value = list
      }
    } catch {
      // The next refresh tries again.
    }
  }

  function addSource(source: LogSource) {
    sources.value = [...sources.value, source]
  }

  watch(serviceId, load, { immediate: true })
  useIntervalFn(refresh, 5_000)

  return { sources, status, load, addSource }
}
