import { ref, watch } from 'vue'
import { logs as logsApi } from '@/api/logs'
import type { LogLine, LogSource } from '@/types/log'

/** Lines read per container; the stderr lines among them are the recent ones. */
const SCAN = 200

/** The newest stderr lines across the containers of a service, newest first. */
export function useRecentErrors(sources: () => LogSource[], limit = 5) {
  const lines = ref<LogLine[]>([])
  const status = ref<'loading' | 'ready' | 'error'>('loading')
  let latest = 0

  async function load() {
    const list = sources()
    const current = ++latest
    status.value = 'loading'
    const results = await Promise.allSettled(
      list.map(({ id }) => logsApi.lines(id, { limit: SCAN })),
    )
    if (current !== latest) {
      return
    }
    if (list.length && results.every(({ status }) => status === 'rejected')) {
      status.value = 'error'
      return
    }
    lines.value = results
      .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
      .filter(({ stream }) => stream === 'stderr')
      .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
      .slice(0, limit)
    status.value = 'ready'
  }

  // The list of containers refreshes every few seconds; only a new or removed one reloads.
  watch(
    () =>
      sources()
        .map(({ id }) => id)
        .join(),
    load,
    { immediate: true },
  )

  return { lines, status, load }
}
