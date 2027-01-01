import { type SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { createServerSupabaseClient } from '../lib/serverSupabase.js'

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
    const db = createServerSupabaseClient()
    const body = await request.json().catch(() => ({})) as Record<string, unknown>
    const action = typeof body.action === 'string' ? body.action : ''

    if (action === 'capture_click') return await captureClick(db, request, body)

    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) throw new HttpError(401, 'Session expirée, reconnectez-vous.')
    const { data: userData, error: userError } = await db.auth.getUser(token)
    const user = userData.user
    if (userError || !user) throw new HttpError(401, 'Session expirée, reconnectez-vous.')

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
  const { data: existing, error: existingError } = await db.from('ambassadors').select('*').eq('user_id', userId).maybeSingle()
  if (existingError) throw new HttpError(500, 'Impossible de lire votre candidature.')
  if (existing) {
    if (existing.status === 'disabled') return Response.json({ ambassador: existing })
    if (existing.status !== 'rejected') return Response.json({ ambassador: existing })

    const { data, error } = await db.from('ambassadors').update({
      status: 'pending',
      updated_at: new Date().toISOString(),
    }).eq('id', existing.id).eq('status', 'rejected').select('*').maybeSingle()
    if (error) throw new HttpError(409, 'Impossible de soumettre une nouvelle candidature.')
    return Response.json({ ambassador: data ?? existing })
  }

  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
  const code = `FOLIO-${random}`
  const { data, error } = await db.from('ambassadors').insert({
    user_id: userId,
    code,
    status: 'pending',
  }).select('*').single()
  if (error) throw new HttpError(409, 'Impossible d’envoyer votre candidature.')

  await db.from('ambassador_notifications').insert({
    user_id: userId,
    ambassador_id: data.id,
    type: 'application_received',
    title: 'Candidature reçue',
    message: 'Votre candidature ambassadeur est en attente de validation.',
  })

  return Response.json({ ambassador: data })
}

async function captureClick(db: SupabaseClient, request: Request, body: Record<string, unknown>) {
  const code = String(body.code ?? '').trim().toUpperCase()
  const sessionId = String(body.sessionId ?? '').trim()
  if (!/^FOLIO-[A-Z0-9-]{6,30}$/.test(code) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(sessionId)) {
    return Response.json({ ok: true })
  }

  const forwardedFor = request.headers.get('x-forwarded-for')
  const clientAddress = forwardedFor?.split(',').map((address) => address.trim()).filter(Boolean).at(-1)
    ?? request.headers.get('x-real-ip')
  if (clientAddress) {
    const rateKey = createHmac('sha256', env('SUPABASE_SERVICE_ROLE_KEY')).update(clientAddress).digest('hex')
    const { data: allowed, error } = await db.rpc('consume_ambassador_click_rate_limit', {
      p_key: rateKey,
      p_limit: 120,
      p_window_seconds: 600,
    })
    if (error) throw new HttpError(503, 'La mesure des visites est temporairement indisponible.')
    if (allowed !== true) throw new HttpError(429, 'Trop de visites depuis cette connexion. Réessayez plus tard.')
  }

  const { data: ambassador, error: ambassadorError } = await db.from('ambassadors')
    .select('id').eq('code', code).eq('status', 'active').maybeSingle()
  if (ambassadorError) throw new HttpError(500, 'Enregistrement du parrainage impossible.')
  if (!ambassador) return Response.json({ ok: true })

  const source = typeof body.source === 'string' ? body.source.slice(0, 80) : 'direct'
  const { error: attributionError } = await db.from('ambassador_click_attributions').upsert({
    session_id: sessionId,
    ambassador_id: ambassador.id,
    source,
  }, { onConflict: 'session_id', ignoreDuplicates: true })
  if (attributionError) throw new HttpError(500, 'Enregistrement du parrainage impossible.')

  const { error: clickError } = await db.from('ambassador_clicks').upsert({
    ambassador_id: ambassador.id,
    session_id: sessionId,
    source,
  }, { onConflict: 'ambassador_id,session_id', ignoreDuplicates: true })
  if (clickError) throw new HttpError(500, 'Enregistrement de la visite impossible.')
  return Response.json({ ok: true })
}

