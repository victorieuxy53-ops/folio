// POST /api/publish { portfolioId, unpublish? }
// Vérifie la propriété du portfolio, puis publie ou dépublie son site.
import { type SupabaseClient } from '@supabase/supabase-js'
import { normalize, PRICE, PROJECT_PREFIX, type PortfolioRow } from '../shared/portfolio.js'
import { renderPortfolio } from '../shared/render.js'
import type { AdvertisingConfig } from '../shared/advertising.js'
import { isPrimaryAdmin } from '../lib/adminAuthorization.js'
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

export async function POST(request: Request): Promise<Response> {
  // Défini une fois le portfolio trouvé : tout échec est alors inscrit dans le journal de l'administration.
  let logFailure: ((error: string) => PromiseLike<unknown>) | undefined
  try {
    const db = createServerSupabaseClient()

    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const user = token ? (await db.auth.getUser(token)).data.user : null
    if (!token || !user) throw new HttpError(401, 'Session expirée, reconnectez-vous.')
    const userId = user.id
    const admin = await isPrimaryAdmin(db, token, userId)

    const body = (await request.json().catch(() => ({}))) as {
      portfolioId?: unknown
      unpublish?: unknown
      resumeCheckout?: unknown
    }
    let portfolioQuery = db.from('portfolios').select('*').eq('id', String(body.portfolioId))
    if (!admin) portfolioQuery = portfolioQuery.eq('user_id', userId)
    const { data } = await portfolioQuery.maybeSingle()
    const portfolio = data as PortfolioRow | null
    if (!portfolio) throw new HttpError(404, 'Portfolio introuvable.')
    const ownerId = portfolio.user_id
    logFailure = (error) =>
      db.from('events').insert({ user_id: ownerId, type: 'failed', meta: { slug: portfolio.slug, error: error.slice(0, 300) } })

    if (body.unpublish === true) {
      if (!portfolio.url && !portfolio.published_at) throw new HttpError(400, 'Ce portfolio n’est pas publié.')
      const publicPath = `published/${portfolio.id}.pdf`
      await db.storage.from('resume-public').remove([publicPath])
      const data = normalize(portfolio).content
      data.resume.publicPdfUrl = ''
      const unavailable = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Portfolio indisponible</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;font-family:system-ui,sans-serif;color:#18181b;background:#fafafa}main{text-align:center;padding:2rem}h1{font-size:1.5rem}p{color:#71717a}</style></head><body><main><h1>Portfolio indisponible</h1><p>Cette page a été dépubliée par son propriétaire.</p></main></body></html>`
      await deploy(`${PROJECT_PREFIX}-${portfolio.slug}`, unavailable)
      await db.from('portfolios').update({ content: data, url: null, published_at: null }).eq('id', portfolio.id).eq('user_id', ownerId)
      await db.from('events').insert({ user_id: ownerId, type: admin ? 'admin_unpublished' : 'unpublished', meta: { slug: portfolio.slug } })
      return Response.json({ unpublished: true })
    }

    const origin = new URL(request.url).origin
    if (!portfolio.paid && !admin) {
      const checkout = await checkoutState(db, portfolio.id)
      if (!checkout.paid) {
        if (checkout.pending) {
          if (body.resumeCheckout === true) {
            throw new HttpError(402, 'Le paiement est encore en attente de confirmation. Validez-le puis réessayez.')
          }
          return Response.json({ checkoutUrl: checkout.pending })
        }
        if (body.resumeCheckout === true) {
          throw new HttpError(402, 'Paiement non confirmé. Relancez la publication pour réessayer.')
        }
        const checkoutUrl = await openCheckout(
          db,
          ownerId,
          portfolio,
          {
            email: user.email ?? '',
            name: typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
          },
          `${origin}/app/${portfolio.id}?payment=return`,
        )
        return Response.json({ checkoutUrl })
      }
      if (checkout.paid) {
        const payment = await verifyPayment(checkout.paid)
        const { data: existingPayment, error: lookupError } = await db.from('payments')
          .select('id,portfolio_id').eq('transaction_id', payment.transactionId).maybeSingle()
        if (lookupError) throw new Error(`Paiement précédent illisible : ${lookupError.message}`)
        let paymentId = existingPayment?.id
        let inserted = false
        if (existingPayment && existingPayment.portfolio_id !== portfolio.id) {
          throw new HttpError(409, 'Cette transaction est déjà associée à un autre portfolio.')
        }
        if (!existingPayment) {
          const { data: created, error } = await db.from('payments')
            .insert({
              user_id: ownerId,
              portfolio_id: portfolio.id,
              transaction_id: payment.transactionId,
              amount: payment.amount,
            }).select('id').single()
          if (error) throw new Error(`Paiement précédent non enregistré : ${error.message}`)
          paymentId = created.id
          inserted = true
        }
        if (paymentId) {
          const { error } = await db.rpc('record_ambassador_sale', {
            p_payment_id: paymentId,
            p_portfolio_id: portfolio.id,
            p_user_id: ownerId,
            p_referral_code: null,
          })
          if (error) throw new Error(`Commission ambassadeur non enregistrée : ${error.message}`)
        }
        if (inserted) {
          const { error } = await db.from('events').insert({
            user_id: ownerId,
            type: 'payment',
            meta: { slug: portfolio.slug, amount: payment.amount, transaction_id: payment.transactionId },
          })
          if (error) throw new Error(`Événement de paiement non enregistré : ${error.message}`)
        }
        const { error } = await db.from('portfolios').update({ paid: true })
          .eq('id', portfolio.id).eq('user_id', ownerId)
        if (error) throw new Error(`Paiement confirmé non enregistré : ${error.message}`)
      }
    }
    if (portfolio.published_at && Date.now() - Date.parse(portfolio.published_at) < 30_000) {
      // Chaque publication consomme un déploiement Vercel (quota quotidien partagé par tous les clients).
      throw new HttpError(429, 'Votre site vient d’être mis à jour. Patientez quelques secondes avant de republier.')
    }

    await syncPublishedResume(db, ownerId, portfolio)

    const advertising: AdvertisingConfig = {
      enabled: process.env.VITE_ADSENSE_ENABLED === 'true',
      approved: process.env.VITE_ADSENSE_APPROVED === 'true',
      consentReady: process.env.VITE_ADSENSE_CONSENT_READY === 'true',
      manualOnly: process.env.VITE_ADSENSE_MANUAL_ONLY === 'true',
      client: process.env.VITE_ADSENSE_CLIENT ?? '',
      homeSlot: process.env.VITE_ADSENSE_HOME_SLOT ?? '',
      portfolioSlot: process.env.VITE_ADSENSE_PORTFOLIO_SLOT ?? '',
    }
    const html = renderPortfolio(normalize(portfolio), {
      appUrl: origin,
      consent: true,
      advertising,
      track: { url: env('VITE_SUPABASE_URL'), key: env('VITE_SUPABASE_ANON_KEY') },
    })
    const url = await deploy(`${PROJECT_PREFIX}-${portfolio.slug}`, html)
    await db.from('portfolios').update({ url, published_at: new Date().toISOString() }).eq('id', portfolio.id).eq('user_id', ownerId)
    await db.from('events').insert({
      user_id: ownerId,
      type: admin ? 'admin_published' : portfolio.url ? 'updated' : 'published',
      meta: { slug: portfolio.slug, url },
    })

    return Response.json({ url })
  } catch (e) {
    await logFailure?.(e instanceof Error ? e.message : String(e))
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status })
    console.error(e)
    return Response.json({ error: 'La mise en ligne a échoué. Réessayez dans un instant.' }, { status: 500 })
  }
}

