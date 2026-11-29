import * as z from 'zod'
import type { LogLine, LogStream } from '@/types/log'

export interface LogFilter {
  query: string
  stream: LogStream | 'all'
}

export function filterLogs(lines: LogLine[], { query, stream }: LogFilter): LogLine[] {
  const search = query.trim().toLowerCase()

  return lines.filter(
    (line) =>
      (stream === 'all' || line.stream === stream) && line.message.toLowerCase().includes(search),
  )
}

/** The Mercure topic of a log source's new lines; the same string the API grants. */
export function logTopic(sourceId: string): string {
  return `log-sources/${sourceId}`
}

/**
 * Joins lines from a fetch and from the live stream: each line once, oldest first.
 * Ordered by time, then id, like the API, as batches may arrive out of order.
 * Beyond `max`, the oldest lines are dropped.
 */
export function mergeLines(current: LogLine[], incoming: LogLine[], max = Infinity): LogLine[] {
  const byId = new Map(current.map((line) => [line.id, line]))
  for (const line of incoming) {
    byId.set(line.id, line)
  }

  const merged = [...byId.values()].sort(
    (a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt) || a.id - b.id,
  )

  return merged.length > max ? merged.slice(merged.length - max) : merged
}

/** Same rules as the API: Docker's own rule for container names. */
export const logSourceSchema = z.object({
  containerName: z
    .string()
    .trim()
    .min(1, 'Container name is required')
    .max(255, 'Use 255 characters or fewer')
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/, 'Use the name docker ps shows: letters, digits, _ . -'),
  host: z
    .string()
    .trim()
    .max(100, 'Use 100 characters or fewer')
    .transform((host) => host || null),
})
