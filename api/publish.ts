// POST /api/publish { portfolioId, unpublish? }
// Vérifie la propriété du portfolio, puis publie ou dépublie son site.
import { type SupabaseClient } from '@supabase/supabase-js'
import { normalize, PROJECT_PREFIX, type PortfolioRow } from '../shared/portfolio.js'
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

// --- Déploiement Vercel --------------------------------------------------------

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