/** Maintains the public CV copy for a portfolio when it is published or unpublished. */
async function syncPublishedResume(db: SupabaseClient, userId: string, portfolio: PortfolioRow) {
  const data = normalize(portfolio).content
  const resume = data.resume
  const publicPath = `published/${portfolio.id}.pdf`

  if (!resume.public || !resume.draftPdfPath) {
    resume.publicPdfUrl = ''
    await db.storage.from('resume-public').remove([publicPath])
  } else {
    if (!resume.draftPdfPath.startsWith(`${userId}/`)) throw new HttpError(403, 'Le CV privé n’appartient pas à ce compte.')
    const downloaded = await db.storage.from('resume-private').download(resume.draftPdfPath)
    if (downloaded.error || !downloaded.data) throw new Error(`CV privé illisible : ${downloaded.error?.message ?? 'fichier absent'}`)
    const uploaded = await db.storage.from('resume-public').upload(publicPath, downloaded.data, {
      contentType: 'application/pdf', upsert: true,
    })
    if (uploaded.error) throw new Error(`CV public non publié : ${uploaded.error.message}`)
    resume.publicPdfUrl = db.storage.from('resume-public').getPublicUrl(publicPath).data.publicUrl
  }

  const content = { ...data, resume }
  const { error } = await db.from('portfolios').update({ content }).eq('id', portfolio.id).eq('user_id', userId)
  if (error) throw new Error(`CV publié non enregistré : ${error.message}`)
  portfolio.content = content
}

