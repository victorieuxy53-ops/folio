export interface AdvertisingConfig {
  enabled: boolean
  approved: boolean
  consentReady: boolean
  manualOnly: boolean
  client: string
  homeSlot: string
  portfolioSlot: string
}

export type AdPlacement = 'home' | 'portfolio'

export function getConfiguredAdSlot(config: AdvertisingConfig, placement: AdPlacement): string | null {
  const slot = placement === 'home' ? config.homeSlot : config.portfolioSlot
  if (!config.enabled || !config.approved || !config.consentReady || !config.manualOnly) return null
  if (!/^ca-pub-\d{16}$/.test(config.client) || !/^\d{5,}$/.test(slot)) return null
  return slot
}