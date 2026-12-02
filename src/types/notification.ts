export interface EmailChannelTarget {
  type: 'email'
  config: { address: string }
}

export interface DiscordChannelTarget {
  type: 'discord'
  config: { webhookUrl: string }
}

export type ChannelTarget = EmailChannelTarget | DiscordChannelTarget
export type ChannelType = ChannelTarget['type']

export type SaveNotificationChannel = ChannelTarget & {
  name: string
  /** A disabled channel is kept but gets no notifications. */
  enabled: boolean
}

export type NotificationChannel = SaveNotificationChannel & { id: string }
