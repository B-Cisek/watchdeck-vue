import type { AddedLogSource, AddLogSource, LogLine, LogLinesQuery, LogSource } from '@/types/log'
import { api } from '@/utils/api'

export const LOG_PAGE_SIZE = 500

export const logs = {
  async sources(serviceId: string): Promise<LogSource[]> {
    const { data } = await api.get<LogSource[]>(`/services/${serviceId}/log-sources`)
    return data
  },

  /** Returns the Vector config that sends the container's logs here. */
  async addSource(serviceId: string, source: AddLogSource): Promise<AddedLogSource> {
    const { data } = await api.post<AddedLogSource>(`/services/${serviceId}/log-sources`, source)
    return data
  },

  /**
   * The newest lines of one container, oldest first; with `before`, the ones older than that line.
   * The response also sets the cookie that lets the browser subscribe to the container's new lines.
   */
  async lines(
    sourceId: string,
    { limit = LOG_PAGE_SIZE, before }: LogLinesQuery = {},
  ): Promise<LogLine[]> {
    const { data } = await api.get<LogLine[]>(`/log-sources/${sourceId}/logs`, {
      params: { limit, before },
    })
    return data
  },
}
