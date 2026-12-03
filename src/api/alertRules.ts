import type { AlertRule, AlertRulesFilter, SaveAlertRule } from '@/types/alertRule'
import { api, ignoreNotFound } from '@/utils/api'

export const alertRules = {
  /** Oldest first. */
  async list(filter: AlertRulesFilter = {}): Promise<AlertRule[]> {
    const { data } = await api.get<AlertRule[]>('/alert-rules', { params: filter })
    return data
  },

  /** The check or log source must be of the service. */
  async create(serviceId: string, rule: SaveAlertRule): Promise<AlertRule> {
    const { data } = await api.post<AlertRule>(`/services/${serviceId}/alert-rules`, rule)
    return data
  },

  /** Replaces the whole rule. A new trigger, config or subject starts its counting over. */
  async update(id: string, rule: SaveAlertRule): Promise<AlertRule> {
    const { data } = await api.put<AlertRule>(`/alert-rules/${id}`, rule)
    return data
  },

  /** A rule that is already gone counts as removed. */
  remove(id: string): Promise<void> {
    return ignoreNotFound(api.delete(`/alert-rules/${id}`))
  },
}
