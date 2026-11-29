export type CheckStatus = 'pending' | 'up' | 'down'
export type HttpCheckMethod = 'GET' | 'HEAD'

export interface HttpCheckTarget {
  type: 'http'
  config: { url: string; method: HttpCheckMethod; expectedStatus: number }
}

export interface TcpCheckTarget {
  type: 'tcp'
  config: { host: string; port: number }
}

export type CheckTarget = HttpCheckTarget | TcpCheckTarget

export type CreateCheck = CheckTarget & {
  name: string
  intervalSeconds: number
  timeoutSeconds: number
  /** A paused check is not run and does not count towards the status of its service. */
  enabled: boolean
}

export type Check = CreateCheck & {
  id: string
  serviceId: string
  status: CheckStatus
  lastCheckedAt: string | null
}

export type StatsRange = '24h' | '7d' | '30d' | '90d'

/** One bar of the uptime chart. Response times only count successful checks. */
export interface StatsBucket {
  from: string
  total: number
  ok: number
  /** Between 0 and 1; `null` when nothing ran, which is not the same as down. */
  uptime: number | null
  avgMs: number | null
  p95Ms: number | null
}

export interface CheckStats {
  range: StatsRange
  bucketSeconds: number
  from: string
  to: string
  total: number
  ok: number
  uptime: number | null
  avgMs: number | null
  /** Oldest first; the last one is still in progress. */
  buckets: StatsBucket[]
}
