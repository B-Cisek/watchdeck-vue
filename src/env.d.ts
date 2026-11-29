/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  readonly VITE_APP_ENV: 'development' | 'production'
  /** The Mercure hub, on the app's own origin so its auth cookie is first-party. */
  readonly VITE_MERCURE_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
