import type { AdvertisingConfig } from '../../shared/advertising'

export const advertisingConfig: AdvertisingConfig = {
  enabled: import.meta.env.VITE_ADSENSE_ENABLED === 'true',
  approved: import.meta.env.VITE_ADSENSE_APPROVED === 'true',
  consentReady: import.meta.env.VITE_ADSENSE_CONSENT_READY === 'true',
  manualOnly: import.meta.env.VITE_ADSENSE_MANUAL_ONLY === 'true',
  client: String(import.meta.env.VITE_ADSENSE_CLIENT ?? '').trim(),
  homeSlot: String(import.meta.env.VITE_ADSENSE_HOME_SLOT ?? '').trim(),
  portfolioSlot: String(import.meta.env.VITE_ADSENSE_PORTFOLIO_SLOT ?? '').trim(),
}