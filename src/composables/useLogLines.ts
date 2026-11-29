import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import { LOG_PAGE_SIZE, logs as logsApi } from '@/api/logs'
import { config } from '@/config/env'
import type { LogLine } from '@/types/log'
import { logTopic, mergeLines } from '@/utils/logs'

/** Lines kept per container; beyond it the oldest go, so a busy container can stay open for hours. */
const MAX_LINES = 5_000
/** The wait before a new subscription doubles with each failed one, up to the max. */
const RECONNECT_DELAY = 5_000
const MAX_RECONNECT_DELAY = 120_000

/**
 * The lines of one log source: its newest lines, then the new ones as the Mercure hub pushes them.
 *
 * The fetch comes first, as its response sets the cookie the hub asks for. Each time the stream
 * opens, also after a reconnect, the newest lines are fetched again to fill what it missed;
 * lines are merged by id, so overlaps show once.
 */
export function useLogLines(sourceId: () => string | null) {
  const lines = shallowRef<LogLine[]>([])
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  /** Whether new lines arrive by themselves. */
  const live = ref(false)
  const hasOlder = ref(false)
  const loadingOlder = ref(false)

  let stream: EventSource | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let reconnectDelay = RECONNECT_DELAY
  /** Tells a response of the source shown from one of a source left meanwhile. */
  let generation = 0

  function close() {
    clearTimeout(reconnectTimer)
    reconnectDelay = RECONNECT_DELAY
    stream?.close()
    stream = null
    live.value = false
  }

  function merge(incoming: LogLine[]) {
    const merged = mergeLines(lines.value, incoming, MAX_LINES)
    if (merged.length < lines.value.length + incoming.length && merged.length === MAX_LINES) {
      hasOlder.value = true
    }
    lines.value = merged
  }

  async function fetchNewest(id: string, current: number): Promise<boolean> {
    try {
      const newest = await logsApi.lines(id)
      if (current !== generation) {
        return false
      }
      if (lines.value.length === 0) {
        hasOlder.value = newest.length === LOG_PAGE_SIZE
      }
      merge(newest)
      return true
    } catch {
      return false
    }
  }

  function subscribe(id: string, current: number) {
    const url = new URL(config.mercureUrl, window.location.origin)
    url.searchParams.append('match', logTopic(id))
    const source = new EventSource(url, { withCredentials: true })
    stream = source

    source.onopen = () => {
      live.value = true
      reconnectDelay = RECONNECT_DELAY
      void fetchNewest(id, current)
    }
    source.onmessage = (event: MessageEvent<string>) => {
      merge(JSON.parse(event.data) as LogLine[])
    }
    source.onerror = () => {
      live.value = false
      // CONNECTING: the browser retries by itself. CLOSED: it gave up, e.g. on a 401 once the
      // cookie expired or a 404 with no hub; a new fetch renews the cookie before the next try.
      if (source.readyState === EventSource.CLOSED && current === generation) {
        reconnectTimer = setTimeout(() => void reconnect(id, current), reconnectDelay)
        reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY)
      }
    }
  }

  async function reconnect(id: string, current: number) {
    if (current !== generation) {
      return
    }
    stream?.close()
    await fetchNewest(id, current)
    if (current === generation) {
      subscribe(id, current)
    }
  }

  async function open(id: string | null) {
    const current = ++generation
    close()
    lines.value = []
    hasOlder.value = false
    if (id === null) {
      status.value = 'idle'
      return
    }

    status.value = 'loading'
    if (!(await fetchNewest(id, current))) {
      if (current === generation) {
        status.value = 'error'
      }
      return
    }
    status.value = 'ready'
    subscribe(id, current)
  }

  async function loadOlder() {
    const id = sourceId()
    const oldest = lines.value[0]
    if (id === null || !oldest || loadingOlder.value) {
      return
    }
    const current = generation
    loadingOlder.value = true
    try {
      const older = await logsApi.lines(id, { before: oldest.id })
      if (current === generation) {
        hasOlder.value = older.length === LOG_PAGE_SIZE
        // No limit here: the reader asked for them.
        lines.value = mergeLines(older, lines.value)
      }
    } catch {
      // The button stays; the reader can try again.
    } finally {
      loadingOlder.value = false
    }
  }

  watch(sourceId, open, { immediate: true })
  onScopeDispose(() => {
    generation++
    close()
  })

  return { lines, status, live, hasOlder, loadingOlder, loadOlder, reload: () => open(sourceId()) }
}
