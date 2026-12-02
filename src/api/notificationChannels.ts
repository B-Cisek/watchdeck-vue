import type { NotificationChannel, SaveNotificationChannel } from '@/types/notification'
import { api, ignoreNotFound } from '@/utils/api'

export const notificationChannels = {
  async list(): Promise<NotificationChannel[]> {
    const { data } = await api.get<NotificationChannel[]>('/notification-channels')
    return data
  },

  async create(channel: SaveNotificationChannel): Promise<NotificationChannel> {
    const { data } = await api.post<NotificationChannel>('/notification-channels', channel)
    return data
  },

  /** Replaces the whole channel, its type included. */
  async update(id: string, channel: SaveNotificationChannel): Promise<NotificationChannel> {
    const { data } = await api.put<NotificationChannel>(`/notification-channels/${id}`, channel)
    return data
  },

  /** A channel that is already gone counts as removed. */
  remove(id: string): Promise<void> {
    return ignoreNotFound(api.delete(`/notification-channels/${id}`))
  },
}