// --- SasPay (page de paiement hébergée : Mobile Money et carte) ----------------

type Session = { status?: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED'; transaction_id?: string | null }

/**
 * Appel à l'API SasPay. La clé choisit l'environnement : sk_test_… le bac à sable (paiements fictifs),
 * sk_live_… le réel. Renvoie null si la ressource n'existe pas (ex. session du bac à sable après le passage au réel).
 */
async function saspay<T>(path: string, body?: object): Promise<T | null> {
  const key = env('SASPAY_API_KEY')
  const base = key.startsWith('sk_test_') ? 'https://sandbox-api.saspay.me/api/v1' : 'https://api.saspay.me/api/v1'
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (res.status === 404) return null
  const json = await res.json().catch(() => ({}))
  if (res.status === 429) throw new HttpError(429, 'Le service de paiement est très sollicité. Réessayez dans une minute.')
  // Clé absente ou erronée (401), compte suspendu (403), demande refusée (422) : erreur serveur, inscrite dans le journal.
  if (!res.ok) {
    const e = json.error ?? json
    throw new Error(`SasPay ${res.status} ${path} : ${typeof e.message === 'string' ? e.message : JSON.stringify(e)}`)
  }
  // Enveloppe { success, data, code } de la documentation, ou l'objet directement.
  return (json.success === true ? json.data : json) as T
}

/** Seul le statut SUCCESS de la transaction, revérifié par SasPay auprès de l'opérateur, vaut paiement. */
async function verifyPayment(transactionId: string) {
  const tx = await saspay<{ status?: string; net_amount?: string; amount?: string; currency?: string }>(`/payments/${encodeURIComponent(transactionId)}/verify/`)
  if (tx?.status !== 'SUCCESS') throw new HttpError(402, 'Votre paiement n’est pas encore confirmé par l’opérateur. Réessayez dans un instant.')
  const rawAmount = tx.net_amount ?? tx.amount
  if (!rawAmount) throw new HttpError(402, 'SasPay n’a pas fourni de montant vérifiable pour cette transaction.')
  const amount = Number(rawAmount)
  if (!Number.isFinite(amount) || amount < PRICE) throw new HttpError(402, 'Le montant confirmé ne correspond pas au prix de publication.')
  if (tx.currency && tx.currency.toUpperCase() !== 'XOF') throw new HttpError(402, 'La devise confirmée ne correspond pas à XOF.')
  return { transactionId, amount: Math.round(amount) }
}

type Opened = { checkout_id: string; checkout_url: string }

/** Crée et journalise le checkout avant de rediriger le client vers SasPay. */
async function openCheckout(
  db: SupabaseClient,
  userId: string,
  portfolio: PortfolioRow,
  customer: { email: string; name: string },
  returnUrl: string,
) {
  const session = await saspay<{ id?: string; checkout_url?: string }>('/checkout-sessions/', {
    amount: PRICE.toFixed(2),
    currency: 'XOF',
    description: `Publication du portfolio ${portfolio.slug}`,
    customer_email: customer.email,
    customer_name: customer.name || customer.email,
    return_url: returnUrl,
    metadata: { portfolio_id: portfolio.id, slug: portfolio.slug },
  })
  if (!session?.id || !session.checkout_url?.startsWith('https://')) {
    throw new Error(`SasPay : session de paiement invalide (${JSON.stringify(session).slice(0, 200)})`)
  }
  const meta: Opened & { slug: string; portfolio_id: string } = {
    slug: portfolio.slug,
    portfolio_id: portfolio.id,
    checkout_id: session.id,
    checkout_url: session.checkout_url,
  }
  const { error } = await db.from('events').insert({ user_id: userId, type: 'checkout', meta })
  if (error) throw new Error(`Session de paiement non enregistrée : ${error.message}`)
  return session.checkout_url
}

/**
 * Sessions de paiement ouvertes pour ce portfolio (événements « checkout » du journal, les plus récentes d'abord),
 * revérifiées auprès de SasPay : la transaction d'une session payée, et l'adresse de la dernière encore en attente.
 */
async function checkoutState(db: SupabaseClient, portfolioId: string) {
  const { data, error } = await db.from('events').select('meta').eq('type', 'checkout').eq('meta->>portfolio_id', portfolioId)
    .order('id', { ascending: false }).limit(5)
  if (error) throw new Error(`Sessions de paiement illisibles : ${error.message}`)
  const opened = (data ?? []).map((e) => e.meta as Opened)
  const sessions = await Promise.all(opened.map((o) => saspay<Session>(`/checkout-sessions/${encodeURIComponent(o.checkout_id)}/status/`)))
  return {
    paid: sessions.find((s) => s?.status === 'PAID' && s.transaction_id)?.transaction_id ?? undefined,
    pending: opened.find((_, i) => sessions[i]?.status === 'PENDING')?.checkout_url,
  }
}

async function vercel<T>(path: string, init: RequestInit = {}): Promise<T> {
  const team = process.env.DEPLOY_TEAM_ID
  const url = `https://api.vercel.com${path}${team ? `${path.includes('?') ? '&' : '?'}teamId=${encodeURIComponent(team)}` : ''}`
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${env('DEPLOY_TOKEN')}`, 'Content-Type': 'application/json' } })
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } }
  if (!res.ok) throw new Error(`Vercel ${res.status} ${path}: ${json.error?.message ?? 'erreur inconnue'}`)
  return json
}

/** Déploie une page unique en production et renvoie son URL publique. */
async function deploy(project: string, html: string): Promise<string> {
  type Deployment = { id: string; url: string; readyState: string; aliasAssigned?: boolean; alias?: string[] }
  let d = await vercel<Deployment>('/v13/deployments?skipAutoDetectionConfirmation=1', {
    method: 'POST',
    body: JSON.stringify({
      name: project,
      target: 'production',
      files: [{ file: 'index.html', data: Buffer.from(html).toString('base64'), encoding: 'base64' }],
      projectSettings: { framework: null },
    }),
  })
  // Le site doit être public : on désactive la protection Vercel du projet.
  await vercel(`/v9/projects/${project}`, { method: 'PATCH', body: JSON.stringify({ ssoProtection: null }) })

  for (let i = 0; i < 30 && !(d.readyState === 'READY' && d.aliasAssigned) && !['ERROR', 'CANCELED'].includes(d.readyState); i++) {
    await new Promise((r) => setTimeout(r, 1500))
    d = await vercel<Deployment>(`/v13/deployments/${d.id}`)
  }
  if (d.readyState !== 'READY') throw new Error(`Déploiement Vercel ${d.readyState}`)
  const alias = [...(d.alias ?? [])].sort((x, y) => x.length - y.length)[0]
  return `https://${alias ?? d.url}`
}
