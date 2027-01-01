import { supabase } from '../../lib/supabase'

async function call(action: string, payload: Record<string, unknown> = {}) {
  const token = (await supabase.auth.getSession()).data.session?.access_token
  if (!token) throw new Error('Session expirée, reconnectez-vous.')
  const response = await fetch('/api/ambassadors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, ...payload }),
  })
  const body = await response.json().catch(() => ({})) as { error?: string }
  if (!response.ok) throw new Error(body.error || 'Une erreur est survenue.')
  return body
}

export const ambassadorService = {
  getDashboard: () => call('dashboard'),
  apply: () => call('apply'),
  requestWithdrawal: (amount: number, mobileMoney: string) =>
    call('withdrawal_request', { amount, mobileMoney }),
  adminList: () => call('admin_list'),
  setAmbassadorStatus: (ambassadorId: string, status: 'active' | 'disabled' | 'rejected', reason?: string) =>
    call('admin_ambassador_status', { ambassadorId, status, reason }),
  processWithdrawal: (withdrawalId: string, status: 'approved' | 'rejected' | 'paid', adminNote?: string) =>
    call('admin_withdrawal_status', { withdrawalId, status, adminNote }),
  saveSettings: (commissionRateBps: number, activeLimit: number) =>
    call('admin_settings', { commissionRateBps, activeLimit }),
  refundCommission: (commissionId: string) =>
    call('admin_refund_commission', { commissionId }),
}
