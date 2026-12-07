const PENDING_APPLICATION_KEY = 'folio_pending_ambassador_application'

export function markAmbassadorApplicationPending() {
  localStorage.setItem(PENDING_APPLICATION_KEY, '1')
}

export function consumePendingAmbassadorApplication() {
  if (localStorage.getItem(PENDING_APPLICATION_KEY) !== '1') return false
  localStorage.removeItem(PENDING_APPLICATION_KEY)
  return true
}

export function clearPendingAmbassadorApplication() {
  localStorage.removeItem(PENDING_APPLICATION_KEY)
}
