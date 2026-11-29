import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import vueRouter from 'vue-router/vite'
import vueLayouts from 'vite-plugin-vue-layouts'
import ui from '@nuxt/ui/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // Must come before vue()
    vueRouter({
      dts: 'src/route-map.d.ts',
    }),
    vueLayouts(),
    vue(),
    vueDevTools(),
    ui({
      ui: {
        colors: {
          primary: 'green',
          neutral: 'zinc',
        },
      },
    }),
  ],
  server: {
    // Same origin for the app, the API and the Mercure hub, so cookies work without CORS.
    proxy: {
      '/api': 'http://localhost:8000',
      // The hub is the backend's compose service, published on port 3000 (compose.override.yaml).
      // It checks the token's audience against the Host it is reached at, which must stay this
      // origin: the shorthand form would rewrite it to localhost:3000.
      '/.well-known/mercure': { target: 'http://localhost:3000', changeOrigin: false },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
