const REFERRAL_KEY = 'folio_ambassador_referral'

export function captureReferral(code: string) {
  const normalized = code.trim().toUpperCase()
  if (/^FOLIO-[A-Z0-9-]+$/.test(normalized)) {
    localStorage.setItem(REFERRAL_KEY, normalized)
  }
}

export function getReferralCode() {
  return localStorage.getItem(REFERRAL_KEY) ?? undefined
}

export function clearReferral() {
  localStorage.removeItem(REFERRAL_KEY)
}
