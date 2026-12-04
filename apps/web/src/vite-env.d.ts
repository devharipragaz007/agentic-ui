/// <reference types="vite/client" />

interface ViteTypeOptions {
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly VITE_BRIDGE_URL?: string
  readonly VITE_DEFAULT_AGENT_URL?: string
}