async function dashboard(db: SupabaseClient, userId: string) {
  const { data: ambassador, error } = await db.from('ambassadors').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!ambassador) {
    return Response.json({ ambassador: null, stats: null, commissions: [], withdrawals: [], notifications: [] })
  }

  const [referrals, commissions, withdrawals, clicks, notifications] = await Promise.all([
    db.from('ambassador_referrals').select('*').eq('ambassador_id', ambassador.id).order('created_at', { ascending: false }),
    db.from('ambassador_commissions').select('*').eq('ambassador_id', ambassador.id).order('created_at', { ascending: false }),
    db.from('ambassador_withdrawals').select('*').eq('ambassador_id', ambassador.id).order('requested_at', { ascending: false }),
    db.from('ambassador_clicks').select('id', { count: 'exact', head: true }).eq('ambassador_id', ambassador.id),
    db.from('ambassador_notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
  ])

  const commissionRows = commissions.data ?? []
  const available = commissionRows
    .filter((row) => row.status === 'available')
    .reduce((sum, row) => sum + Math.max(0, row.commission_amount - Number(row.paid_amount ?? 0)), 0)
  const pendingAmount = commissionRows.filter((row) => row.status === 'pending').reduce((sum, row) => sum + row.commission_amount, 0)
  const confirmed = commissionRows.filter((row) => row.status === 'available' || row.status === 'paid').reduce((sum, row) => sum + row.commission_amount, 0)
  const refunded = commissionRows.filter((row) => row.status === 'refunded').reduce((sum, row) => sum + row.commission_amount, 0)
  const paid = commissionRows.reduce((sum, row) => {
    if (row.status === 'paid') return sum + row.commission_amount
    if (row.status === 'available') return sum + Number(row.paid_amount ?? 0)
    return sum
  }, 0)
  const withdrawn = (withdrawals.data ?? []).filter((row) => row.status === 'paid').reduce((sum, row) => sum + row.amount, 0)
  const total = commissionRows.filter((row) => row.status !== 'refunded').reduce((sum, row) => sum + row.commission_amount, 0)
  const sales = commissionRows.filter((row) => row.status !== 'refunded')
  const referralRows = referrals.data ?? []
  const visitorCount = clicks.count ?? 0
  const signupCount = referralRows.filter((row) => row.signup_at || row.created_at).length
  const paidCount = commissionRows.filter((row) => row.status !== 'refunded').length

  return Response.json({
    ambassador,
    stats: {
      visitors: visitorCount,
      signups: signupCount,
      paidCustomers: paidCount,
      conversionRate: visitorCount > 0 ? Math.round((paidCount / visitorCount) * 1000) / 10 : 0,
      referrals: referralRows.length,
      sales: sales.length,
      pending: sales.filter((row) => row.status === 'pending').length,
      pendingAmount,
      confirmed,
      refunded,
      commissions: total,
      available,
      paid,
      withdrawn,
    },
    commissions: commissionRows,
    withdrawals: withdrawals.data ?? [],
    notifications: notifications.data ?? [],
  })
}

async function requestWithdrawal(db: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const amount = Number(body.amount)
  const mobileMoney = typeof body.mobileMoney === 'string' ? body.mobileMoney.trim() : ''
  if (!Number.isInteger(amount) || amount < 100) throw new HttpError(400, 'Montant de retrait invalide.')
  if (!/^[0-9 +()-]{8,20}$/.test(mobileMoney)) throw new HttpError(400, 'Numéro Mobile Money invalide.')

  const { data: withdrawalId, error } = await db.rpc('request_ambassador_withdrawal', {
    p_user_id: userId,
    p_amount: amount,
    p_mobile_money: mobileMoney,
  })
  if (error || typeof withdrawalId !== 'string') throw new HttpError(409, 'Solde insuffisant ou demande de retrait impossible.')
  const { data, error: lookupError } = await db.from('ambassador_withdrawals').select('*').eq('id', withdrawalId).single()
  if (lookupError || !data) throw new HttpError(500, 'Demande enregistrée, mais impossible de la relire.')
  return Response.json({ withdrawal: data })
}

async function adminList(db: SupabaseClient) {
  const [ambassadors, withdrawals, settings, referrals, commissions, clicks] = await Promise.all([
    db.from('ambassadors').select('*, profiles(email, full_name)').order('created_at', { ascending: false }),
    db.from('ambassador_withdrawals').select('*, ambassadors(code, profiles(email, full_name))').order('requested_at', { ascending: false }),
    db.from('ambassador_settings').select('*'),
    db.from('ambassador_referrals').select('ambassador_id, referred_user_id, signup_at, converted_at'),
    db.from('ambassador_commissions').select('ambassador_id, sale_amount, commission_amount, paid_amount, status'),
    db.from('ambassador_clicks').select('ambassador_id'),
  ])

  const referralRows = referrals.data ?? []
  const commissionRows = commissions.data ?? []
  const clickRows = clicks.data ?? []
  const ambassadorRows = (ambassadors.data ?? []).map((ambassador) => {
    const ambassadorReferrals = referralRows.filter((row) => row.ambassador_id === ambassador.id)
    const ambassadorCommissions = commissionRows.filter((row) => row.ambassador_id === ambassador.id)
    const paidCommissions = ambassadorCommissions.filter((row) => row.status !== 'refunded')
    const available = ambassadorCommissions
    .filter((row) => row.status === 'available')
    .reduce((sum, row) => sum + Math.max(0, row.commission_amount - Number(row.paid_amount ?? 0)), 0)
    const confirmed = paidCommissions.reduce((sum, row) => sum + row.commission_amount, 0)
    const refunded = ambassadorCommissions.filter((row) => row.status === 'refunded').reduce((sum, row) => sum + row.commission_amount, 0)
    const visitors = clickRows.filter((row) => row.ambassador_id === ambassador.id).length
    const signups = ambassadorReferrals.filter((row) => row.signup_at).length
    return {
      ...ambassador,
      stats: {
        visitors,
        signups,
        paidCustomers: paidCommissions.length,
        sales: paidCommissions.length,
        available,
        confirmed,
        refunded,
        conversionRate: visitors > 0 ? Math.round((paidCommissions.length / visitors) * 1000) / 10 : 0,
      },
    }
  })

  return Response.json({
    ambassadors: ambassadorRows,
    withdrawals: withdrawals.data ?? [],
    settings: Object.fromEntries((settings.data ?? []).map((row) => [row.key, row.value])),
  })
}

