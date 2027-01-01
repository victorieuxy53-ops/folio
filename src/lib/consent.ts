import { ref } from 'vue'

export type AdvertisingConsent = 'granted' | 'denied'

const CONSENT_KEY = 'folio_ad_consent'

function readConsent(): AdvertisingConsent | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(CONSENT_KEY)
    return value === 'granted' || value === 'denied' ? value : null
  } catch {
    return null
  }
}

export const advertisingConsent = ref<AdvertisingConsent | null>(readConsent())

export function getAdvertisingConsent(): AdvertisingConsent | null {
  return advertisingConsent.value
}

export function setAdvertisingConsent(value: AdvertisingConsent) {
  const adsScriptLoaded = !!document.querySelector('script[data-folio-adsense]')
  try {
    window.localStorage.setItem(CONSENT_KEY, value)
  } catch {
    // La préférence reste valable dans cette page si le stockage est bloqué.
  }
  advertisingConsent.value = value
  window.dispatchEvent(new CustomEvent('folio-ad-consent', { detail: value }))
  if (value === 'denied' && adsScriptLoaded) window.location.reload()
}

export function openCookiePreferences() {
  window.dispatchEvent(new Event('folio-manage-cookies'))
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === CONSENT_KEY) advertisingConsent.value = readConsent()
  })
}
