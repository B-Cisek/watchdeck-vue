import * as z from 'zod'
import type { ChannelTarget, ChannelType, NotificationChannel } from '@/types/notification'

/**
 * Icon of each channel type; Discord in its brand color. `simple-icons` needs the colon:
 * without it Iconify reads the prefix up to the first dash, i.e. collection `simple`.
 */
export const CHANNEL_ICONS: Record<ChannelType, { name: string; class: string }> = {
  email: { name: 'i-mdi:email', class: 'text-muted' },
  discord: { name: 'i-simple-icons:discord', class: 'text-[#5865F2]' },
}

/** Same rule as the API: a webhook made in Discord under Server Settings → Integrations. */
const DISCORD_WEBHOOK = /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/

const common = {
  name: z.string().trim().min(1, 'Name is required').max(100, 'Use 100 characters or fewer'),
  enabled: z.boolean(),
}

/** Form values of both channel types in, the request body of the chosen type out. */
export const channelSchema = z.discriminatedUnion('type', [
  z.object({
    ...common,
    type: z.literal('email'),
    config: z.object({ address: z.string().trim().pipe(z.email('Enter a valid email')) }),
  }),
  z.object({
    ...common,
    type: z.literal('discord'),
    config: z.object({
      webhookUrl: z
        .string()
        .trim()
        .regex(
          DISCORD_WEBHOOK,
          'Paste a webhook URL starting with https://discord.com/api/webhooks/',
        ),
    }),
  }),
])

/**
 * Where the channel sends to, for a list. A webhook URL is as good as a password,
 * so its token is left out.
 */
export function channelTarget(channel: ChannelTarget): string {
  if (channel.type === 'email') {
    return channel.config.address
  }
  const match = /^https:\/\/discord\.com\/api\/webhooks\/(\d+)\//.exec(channel.config.webhookUrl)
  return match ? `Webhook ${match[1]}` : 'Webhook'
}

export function sortChannels(channels: NotificationChannel[]): NotificationChannel[] {
  return [...channels].sort((a, b) => a.name.localeCompare(b.name))
}
