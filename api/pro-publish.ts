import { createServerSupabaseClient } from '../lib/serverSupabase.js'
import { PROJECT_PREFIX } from '../shared/portfolio.js'
import { renderProPages, renderProPortfolio } from '../shared/proRender.js'
import { normalizeProContent, type ProPortfolioRow } from '../shared/proPortfolio.js'
import { isPrimaryAdmin } from '../lib/adminAuthorization.js'

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`)
  return value
}

export async function POST(request: Request): Promise<Response> {
  try {
    const db = createServerSupabaseClient()
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const user = token ? (await db.auth.getUser(token)).data.user : null
    if (!token || !user) return Response.json({ error: 'Session expirée, reconnectez-vous.' }, { status: 401 })

    const admin = await isPrimaryAdmin(db, token, user.id)
    const { data: profile } = await db.from('profiles').select('plan').eq('id', user.id).maybeSingle()
    if (!admin && profile?.plan !== 'pro') return Response.json({ error: 'Cette fonctionnalité est réservée à FOLIO PRO.' }, { status: 403 })

    const body = await request.json().catch(() => ({})) as { portfolioId?: unknown }
    let query = db.from('pro_portfolios').select('*').eq('id', String(body.portfolioId ?? ''))
    if (!admin) query = query.eq('user_id', user.id)
    const { data, error } = await query.maybeSingle()
    if (error) throw new Error(error.message)
    const portfolio = data as ProPortfolioRow | null
    if (!portfolio) return Response.json({ error: 'Portfolio PRO introuvable.' }, { status: 404 })
    if (!normalizeProContent(portfolio.content).profile.firstName || !normalizeProContent(portfolio.content).profile.lastName) {
      return Response.json({ error: 'Ajoutez votre prénom et votre nom avant la mise en ligne.' }, { status: 400 })
    }
    if (portfolio.published_at && Date.now() - Date.parse(portfolio.published_at) < 30_000) {
      return Response.json({ error: 'Votre site vient d’être publié. Patientez quelques secondes avant de le republier.' }, { status: 429 })
    }

    const content = normalizeProContent(portfolio.content)
    const name = [content.profile.firstName, content.profile.lastName].filter(Boolean).join(' ')
    if (!name) return Response.json({ error: 'Ajoutez votre nom avant de publier.' }, { status: 400 })
    content.articles = content.articles.filter((article) => article.published)
    content.testimonials = content.testimonials.filter((item) => item.approved)
    void renderProPortfolio({ slug: portfolio.slug, content })
    const pages = renderProPages({ slug: portfolio.slug, content })
    const url = await deploy(`${PROJECT_PREFIX}-pro-${portfolio.slug}`, pages)
    const { error: updateError } = await db.from('pro_portfolios').update({ url, published_at: new Date().toISOString() })
      .eq('id', portfolio.id).eq('user_id', portfolio.user_id)
    if (updateError) throw new Error(`URL publique non enregistrée : ${updateError.message}`)
    await db.from('events').insert({
      user_id: portfolio.user_id,
      type: admin ? 'admin_pro_published' : portfolio.url ? 'pro_updated' : 'pro_published',
      meta: { slug: portfolio.slug, url },
    })
    return Response.json({ url })
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'La mise en ligne PRO a échoué. Réessayez dans un instant.' }, { status: 500 })
  }
}

async function vercel<T>(path: string, init: RequestInit = {}): Promise<T> {
  const team = process.env.DEPLOY_TEAM_ID
  const url = `https://api.vercel.com${path}${team ? `${path.includes('?') ? '&' : '?'}teamId=${encodeURIComponent(team)}` : ''}`
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${env('DEPLOY_TOKEN')}`, 'Content-Type': 'application/json' },
  })
  const json = await response.json().catch(() => ({})) as T & { error?: { message?: string } }
  if (!response.ok) throw new Error(`Vercel ${response.status} ${path}: ${json.error?.message ?? 'erreur inconnue'}`)
  return json
}

async function deploy(project: string, pages: Record<string, string>): Promise<string> {
  type Deployment = { id: string; url: string; readyState: string; aliasAssigned?: boolean; alias?: string[] }
  let deployment = await vercel<Deployment>('/v13/deployments?skipAutoDetectionConfirmation=1', {
    method: 'POST',
    body: JSON.stringify({
      name: project,
      target: 'production',
      files: Object.entries(pages).map(([file, html]) => ({
        file,
        data: Buffer.from(html).toString('base64'),
        encoding: 'base64',
      })),
      projectSettings: { framework: null },
    }),
  })
  await vercel(`/v9/projects/${project}`, { method: 'PATCH', body: JSON.stringify({ ssoProtection: null }) })
  for (let attempt = 0; attempt < 30 && !(deployment.readyState === 'READY' && deployment.aliasAssigned)
    && !['ERROR', 'CANCELED'].includes(deployment.readyState); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    deployment = await vercel<Deployment>(`/v13/deployments/${deployment.id}`)
  }
  if (deployment.readyState !== 'READY') throw new Error(`Déploiement Vercel ${deployment.readyState}`)
  const alias = [...(deployment.alias ?? [])].sort((left, right) => left.length - right.length)[0]
  return `https://${alias ?? deployment.url}`
}