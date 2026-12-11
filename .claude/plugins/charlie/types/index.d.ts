export type Original = string | null

declare module 'claude-code' {
  interface PluginState {
    charlie: { isBusy: boolean; original: Original }
  }
}