async function setAmbassadorStatus(db: SupabaseClient, body: Record<string, unknown>) {
  const ambassadorId = String(body.ambassadorId ?? '')
  const status = body.status
  if (!ambassadorId || !['active', 'disabled', 'rejected'].includes(String(status))) throw new HttpError(400, 'Demande invalide.')

  const { data: current } = await db.from('ambassadors').select('*, profiles(email, full_name)').eq('id', ambassadorId).maybeSingle()
  if (!current) throw new HttpError(404, 'Ambassadeur introuvable.')

  if (status === 'active') {
    const { count } = await db.from('ambassadors').select('id', { count: 'exact', head: true }).eq('status', 'active').neq('id', ambassadorId)
    const { data: limitRow } = await db.from('ambassador_settings').select('value').eq('key', 'active_ambassadors_limit').maybeSingle()
    const limitValue = typeof limitRow?.value === 'number' ? limitRow.value : Number(limitRow?.value ?? 10)
    const limit = Math.max(1, limitValue)
    if ((count ?? 0) >= limit && current.status !== 'active') throw new HttpError(409, `La limite de ${limit} ambassadeurs actifs est atteinte.`)
  }

  const now = new Date().toISOString()
  let code = typeof current.code === 'string' ? current.code.trim().toUpperCase() : ''
  if (!code) code = `FOLIO-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`

  const update: Record<string, unknown> = { status, code, updated_at: now }
  if (status === 'active') {
    update.affiliate_link = `/r/${code}`
    update.activated_at = current.activated_at ?? now
    update.suspended_at = null
  } else if (status === 'disabled') {
    update.suspended_at = now
  } else if (status === 'rejected') {
    update.rejection_reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : null
  }

  const { data, error } = await db.from('ambassadors').update(update).eq('id', ambassadorId).select('*').single()
  if (error) throw new HttpError(400, 'Modification impossible.')

  const notification = status === 'active'
    ? { type: 'approved', title: 'Candidature acceptée', message: 'Votre lien ambassadeur est maintenant actif. Retrouvez-le dans votre espace Folio Ambassadeurs.' }
    : status === 'rejected'
      ? { type: 'rejected', title: 'Candidature refusée', message: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Votre candidature n’a pas été retenue.' }
      : { type: 'disabled', title: 'Compte ambassadeur suspendu', message: 'Votre compte ambassadeur est actuellement suspendu.' }

  await db.from('ambassador_notifications').insert({
    user_id: current.user_id,
    ambassador_id: ambassadorId,
    ...notification,
  })

  return Response.json({ ambassador: data })
}

async function processWithdrawal(db: SupabaseClient, body: Record<string, unknown>) {
  const withdrawalId = String(body.withdrawalId ?? '')
  const status = body.status
  if (!withdrawalId || !['approved', 'rejected', 'paid'].includes(String(status))) throw new HttpError(400, 'Demande invalide.')
  const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 500) : null
  const { data: processedId, error } = await db.rpc('process_ambassador_withdrawal', {
    p_withdrawal_id: withdrawalId,
    p_status: status,
    p_admin_note: adminNote,
  })
  if (error || typeof processedId !== 'string') throw new HttpError(409, 'Transition impossible : vérifiez le statut et le solde du retrait.')
  const { data, error: lookupError } = await db.from('ambassador_withdrawals').select('*').eq('id', processedId).single()
  if (lookupError || !data) throw new HttpError(500, 'Retrait traité, mais impossible de le relire.')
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

  const { data: commission } = await db.from('ambassador_commissions').select('ambassador_id,commission_amount').eq('id', commissionId).maybeSingle()
  if (commission) {
    const userId = (await db.from('ambassadors').select('user_id').eq('id', commission.ambassador_id).maybeSingle()).data?.user_id
    await db.from('ambassador_notifications').insert({
      user_id: userId,
      ambassador_id: commission.ambassador_id,
      type: 'commission_refunded',
      title: 'Commission annulée',
      message: `Une commission de ${commission.commission_amount} FCFA a été annulée suite à un remboursement.`,
    })
  }
  return Response.json({ commission: data })
}
