import { createClient, type SupabaseClient } from '@supabase/supabase-js'

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`)
  return value
}

async function adminAuthorized(db: SupabaseClient, token: string) {
  const { data: claimsData, error: claimsError } = await db.auth.getClaims(token)
  if (claimsError || claimsData?.claims?.aal !== 'aal2') return false
  const userId = typeof claimsData?.claims?.sub === 'string' ? claimsData.claims.sub : ''
  if (!userId) return false
  const { data } = await db.from('profiles').select('role').eq('id', userId).maybeSingle()
  return data?.role === 'admin'
}

export async function POST(request: Request): Promise<Response> {
  try {
    const db = createClient(env('VITE_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) throw new HttpError(401, 'Session expirée, reconnectez-vous.')
    const { data: userData, error: userError } = await db.auth.getUser(token)
    const user = userData.user
    if (userError || !user) throw new HttpError(401, 'Session expirée, reconnectez-vous.')

    const body = await request.json().catch(() => ({})) as Record<string, unknown>
    const action = typeof body.action === 'string' ? body.action : ''

    if (action === 'apply') return await apply(db, user.id)
    if (action === 'dashboard') return await dashboard(db, user.id)
    if (action === 'withdrawal_request') return await requestWithdrawal(db, user.id, body)

    const admin = await adminAuthorized(db, token)
    if (!admin) throw new HttpError(403, 'Accès administrateur MFA requis.')

    if (action === 'admin_list') return await adminList(db)
    if (action === 'admin_ambassador_status') return await setAmbassadorStatus(db, body)
    if (action === 'admin_withdrawal_status') return await processWithdrawal(db, body)
    if (action === 'admin_settings') return await saveSettings(db, body)
    if (action === 'admin_refund_commission') return await refundCommission(db, body)

    throw new HttpError(404, 'Action inconnue.')
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status })
    console.error(error)
    return Response.json({ error: 'Une erreur est survenue.' }, { status: 500 })
  }
}

async function apply(db: SupabaseClient, userId: string) {
  const { data: existing } = await db.from('ambassadors').select('*').eq('user_id', userId).maybeSingle()
  if (existing) return Response.json({ ambassador: existing })

  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
  const code = `FOLIO-${random}`
  const { data, error } = await db.from('ambassadors').insert({ user_id: userId, code, status: 'pending' }).select('*').single()
  if (error) throw new HttpError(409, 'Impossible de créer la candidature ambassadeur.')
  return Response.json({ ambassador: data })
}

async function dashboard(db: SupabaseClient, userId: string) {
  const { data: ambassador, error } = await db.from('ambassadors').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!ambassador) return Response.json({ ambassador: null, stats: null, commissions: [], withdrawals: [] })

  const [referrals, commissions, withdrawals] = await Promise.all([
    db.from('ambassador_referrals').select('*').eq('ambassador_id', ambassador.id).order('created_at', { ascending: false }),
    db.from('ambassador_commissions').select('*').eq('ambassador_id', ambassador.id).order('created_at', { ascending: false }),
    db.from('ambassador_withdrawals').select('*').eq('ambassador_id', ambassador.id).order('requested_at', { ascending: false }),
  ])

  const commissionRows = commissions.data ?? []
  const available = commissionRows.filter((row) => row.status === 'available').reduce((sum, row) => sum + row.commission_amount, 0)
  const paid = commissionRows.filter((row) => row.status === 'paid').reduce((sum, row) => sum + row.commission_amount, 0)
  const total = commissionRows.filter((row) => row.status !== 'refunded').reduce((sum, row) => sum + row.commission_amount, 0)
  const sales = commissionRows.filter((row) => row.status !== 'refunded')

  return Response.json({
    ambassador,
    stats: {
      referrals: (referrals.data ?? []).length,
      sales: sales.length,
      pending: sales.filter((row) => row.status === 'pending').length,
      commissions: total,
      available,
      paid,
    },
    commissions: commissionRows,
    withdrawals: withdrawals.data ?? [],
  })
}

async function requestWithdrawal(db: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const { data: ambassador } = await db.from('ambassadors').select('*').eq('user_id', userId).maybeSingle()
  if (!ambassador || ambassador.status !== 'active') throw new HttpError(403, 'Votre compte ambassadeur doit être actif.')

  const amount = Number(body.amount)
  const mobileMoney = typeof body.mobileMoney === 'string' ? body.mobileMoney.trim() : ''
  if (!Number.isInteger(amount) || amount < 100) throw new HttpError(400, 'Montant de retrait invalide.')
  if (!/^[0-9 +()-]{8,20}$/.test(mobileMoney)) throw new HttpError(400, 'Numéro Mobile Money invalide.')

  const { data: commissions } = await db.from('ambassador_commissions').select('commission_amount,status').eq('ambassador_id', ambassador.id)
  const rows = commissions ?? []
  const available = rows.filter((row) => row.status === 'available').reduce((sum, row) => sum + row.commission_amount, 0)
  const { data: withdrawals } = await db.from('ambassador_withdrawals').select('amount,status').eq('ambassador_id', ambassador.id)
  const reserved = (withdrawals ?? []).filter((row) => row.status === 'pending' || row.status === 'approved').reduce((sum, row) => sum + row.amount, 0)
  if (amount > available - reserved) throw new HttpError(409, 'Solde disponible insuffisant.')

  const { data, error } = await db.from('ambassador_withdrawals').insert({
    ambassador_id: ambassador.id,
    amount,
    mobile_money: mobileMoney,
  }).select('*').single()
  if (error) throw new HttpError(400, 'Demande de retrait impossible.')
  await db.from('ambassadors').update({ mobile_money: mobileMoney }).eq('id', ambassador.id)
  return Response.json({ withdrawal: data })
}

async function adminList(db: SupabaseClient) {
  const [ambassadors, withdrawals, settings] = await Promise.all([
    db.from('ambassadors').select('*, profiles(email, full_name)').order('created_at', { ascending: false }),
    db.from('ambassador_withdrawals').select('*, ambassadors(code, profiles(email, full_name))').order('requested_at', { ascending: false }),
    db.from('ambassador_settings').select('*'),
  ])
  return Response.json({
    ambassadors: ambassadors.data ?? [],
    withdrawals: withdrawals.data ?? [],
    settings: Object.fromEntries((settings.data ?? []).map((row) => [row.key, row.value])),
  })
}

async function setAmbassadorStatus(db: SupabaseClient, body: Record<string, unknown>) {
  const ambassadorId = String(body.ambassadorId ?? '')
  const status = body.status
  if (!ambassadorId || !['active', 'disabled'].includes(String(status))) throw new HttpError(400, 'Demande invalide.')

  if (status === 'active') {
    const { count } = await db.from('ambassadors').select('id', { count: 'exact', head: true }).eq('status', 'active')
    const { data: limitRow } = await db.from('ambassador_settings').select('value').eq('key', 'active_ambassadors_limit').maybeSingle()
    const limit = Math.max(1, Number((limitRow?.value as number | undefined) ?? 10))
    if ((count ?? 0) >= limit) throw new HttpError(409, `La limite de ${limit} ambassadeurs actifs est atteinte.`)
  }

  const { data, error } = await db.from('ambassadors').update({ status, updated_at: new Date().toISOString() }).eq('id', ambassadorId).select('*').single()
  if (error) throw new HttpError(400, 'Modification impossible.')
  return Response.json({ ambassador: data })
}

async function processWithdrawal(db: SupabaseClient, body: Record<string, unknown>) {
  const withdrawalId = String(body.withdrawalId ?? '')
  const status = body.status
  if (!withdrawalId || !['approved', 'rejected', 'paid'].includes(String(status))) throw new HttpError(400, 'Demande invalide.')
  const update: Record<string, unknown> = {
    status,
    processed_at: new Date().toISOString(),
  }
  if (typeof body.adminNote === 'string') update.admin_note = body.adminNote.trim()
  const { data, error } = await db.from('ambassador_withdrawals').update(update).eq('id', withdrawalId).select('*').single()
  if (error) throw new HttpError(400, 'Traitement du retrait impossible.')

  if (status === 'paid') {
    const { data: withdrawal } = await db.from('ambassador_withdrawals').select('amount,ambassador_id').eq('id', withdrawalId).maybeSingle()
    if (withdrawal) {
      await db.rpc('consume_ambassador_commissions', { p_ambassador_id: withdrawal.ambassador_id, p_amount: withdrawal.amount })
    }
  }
  return Response.json({ withdrawal: data })
}

async function saveSettings(db: SupabaseClient, body: Record<string, unknown>) {
  const commissionRateBps = Number(body.commissionRateBps)
  const activeLimit = Number(body.activeLimit)
  if (!Number.isInteger(commissionRateBps) || commissionRateBps < 0 || commissionRateBps > 10000 ||
      !Number.isInteger(activeLimit) || activeLimit < 1 || activeLimit > 100) {
    throw new HttpError(400, 'Paramètres invalides.')
  }
  await db.from('ambassador_settings').upsert([
    { key: 'commission_rate_bps', value: commissionRateBps },
    { key: 'active_ambassadors_limit', value: activeLimit },
  ])
  return Response.json({ ok: true })
}

async function refundCommission(db: SupabaseClient, body: Record<string, unknown>) {
  const commissionId = String(body.commissionId ?? '')
  if (!commissionId) throw new HttpError(400, 'Commission invalide.')
  const { data, error } = await db.from('ambassador_commissions').update({
    status: 'refunded',
    updated_at: new Date().toISOString(),
  }).eq('id', commissionId).select('*').single()
  if (error) throw new HttpError(400, 'Remboursement impossible.')
  return Response.json({ commission: data })
}
