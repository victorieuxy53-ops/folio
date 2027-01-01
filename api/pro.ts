import { type SupabaseClient } from '@supabase/supabase-js'
import { normalize } from '../shared/portfolio.js'
import { emptyProContent, fromStandardContent, normalizeProContent } from '../shared/proPortfolio.js'
import { isPrimaryAdmin } from '../lib/adminAuthorization.js'
import { createServerSupabaseClient } from '../lib/serverSupabase.js'

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`)
  return value
}

function proConfig() {
  const amount = Number(env('PRO_PRICE_XOF'))
  const currency = env('PRO_CURRENCY').trim().toUpperCase()
  if (!Number.isInteger(amount) || amount !== 5000) throw new Error('PRO_PRICE_XOF doit être exactement 5000.')
  if (currency !== 'XOF') throw new Error('PRO_CURRENCY doit être XOF.')
  return { amount, currency }
}

type SasSession = { status?: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED'; transaction_id?: string | null }
type SasPayment = { status?: string; net_amount?: string; amount?: string; currency?: string }

async function saspay<T>(path: string, body?: object): Promise<T | null> {
  const key = env('SASPAY_API_KEY')
  const base = key.startsWith('sk_test_')
    ? 'https://sandbox-api.saspay.me/api/v1'
    : 'https://api.saspay.me/api/v1'
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 404) return null
  const json = await response.json().catch(() => ({})) as { success?: boolean; data?: T; error?: { message?: string }; message?: string }
  if (response.status === 429) throw new Error('Le service de paiement est très sollicité.')
  if (!response.ok) {
    const message = json.error?.message ?? json.message ?? 'Erreur SasPay.'
    throw new Error(`SasPay ${response.status}: ${message}`)
  }
  return (json.success === true ? json.data : json) as T
}

async function checkout(db: SupabaseClient, userId: string, origin: string, customer: { email: string; name: string }) {
  const { amount, currency } = proConfig()
  const { data: profile } = await db.from('profiles').select('plan').eq('id', userId).maybeSingle()
  if (profile?.plan === 'pro') return { active: true }

  const { data: existing, error: existingError } = await db.from('pro_activation_requests').select('*').eq('user_id', userId).maybeSingle()
  if (existingError) throw new Error(`Demande PRO illisible : ${existingError.message}`)
  if (existing?.status === 'paid') {
    const { error } = await db.rpc('activate_profile_pro', {
      p_user_id: userId,
      p_checkout_id: existing.checkout_id,
      p_transaction_id: existing.transaction_id,
      p_amount: amount,
      p_currency: currency,
    })
    if (error) throw new Error(`Activation PRO impossible : ${error.message}`)
    return { active: true }
  }

  const reservationPrefix = 'folio-pro-creating:'
  const reservationTimestamp = existing?.checkout_id.startsWith(reservationPrefix)
    ? Number(existing.checkout_id.slice(reservationPrefix.length).split(':', 1)[0])
    : NaN
  if (Number.isFinite(reservationTimestamp) && Date.now() - reservationTimestamp < 5 * 60_000) {
    throw Object.assign(new Error('Un paiement est déjà en cours de préparation. Réessayez dans un instant.'), { status: 409 })
  }

  if (existing?.checkout_id && (existing.status === 'pending' || existing.status === 'failed' || existing.status === 'cancelled')) {
    const current = await saspay<SasSession>(`/checkout-sessions/${encodeURIComponent(existing.checkout_id)}/status/`)
    if (current?.status === 'PENDING') {
      return { active: false, checkoutId: existing.checkout_id, checkoutUrl: existing.checkout_url ?? undefined }
    }
    if (current?.status === 'PAID') {
      return { active: false, checkoutId: existing.checkout_id, checkoutUrl: existing.checkout_url ?? undefined }
    }
  }

  const reservationId = `${reservationPrefix}${Date.now()}:${crypto.randomUUID()}`
  let requestId = existing?.id
  if (existing?.id) {
    const { data: reserved, error } = await db.from('pro_activation_requests').update({
      checkout_id: reservationId,
      checkout_url: null,
      transaction_id: null,
      status: 'pending',
      amount,
      currency,
      paid_at: null,
    }).eq('id', existing.id).eq('checkout_id', existing.checkout_id).select('id').maybeSingle()
    if (error) throw new Error(`Demande PRO non réservée : ${error.message}`)
    if (!reserved) throw Object.assign(new Error('Une autre demande de paiement PRO est en cours. Réessayez.'), { status: 409 })
  } else {
    const { data: reserved, error } = await db.from('pro_activation_requests').insert({
      user_id: userId,
      checkout_id: reservationId,
      checkout_url: null,
      status: 'pending',
      amount,
      currency,
    }).select('id').maybeSingle()
    if (error?.code === '23505') {
      throw Object.assign(new Error('Une autre demande de paiement PRO est en cours. Réessayez.'), { status: 409 })
    }
    if (error || !reserved) throw new Error(`Demande PRO non enregistrée : ${error?.message ?? 'réponse vide'}`)
    requestId = reserved.id
  }

  try {
    const session = await saspay<{ id?: string; checkout_url?: string }>('/checkout-sessions/', {
      amount: amount.toFixed(2),
      currency,
      description: 'Activation unique FOLIO PRO',
      customer_email: customer.email,
      customer_name: customer.name,
      return_url: `${origin}/app/pro`,
      metadata: { user_id: userId, purpose: 'pro_activation' },
    })
    if (!session?.id || !session.checkout_url?.startsWith('https://')) {
      throw new Error('SasPay n’a pas créé de checkout valide.')
    }

    const { data: saved, error } = await db.from('pro_activation_requests').update({
      checkout_id: session.id,
      checkout_url: session.checkout_url,
    }).eq('id', requestId).eq('checkout_id', reservationId).select('id').maybeSingle()
    if (error || !saved) throw new Error(`Demande PRO non enregistrée : ${error?.message ?? 'réservation expirée'}`)
    return { active: false, checkoutId: session.id, checkoutUrl: session.checkout_url }
  } catch (error) {
    await db.from('pro_activation_requests').delete().eq('id', requestId).eq('checkout_id', reservationId)
    throw error
  }
}

async function status(db: SupabaseClient, userId: string, checkoutId: string) {
  const { data: request } = await db.from('pro_activation_requests')
    .select('*').eq('user_id', userId).eq('checkout_id', checkoutId).maybeSingle()
  if (!request) return { status: 'missing' as const }
  if (request.status === 'paid') return { status: 'paid' as const }

  const session = await saspay<SasSession>(`/checkout-sessions/${encodeURIComponent(checkoutId)}/status/`)
  if (session?.status === 'PAID' && session.transaction_id) {
    return { status: 'paid' as const, transactionId: session.transaction_id }
  }
  if (session?.status === 'CANCELLED' || session?.status === 'EXPIRED') {
    const { error: statusUpdateError } = await db.from('pro_activation_requests')
      .update({ status: session.status === 'CANCELLED' ? 'cancelled' : 'failed' })
      .eq('id', request.id)
    if (statusUpdateError) throw new Error(`État du paiement non enregistré : ${statusUpdateError.message}`)
  }
  return { status: session?.status?.toLowerCase() ?? 'pending' }
}

async function activate(db: SupabaseClient, userId: string, checkoutId: string) {
  const { amount, currency } = proConfig()
  const { data: request } = await db.from('pro_activation_requests')
    .select('*').eq('user_id', userId).eq('checkout_id', checkoutId).maybeSingle()
  if (!request) throw new Error('Demande PRO introuvable.')

  if (request.status === 'paid') {
    const { error } = await db.rpc('activate_profile_pro', {
      p_user_id: userId,
      p_checkout_id: checkoutId,
      p_transaction_id: request.transaction_id,
      p_amount: amount,
      p_currency: currency,
    })
    if (error) throw new Error(`Activation PRO impossible : ${error.message}`)
    return { active: true }
  }

  const session = await saspay<SasSession>(`/checkout-sessions/${encodeURIComponent(checkoutId)}/status/`)
  if (session?.status !== 'PAID' || !session.transaction_id) throw new Error('Le paiement n’est pas confirmé.')

  const payment = await saspay<SasPayment>(`/payments/${encodeURIComponent(session.transaction_id)}/verify/`)
  if (payment?.status !== 'SUCCESS') throw new Error('La transaction n’est pas confirmée comme payée.')

  const rawAmount = payment.net_amount ?? payment.amount
  const confirmedAmount = rawAmount ? Number(rawAmount) : NaN
  if (!Number.isInteger(confirmedAmount) || confirmedAmount !== amount) {
    throw new Error('Le montant confirmé ne correspond pas aux 5000 FCFA.')
  }
  if (!payment.currency || payment.currency.trim().toUpperCase() !== currency) {
    throw new Error('La devise confirmée ne correspond pas à XOF.')
  }

  const { error: paymentUpdateError } = await db.from('pro_activation_requests').update({
    status: 'paid',
    transaction_id: session.transaction_id,
    paid_at: new Date().toISOString(),
  }).eq('id', request.id).eq('status', 'pending')
  if (paymentUpdateError) throw new Error(`Paiement PRO non enregistré : ${paymentUpdateError.message}`)

  const { error: activationError } = await db.rpc('activate_profile_pro', {
    p_user_id: userId,
    p_checkout_id: checkoutId,
    p_transaction_id: session.transaction_id,
    p_amount: amount,
    p_currency: currency,
  })
  if (activationError) throw new Error(`Activation PRO impossible : ${activationError.message}`)
  return { active: true }
}

async function createPortfolio(
  db: SupabaseClient,
  targetUserId: string,
  body: { slug?: unknown; standardPortfolioId?: unknown },
) {
  const { data: target, error: targetError } = await db.from('profiles')
    .select('id').eq('id', targetUserId).maybeSingle()
  if (targetError) throw new Error(targetError.message)
  if (!target) throw Object.assign(new Error('Profil destinataire introuvable.'), { status: 404 })
  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 32) {
    throw Object.assign(new Error('Adresse invalide : 3 à 32 lettres, chiffres ou tirets.'), { status: 400 })
  }

  let content = emptyProContent()
  if (typeof body.standardPortfolioId === 'string' && body.standardPortfolioId) {
    const { data: source, error } = await db.from('portfolios').select('*')
      .eq('id', body.standardPortfolioId).eq('user_id', targetUserId).maybeSingle()
    if (error) throw new Error(error.message)
    if (!source) throw Object.assign(new Error('Portfolio STANDARD source introuvable.'), { status: 404 })
    content = normalizeProContent(fromStandardContent(normalize(source).content))
  }

  const { data: portfolio, error } = await db.from('pro_portfolios').insert({
    user_id: targetUserId,
    slug,
    content,
  }).select('*').single()
  if (error?.code === '23505') throw Object.assign(new Error('Cette adresse de portfolio PRO est déjà utilisée.'), { status: 409 })
  if (error || !portfolio) throw new Error(error?.message ?? 'Portfolio PRO non créé.')
  return { portfolio }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const db = createServerSupabaseClient()
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const user = token ? (await db.auth.getUser(token)).data.user : null
    if (!token || !user) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })

    const body = await request.json().catch(() => ({})) as {
      action?: unknown
      slug?: unknown
      standardPortfolioId?: unknown
      checkoutId?: unknown
      targetUserId?: unknown
    }
    const action = typeof body.action === 'string' ? body.action : 'create'
    const admin = await isPrimaryAdmin(db, token, user.id)

    if (action === 'checkout') {
      if (admin) return Response.json({ active: true, adminFree: true })
      const customerName = typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim()
        : ''
      return Response.json(await checkout(db, user.id, new URL(request.url).origin, {
        email: user.email ?? '',
        name: customerName || 'Client FOLIO',
      }))
    }

    if (action === 'status') {
      const checkoutId = typeof body.checkoutId === 'string' ? body.checkoutId : ''
      if (!checkoutId) return Response.json({ error: 'Identifiant de paiement manquant.' }, { status: 400 })
      return Response.json(await status(db, user.id, checkoutId))
    }

    if (action === 'activate') {
      const checkoutId = typeof body.checkoutId === 'string' ? body.checkoutId : ''
      if (!checkoutId) return Response.json({ error: 'Identifiant de paiement manquant.' }, { status: 400 })
      return Response.json(await activate(db, user.id, checkoutId))
    }

    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : user.id
    if (!admin && targetUserId !== user.id) {
      return Response.json({ error: 'Vous ne pouvez créer une vitrine que pour votre propre compte.' }, { status: 403 })
    }
    return Response.json(await createPortfolio(db, targetUserId, body))
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: number }).status)
      : 500
    console.error(error)
    const message = error instanceof Error ? error.message : ''
    const userMessage = message.includes('SasPay 400')
      ? 'Le service de paiement a refusé la demande. Veuillez réessayer dans un instant.'
      : message.includes('SasPay 401') || message.includes('SasPay 403')
        ? 'Le paiement est temporairement indisponible. Merci de réessayer plus tard.'
        : message.includes('service de paiement')
          ? 'Le service de paiement est momentanément indisponible.'
          : message || 'Impossible de traiter la demande PRO.'
    return Response.json(
      { error: userMessage },
      { status: status >= 400 && status < 600 ? status : 500 },
    )
  }
}