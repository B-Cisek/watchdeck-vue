<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const links = [
  { label: 'Account', icon: 'i-lucide-user', to: '/settings', exact: true },
  { label: 'Notifications', icon: 'i-lucide-bell', to: '/settings/notifications' },
] satisfies NavigationMenuItem[]
</script>

<template>
  <UDashboardToolbar>
    <!-- NOTE: The `-mx-1` class is used to align with the `DashboardSidebarCollapse` button here. -->
    <UNavigationMenu
      :items="links"
      highlight
      :ui="{ link: 'text-base', linkLeadingIcon: 'size-5' }"
      class="-mx-1 flex-1"
    />
  </UDashboardToolbar>
</template>
