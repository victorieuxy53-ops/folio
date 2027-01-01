const REFERRAL_KEY = 'folio_ambassador_referral'
const REFERRAL_SESSION_KEY = 'folio_ambassador_session'

function referralSessionId() {
  let sessionId = localStorage.getItem(REFERRAL_SESSION_KEY)
  if (!sessionId) {
    sessionId = crypto.randomUUID()
    localStorage.setItem(REFERRAL_SESSION_KEY, sessionId)
  }
  return sessionId
}

export async function captureReferral(code: string) {
  const normalized = code.trim().toUpperCase()
  if (!/^FOLIO-[A-Z0-9-]+$/.test(normalized)) return
  const firstCode = getReferralCode() ?? normalized
  if (!getReferralCode()) localStorage.setItem(REFERRAL_KEY, firstCode)
  const response = await fetch('/api/ambassadors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'capture_click',
      code: firstCode,
      sessionId: referralSessionId(),
      source: 'direct',
    }),
  })
  if (!response.ok) throw new Error('Enregistrement du lien de parrainage impossible.')
}

export function getReferralCode() {
  return localStorage.getItem(REFERRAL_KEY) ?? undefined
}

export function getReferralSessionId() {
  if (!getReferralCode()) return undefined
  return localStorage.getItem(REFERRAL_SESSION_KEY) ?? undefined
}

export function clearReferral() {
  localStorage.removeItem(REFERRAL_KEY)
  localStorage.removeItem(REFERRAL_SESSION_KEY)
}
